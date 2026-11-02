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
- `GET https://bioquery-api-python.onrender.com/api/pubmed/paper/{pmid}`
- `POST /api/ai/analyze-paper`
- `POST /api/ai/research-plan`

FastAPI's interactive documentation is available at `/docs`.

The previous Express implementation is retained temporarily for rollback. Do not remove it or its deployment dependencies until the Python service has passed production verification and the rollback window is no longer needed.
