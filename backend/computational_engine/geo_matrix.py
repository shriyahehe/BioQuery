"""Streaming validation and preview for GEO series-matrix expression tables.

This module validates tab-delimited processed expression matrices only. It does
not infer differential expression or treat arbitrary processed values as counts.
"""
from __future__ import annotations

import csv
import gzip
import math
from pathlib import Path
from typing import TextIO


class MatrixValidationError(ValueError):
    """The selected GEO file is not a supported expression matrix."""


MAX_PREVIEW_ROWS = 10
MAX_PREVIEW_COLUMNS = 20
MAX_LINE_CHARS = 2_000_000
MAX_DECOMPRESSED_CHARS = 500 * 1024 * 1024


def _open_text(path: Path) -> TextIO:
    if path.suffix.lower() == ".gz":
        return gzip.open(path, "rt", encoding="utf-8-sig", errors="replace", newline="")
    return path.open("r", encoding="utf-8-sig", errors="replace", newline="")


def inspect_geo_series_matrix(
    file_path: str | Path,
    *,
    preview_rows: int = MAX_PREVIEW_ROWS,
    preview_columns: int = MAX_PREVIEW_COLUMNS,
) -> dict[str, object]:
    """Validate a GEO series matrix and return bounded metadata/preview."""
    if not 1 <= preview_rows <= MAX_PREVIEW_ROWS:
        raise ValueError("preview_rows must be between 1 and 10")
    if not 2 <= preview_columns <= MAX_PREVIEW_COLUMNS:
        raise ValueError("preview_columns must be between 2 and 20")

    path = Path(file_path)
    metadata: dict[str, list[list[str]]] = {}
    header: list[str] | None = None
    table_started = False
    table_ended = False
    sample_count = 0
    row_count = 0
    numeric_values = 0
    non_numeric_values = 0
    missing_values = 0
    duplicate_ids = 0
    preview: list[list[str]] = []
    seen_ids: set[str] = set()
    decompressed_chars = 0

    try:
        with _open_text(path) as handle:
            for raw_line in iter(lambda: handle.readline(MAX_LINE_CHARS + 1), ""):
                decompressed_chars += len(raw_line)
                if decompressed_chars > MAX_DECOMPRESSED_CHARS:
                    raise MatrixValidationError("Decompressed matrix exceeds the 500 MB processing limit.")
                if len(raw_line) > MAX_LINE_CHARS:
                    raise MatrixValidationError("A matrix row exceeds the supported line length.")
                line = raw_line.rstrip("\r\n")
                if not table_started:
                    if line == "!series_matrix_table_begin":
                        table_started = True
                        continue
                    if line.startswith("!"):
                        fields = next(csv.reader([line], delimiter="\t"))
                        if fields:
                            metadata.setdefault(fields[0], []).append(fields[1:])
                        continue
                    if not line.strip():
                        continue
                    # Also support plain tabular files without GEO marker lines.
                    table_started = True
                if line == "!series_matrix_table_end":
                    table_ended = True
                    break
                fields = next(csv.reader([line], delimiter="\t"))
                if header is None:
                    if len(fields) < 3:
                        raise MatrixValidationError(
                            "Expression matrix needs an identifier column and at least two sample columns."
                        )
                    header = fields
                    sample_count = len(header) - 1
                    continue
                if len(fields) != len(header):
                    raise MatrixValidationError(
                        f"Matrix row {row_count + 2} has {len(fields)} columns; expected {len(header)}."
                    )
                identifier = fields[0].strip()
                if not identifier:
                    raise MatrixValidationError("Matrix contains an empty feature identifier.")
                if identifier in seen_ids:
                    duplicate_ids += 1
                else:
                    seen_ids.add(identifier)
                row_count += 1
                for value in fields[1:]:
                    value = value.strip()
                    if not value or value.upper() in {"NA", "N/A", "NULL", "NAN"}:
                        missing_values += 1
                        continue
                    try:
                        number = float(value)
                        if not math.isfinite(number):
                            missing_values += 1
                        else:
                            numeric_values += 1
                    except ValueError:
                        non_numeric_values += 1
                if len(preview) < preview_rows:
                    preview.append(fields[:preview_columns])

    except (OSError, EOFError) as exc:
        raise MatrixValidationError("Could not read the selected GEO matrix file.") from exc

    if header is None or row_count == 0:
        raise MatrixValidationError("The selected file does not contain a non-empty expression matrix.")
    observed_values = numeric_values + non_numeric_values
    numeric_fraction = numeric_values / observed_values if observed_values else 0.0
    if numeric_fraction < 0.95:
        raise MatrixValidationError(
            "At least 95% of non-missing expression cells must be numeric for this preview validator."
        )

    sample_accessions = metadata.get("!Sample_geo_accession", [[]])[0]
    sample_titles = metadata.get("!Sample_title", [[]])[0]
    sample_sources = metadata.get("!Sample_source_name_ch1", [[]])[0]
    sample_characteristics = [
        values
        for key, rows in metadata.items()
        if key.startswith("!Sample_characteristics_")
        for values in rows
    ]
    sample_metadata_preview = []
    for index, sample_id in enumerate(sample_accessions[:MAX_PREVIEW_COLUMNS]):
        sample_metadata_preview.append({
            "sample_accession": sample_id,
            "title": sample_titles[index] if index < len(sample_titles) else None,
            "source_name": sample_sources[index] if index < len(sample_sources) else None,
            "characteristics": [
                row[index]
                for row in sample_characteristics
                if index < len(row) and row[index].strip()
            ],
        })

    return {
        "format": "geo_series_matrix",
        "table_end_marker_found": table_ended,
        "feature_count": row_count,
        "sample_count": sample_count,
        "duplicate_feature_ids": duplicate_ids,
        "numeric_cells": numeric_values,
        "non_numeric_cells": non_numeric_values,
        "missing_cells": missing_values,
        "numeric_fraction": round(numeric_fraction, 6),
        "sample_ids": header[1:preview_columns],
        "preview_columns": header[:preview_columns],
        "preview_rows": preview,
        "metadata_fields": sorted(metadata.keys()),
        "sample_metadata_preview": sample_metadata_preview,
        "metadata": {key: values[:preview_columns] for key, values in list(metadata.items())[:50]},
        "interpretation_warning": (
            "Numeric values are not assumed to be raw counts. Confirm GEO processing and normalization "
            "metadata before choosing statistical methods."
        ),
    }
