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

## Validation

From the `backend` directory:

```bash
pip install -r requirements-dev.txt
pytest -q tests/test_protein_sequence.py
```
