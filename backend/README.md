# BioQuery Python API

This directory contains the FastAPI backend used by the BioQuery frontend. It preserves the existing API routes and JSON response shapes so the React application can use the Python service without changing its API contract.

## Local development

From this directory:

```bash
python -m venv .venv

# Windows PowerShell
.venv\\Scripts\\Activate.ps1

# macOS/Linux
source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 5000
```

Create a `.env` file in this directory (never commit it):

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=your_primary_gemini_model
GEMINI_FALLBACK_MODEL=your_fallback_gemini_model
```

The model variables are optional because the application has defaults. Use model identifiers currently enabled for your Gemini API key.

## Render deployment

The production service is `bioquery-api-python`.

- **Root Directory:** `backend`
- **Runtime:** Python 3
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`

Configure these variables in the Render Environment settings:

- `GEMINI_API_KEY` (required for AI endpoints)
- `GEMINI_MODEL` (optional; application default applies when omitted)
- `GEMINI_FALLBACK_MODEL` (optional; application default applies when omitted)

Do not place Gemini credentials in the frontend or commit them to the repository.

## API verification

After deployment, check:

- `GET https://bioquery-api-python.onrender.com/api/health`
- `GET https://bioquery-api-python.onrender.com/api/pubmed/search?q=CRISPR`
- `GET https://bioquery-api-python.onrender.com/api/pubmed/paper/{pmid}`\n- `GET https://bioquery-api-python.onrender.com/api/pubmed/full-text/{pmid}` (linked PMC full text)\n- `POST https://bioquery-api-python.onrender.com/api/papers/upload-pdf` (multipart field: `file`)
- `POST /api/ai/analyze-paper`
- `POST /api/ai/research-plan`

FastAPI's interactive documentation is available at `/docs`.

The previous Express implementation is retained temporarily for rollback. Do not remove it or its deployment dependencies until the Python service has passed production verification and the rollback window is no longer needed.

## Resilience protections

- PubMed search results are cached for 5 minutes and paper details for 30 minutes. The cache is bounded to 256 entries and lives in the running process; it clears on restart and is not shared across multiple instances.
- PubMed requests use explicit connection/response timeouts and retry transient network failures and HTTP 429/5xx responses up to three attempts.
- AI endpoints are limited to 8 requests per authenticated Supabase user per 60-second window. A 429 response includes a `Retry-After` header. The in-memory user-bucket map is bounded to 10,000 users.
- The AI limiter is in-memory and per instance. Before scaling to multiple backend instances, move rate-limit state to Redis or enforce limits at a shared API gateway. For a public production launch, consider an authenticated-user quota and abuse monitoring as well.
\n\n## Full-text ingestion\n\n- PMC ingestion resolves a PubMed PMID to a linked PMC record using NCBI E-utilities, then extracts article body paragraphs and their section hierarchy. Reference lists, figures, tables, and supplementary-material blocks are excluded from the passage stream.\n- PDF ingestion accepts text-based PDFs up to 15 MB and 100 pages. Each extracted page is returned as a passage with its original page number. Scanned PDFs are not OCR'd and are rejected when no selectable text is present.\n- Extracted source text is capped at 150,000 characters per document. PDF contents are processed in memory and are not stored by the upload endpoint.\n- The returned passage locators support downstream citation traceability. AI claim validation and persistent document storage are separate follow-up milestones.\n

## Research trend analysis

`GET /api/intelligence/trends?q=CRISPR&start_year=2015&end_year=2025&forecast_years=3` returns annual PubMed publication counts, year-over-year change, and a transparent linear forecast. It uses completed publication years only and caches results for one hour. Forecasts are exploratory publication-volume estimates, not predictions of scientific discoveries.


## AI endpoint authentication

Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (or legacy `SUPABASE_ANON_KEY`) in the Render environment. All `/api/ai/*` endpoints validate the caller's bearer access token against Supabase Auth and reject missing or invalid sessions. Use only the public publishable/anon key, never a service-role key.


## Biological data discovery endpoints

- `GET /api/biological/geo?q=breast%20cancer&limit=10` searches NCBI GEO study metadata.
- `GET /api/biological/uniprot?q=TP53&limit=10` searches UniProtKB protein records.
- `GET /api/biological/pdb?q=p53&limit=10` searches RCSB PDB experimental structures.

Responses include repository provenance and stable accession/structure links.
The endpoints are deliberately metadata-only and do not download GEO matrices.
Requests use explicit timeouts and a maximum page size of 25 records.


## Computational engine foundation

The portable computational package lives in `computational_engine/`. It is independent of FastAPI and notebook vendors, and currently uses only the Python standard library.

- `common/contracts.py`: versioned JSON job contracts and source/accession compatibility checks.
- `common/validation.py`: input-file and worker-resource validation.
- `common/provenance.py`: streaming SHA-256 fingerprints and reproducibility manifests.

From the `backend` directory, install the package in editable mode with:

```bash
pip install -e .
```

Run the contract tests with:

```bash
pytest -q tests/test_computational_contracts.py
```

The package is designed to be consumed by local development, Kaggle/Colab notebooks, and future containerized workers using the same job schema.


### Protein sequence analysis API

`POST /api/protein/analyze` accepts an authenticated Supabase bearer token and a JSON body such as `{"accession":"P04637","ph":7.0}`. It validates a UniProtKB accession, creates an `AnalysisJob`, retrieves and analyzes the matching FASTA record, and returns the job contract, analysis result, and completed provenance manifest. Invalid accessions return 422; UniProt provider failures return 502. This endpoint currently executes the analysis within the API request and is not yet a durable background queue.


## Dataset registry and private artifact storage

The dataset registry stores source/accession metadata, licensing, ownership, lifecycle state, and immutable file-version fingerprints in Postgres. Biological payloads are stored in the private `bioquery-datasets` Supabase Storage bucket, not in database rows.

Apply the migration in `supabase/migrations/20261206183000_dataset_registry_and_storage.sql` through the project's reviewed migration workflow before enabling these endpoints. The migration enables RLS on both registry tables, scopes records to their owner, and creates a private bucket with a 100 MB per-object limit.

Authenticated API endpoints:

- `GET /api/datasets` lists datasets visible to the signed-in user.
- `POST /api/datasets/upload` accepts multipart fields `file`, `source`, `accession`, and `title`, with optional `license_name`, `organism`, and `description`. Supported sources are `ncbi_geo`, `uniprot`, and `rcsb_pdb`.

Uploads use the caller's Supabase JWT and publishable key so Storage and PostgREST RLS policies are enforced. No service-role key is used. Files are capped at 100 MB, streamed through a temporary file, fingerprinted with SHA-256, and removed from temporary disk after the request. The object key is namespaced by authenticated user and dataset ID. Failed version registration triggers best-effort cleanup of the uploaded object and dataset row.

This first API supports user-supplied files associated with a biological accession. It does not yet automatically ingest GEO FTP files, parse expression matrices, share public object downloads, or launch computational jobs. The GEO downloader in `computational_engine/geo_ingestion.py` remains a separate bounded ingestion component.


## GEO ingestion, validation, and private dataset access

The GEO workflow now supports:

- `GET /api/biological/geo/{accession}/files`: lists candidate processed files from the NCBI GEO supplementary directory. Raw FASTQ/SRA/BAM/CRAM reads are excluded.
- `POST /api/datasets/ingest/geo`: downloads one exact file URL returned by the discovery endpoint, enforces the 100 MB ceiling, computes SHA-256, stores it in the private Supabase bucket, and records a dataset version.
- Series-matrix files are inspected before storage registration completes. The validator reports feature/sample counts, duplicate feature IDs, numeric/missing-cell counts, a bounded preview, and GEO metadata fields.
- `GET /api/datasets/{dataset_id}/download-url`: creates a five-minute signed URL after checking the caller's Supabase JWT and RLS access.
- The workspace includes a Dataset Library for GEO discovery, file selection, ingestion, preview, listing, and download.

The matrix validator does not assume numeric GEO values are raw counts. It only checks structural integrity and basic numeric suitability. Differential-expression method selection, normalization-aware analysis, and scientific interpretation remain separate steps.

## Analysis readiness and model-training boundary

The database migration `20261206200000_analysis_runs_and_artifacts.sql` adds owner-scoped analysis-run and artifact metadata with status, parameters, input fingerprints, software versions, and provenance fields. These tables prepare reproducible analysis tracking; they do not execute a worker or train a model.

The current milestone stops before model training. Before training is introduced, BioQuery must have curated datasets with verified source terms, immutable versions, quality reports, leakage-safe sample metadata, documented preprocessing, and reproducible train/validation/test splits. Model code, training runs, and model weights are intentionally not part of this milestone.

## Supabase migration order

Apply the migrations in timestamp order through the project's reviewed migration workflow:

1. `20261206183000_dataset_registry_and_storage.sql`
2. `20261206200000_analysis_runs_and_artifacts.sql`
3. `20261206203000_dataset_metadata.sql`

No migration is applied to the live project automatically by this code change. Verify RLS and private bucket policies in a non-production environment before deployment.
