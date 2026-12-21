import gzip

import pytest

from computational_engine.geo_matrix import MatrixValidationError, inspect_geo_series_matrix


def test_inspect_geo_matrix_returns_bounded_preview_and_quality_metrics(tmp_path):
    path = tmp_path / "GSE12345_series_matrix.txt.gz"
    payload = (
        "!Series_title\tExample study\n"
        "!Sample_geo_accession\tGSM1\tGSM2\n"
        "!Sample_title\tControl sample\tTreated sample\n"
        "!Sample_characteristics_ch1\tcondition: control\tcondition: treated\n"
        "!Sample_characteristics_ch1\ttissue: blood\ttissue: brain\n"
        "!Sample_characteristics_ch1\tage: 50\tage: 61\n"
        "!series_matrix_table_begin\n"
        "ID_REF\tGSM1\tGSM2\n"
        "GENE1\t1.2\t2.4\n"
        "GENE2\tNA\t3.5\n"
        "GENE3\t4.1\t5.2\n"
        "!series_matrix_table_end\n"
    )
    with gzip.open(path, "wt", encoding="utf-8") as handle:
        handle.write(payload)

    result = inspect_geo_series_matrix(path)

    assert result["feature_count"] == 3
    assert result["sample_count"] == 2
    assert result["numeric_cells"] == 5
    assert result["missing_cells"] == 1
    assert "!Sample_geo_accession" in result["metadata_fields"]
    assert result["sample_metadata_preview"][0]["sample_accession"] == "GSM1"
    assert result["sample_metadata_preview"][0]["characteristics"] == [
        "condition: control", "tissue: blood", "age: 50"
    ]
    assert result["sample_metadata_preview"][1]["characteristics"] == [
        "condition: treated", "tissue: brain", "age: 61"
    ]
    assert len(result["metadata"]["!Sample_characteristics_ch1"]) == 3
    assert result["preview_rows"][0] == ["GENE1", "1.2", "2.4"]
    assert "not assumed to be raw counts" in result["interpretation_warning"]


def test_inspect_geo_matrix_rejects_non_numeric_data(tmp_path):
    path = tmp_path / "bad.tsv"
    path.write_text(
        "ID_REF\tS1\tS2\nGENE1\tcase\tcontrol\nGENE2\ttext\ttext\n",
        encoding="utf-8",
    )
    with pytest.raises(MatrixValidationError, match="95%"):
        inspect_geo_series_matrix(path)


def test_inspect_geo_matrix_rejects_ragged_rows(tmp_path):
    path = tmp_path / "ragged.tsv"
    path.write_text("ID_REF\tS1\tS2\nGENE1\t1\n", encoding="utf-8")
    with pytest.raises(MatrixValidationError, match="expected"):
        inspect_geo_series_matrix(path)


def test_inspect_geo_matrix_rejects_one_sample_only(tmp_path):
    path = tmp_path / "one.tsv"
    path.write_text("ID_REF\tS1\nGENE1\t1\n", encoding="utf-8")
    with pytest.raises(MatrixValidationError, match="at least two"):
        inspect_geo_series_matrix(path)



def test_inspect_geo_matrix_rejects_gzip_expansion_over_limit(tmp_path, monkeypatch):
    import computational_engine.geo_matrix as geo_matrix

    path = tmp_path / "expanded.tsv.gz"
    with gzip.open(path, "wt", encoding="utf-8") as handle:
        handle.write("ID_REF\\tS1\\tS2\\n")
        handle.write("GENE1\\t1\\t2\\n" * 100)

    monkeypatch.setattr(geo_matrix, "MAX_DECOMPRESSED_CHARS", 64)

    with pytest.raises(MatrixValidationError, match="Decompressed matrix exceeds"):
        inspect_geo_series_matrix(path)
