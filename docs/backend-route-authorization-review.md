# Backend route authorization review

Review basis: `backend/main.py`, the existing authentication and Storage tests, the dataset registry tests, and the current Supabase RLS/Storage policy verification recorded in the production security runbook.

## Route inventory

| Route | Access boundary | Data boundary |
|---|---|---|
| `GET /api/health` | Public | Service health only |
| `GET /api/pubmed/search` | Public | NCBI PubMed public records; bounded result count and process cache |
| `GET /api/pubmed/paper/{pmid}` | Public | NCBI PubMed public record |
| `GET /api/pubmed/full-text/{pmid}` | Public | Linked PMC public full text |
| `GET /api/biological/geo` | Public | GEO study metadata; provider result limit 1–25 |
| `GET /api/biological/geo/{accession}/files` | Public | GEO processed-file metadata; no private dataset object access |
| `GET /api/biological/uniprot` | Public | UniProt public records; provider result limit 1–25 |
| `GET /api/biological/pdb` | Public | RCSB PDB public records; provider result limit 1–25 |
| `GET /api/biological/pdb/{pdb_id}` | Public | RCSB PDB public entry metadata |
| `GET /api/intelligence/trends` | Public | Aggregated PubMed publication counts |
| `POST /api/papers/upload-pdf` | Supabase bearer authentication + per-user AI limiter | Uploaded PDF is parsed; no persistent user-owned record |
| `POST /api/ai/analyze-evidence` | Supabase bearer authentication + per-user AI limiter | Caller-supplied passages; no persistent user-owned record |
| `POST /api/ai/analyze-paper` | Supabase bearer authentication + per-user AI limiter | Caller-supplied paper metadata; no persistent user-owned record |
| `POST /api/ai/research-plan` | Supabase bearer authentication + per-user AI limiter | Caller-supplied paper metadata and direction |
| `POST /api/protein/analyze` | Supabase bearer authentication + per-user AI limiter | Caller-supplied UniProt accession |
| `GET /api/datasets` | Supabase bearer authentication | PostgREST request uses caller JWT; RLS controls visible dataset rows |
| `POST /api/datasets/upload` | Supabase bearer authentication | Owner ID and Storage key prefix derive from verified Auth user; Storage upload uses caller JWT |
| `POST /api/datasets/ingest/geo` | Supabase bearer authentication | Owner ID and Storage key prefix derive from verified Auth user; Storage upload uses caller JWT |
| `GET /api/datasets/{dataset_id}/download-url` | Supabase bearer authentication | Dataset lookup and signed-URL creation use caller JWT; Storage RLS remains the file-access boundary |
| `POST /api/datasets/{dataset_id}/qc` | Supabase bearer authentication | Dataset lookup uses caller JWT and owner-scoped RLS; service-role writes use the verified Auth user ID as owner |
| `GET /api/datasets/{dataset_id}/analysis-runs` | Supabase bearer authentication | Query includes dataset and verified owner IDs and uses caller JWT |

## Verified implementation properties

- `require_authenticated_user` validates the bearer token against Supabase Auth's `/auth/v1/user` endpoint. Missing or invalid credentials fail closed.
- Dataset registry reads and Storage operations use the caller's bearer token and publishable key, not the service-role key.
- Dataset owner IDs and object-key prefixes are derived from the verified Auth user. The upload and GEO-ingestion request contracts do not accept a caller-supplied owner ID.
- QC persistence is the only reviewed route path using service-role headers. Its owner ID is populated from the verified Auth user, and the production database has composite ownership constraints linking runs, datasets, and artifacts.
- Storage helper tests verify user-JWT uploads/deletes, private bucket paths, rejection of cross-user and traversal object keys, and provider-error body redaction.
- Existing authentication tests cover missing bearer tokens on AI routes. This PR extends that coverage to dataset listing, download URL, analysis history, and QC routes.

## Remaining verification limits

- Automated tests with mocked clients establish API behavior, not live two-account isolation. A two-user production or staging test must still verify that user B cannot read user A's dataset rows, request a usable signed URL for user A's private object, mutate user A's records, or retrieve user A's QC artifacts.
- Supabase RLS and Storage policy definitions were inspected separately; this PR does not change production policies or data.
- The AI limiter is process-local and per instance. It is not a global quota across multiple Render instances.
- Public metadata discovery routes intentionally remain unauthenticated. This review does not add provider-wide rate limiting or an API gateway. Their abuse exposure should be monitored before increasing public traffic.
- Browser-authenticated flows and signed-URL denial across two real accounts remain NOT VERIFIED without a live authenticated session.

## Release boundary

No production database migration, policy change, data mutation, deployment, or secret change is included in this review. Merge and deployment must remain separate decisions. Re-run the authenticated two-user isolation checks after a staging environment with two test accounts is available.
