# BioQuery Computational Engine

The computational engine is a portable Python package shared by notebook experiments and future production workers. It is deliberately independent of FastAPI, Kaggle, Colab, Render, and any specific storage provider.

## Current scope (v0.1.0)

- Versioned, JSON-serializable analysis job contracts.
- Dataset accession validation for NCBI GEO, UniProtKB, and RCSB PDB.
- Analysis/source compatibility checks.
- Worker resource requirement validation.
- Input file validation.
- Streaming SHA-256 fingerprints.
- Reproducibility manifests containing parameters, software versions, input fingerprints, timestamps, status, and warnings.

The package currently uses only the Python standard library. Scientific dependencies belong to individual pipeline adapters and should be added only when required.

## Job contract example

```python
from computational_engine.common.contracts import (
    AnalysisJob, AnalysisType, DatasetReference, DatasetSource,
)

job = AnalysisJob(
    analysis_type=AnalysisType.DIFFERENTIAL_EXPRESSION,
    dataset=DatasetReference(DatasetSource.NCBI_GEO, "GSE123456"),
    parameters={
        "control_group": "control",
        "treatment_group": "treated",
        "adjusted_p_value_threshold": 0.05,
    },
)
payload = job.to_json()
```

The example accession is illustrative; use a verified GEO accession before running an analysis.

## Design rules

1. The API submits job specifications; it does not execute long-running scientific analysis inside request handlers.
2. Notebook and production workers consume the same versioned job contract.
3. Every result must be linked to source accessions, input hashes, parameters, and software versions.
4. Never treat GEO processed expression values as raw counts. The selected statistical method must match the data type.
5. Raw sequencing files and large matrices must not be stored in PostgreSQL.
6. Provider credentials and user secrets must never be embedded in notebooks or manifests.
7. A job must fail validation before compute begins if its input, source, or resource request is invalid.

## Tests

From the backend directory:

```bash
pip install -r requirements-dev.txt
pytest -q
```
