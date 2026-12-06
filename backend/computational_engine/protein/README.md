# Protein sequence analysis

The first protein pipeline computes physicochemical descriptors from canonical
amino-acid FASTA sequences using Biopython's `ProteinAnalysis`.

## Current outputs

- Sequence length.
- Molecular weight (Da).
- Theoretical isoelectric point.
- Instability index.
- Aromaticity.
- GRAVY (grand average of hydropathicity).
- Estimated net charge at a user-specified pH.
- Fractional helix, turn, and sheet propensities.
- SHA-256 sequence fingerprint, Biopython version, and warnings.

These are sequence-derived estimates/descriptors. They are not experimental
measurements and do not establish protein function, structure, localization,
pathogenicity, or stability in a biological system. The instability index
threshold is a heuristic only.

## Example

```python
from computational_engine.protein.sequence import analyze_fasta

results = analyze_fasta(
    ">example_protein\nACDEFGHIKLMNPQRSTVWY",
    ph=7.0,
)
print(results[0].to_dict())
```

FASTA parsing is bounded to 100 records and 100,000 residues per record.
Only the 20 canonical amino acids are accepted in this first version; ambiguous
residues, gaps, stop symbols, and non-protein characters are rejected rather
than silently coerced.

## Provenance manifest

UniProt-backed results can be converted into a completed, JSON-serializable
manifest:

```python
from computational_engine.protein.provenance import uniprot_analysis_to_manifest
from computational_engine.protein.uniprot import analyze_uniprot_accession

result = await analyze_uniprot_accession("P04637", ph=7.0)
manifest = uniprot_analysis_to_manifest(result, job_id="your-job-id")
print(manifest.to_json())
```

The manifest records the UniProt accession and source URL, pH, sequence length,
sequence SHA-256, software versions, warnings, and completion status. The
fingerprint describes the canonical amino-acid sequence, not the downloaded
FASTA file; because the accepted alphabet is ASCII, its byte length equals
the sequence length.

## Validation

From the `backend` directory:

```bash
pip install -r requirements-dev.txt
pytest -q tests/test_protein_sequence.py tests/test_uniprot_pipeline.py tests/test_protein_provenance.py
```


## RCSB PDB structure metadata

`get_structure_metadata("1TUP")` validates a four-character PDB identifier and retrieves entry metadata plus up to ten polymer-entity summaries from the RCSB Data API. The response includes title, experimental methods, reported resolution when available, deposition/release dates, entity descriptions, polymer types, sequence lengths, author chain identifiers, organism names, and the source URL.

The authenticated application API exposes the same lookup at `GET /api/biological/pdb/{pdb_id}`. This is metadata discovery only: it does not download coordinate files, calculate structural quality metrics, or predict protein function. Missing polymer-entity responses are omitted while entry-level provider failures are surfaced.
