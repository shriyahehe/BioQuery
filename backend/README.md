# BioQuery Python API

This directory contains the FastAPI replacement for the previous Express API. It intentionally preserves the existing HTTP routes and JSON response shapes so the React/TypeScript frontend does not need to change.

## Local development

From this directory:

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 5000
```

Create a `.env` file in this directory (never commit it):

```env
GEMINI_API_KEY=your_existing_gemini_api_key
GEMINI_MODEL=gemini-3.8-flash
GEMINI_FALLBACK_MODEL=gemini-3.6-flash
```

## Render deployment

Update the existing BioQuery backend Web Service settings:

- **Root Directory:** `backend`
- **Runtime:** Python 3
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`

Keep the existing `GEMINI_API_KEY`, `GEMINI_MODEL`, and `GEMINI_FALLBACK_MODEL` environment variables on the Render service. No new secret is required.

After deployment, verify:

- `GET /api/health`
- `GET /api/pubmed/search?q=CRISPR`
- `GET /api/pubmed/paper/{pmid}`
- `POST /api/ai/analyze-paper`
- `POST /api/ai/research-plan`

Do not delete the old Express backend until the Python service is live and all five routes have been tested. The frontend continues using the same `VITE_API_URL`.
