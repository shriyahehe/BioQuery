# BioQuery

BioQuery is a biomedical literature research workspace built with React, TypeScript, Vite, and Supabase. It helps researchers discover PubMed papers, inspect paper details, generate AI-assisted paper analyses, and turn research directions into structured research plans.

## Architecture

- **Frontend:** React + TypeScript + Vite, deployed on Vercel.
- **Authentication and data:** Supabase Auth and Supabase database.
- **Backend API:** Python + FastAPI, deployed on Render.
- **Literature source:** NCBI PubMed E-utilities.
- **AI:** Google Gemini API, with a configurable fallback model.

The frontend communicates with the API through `VITE_API_URL`. The API keeps the existing `/api/*` routes and response shapes used by the frontend.

## Local development

### Frontend

From the repository root:

```bash
npm install
npm run dev
```

Create a root `.env.local` file with the frontend configuration:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
VITE_API_URL=http://localhost:5000
```

Use the Supabase project URL and publishable/anon key from your Supabase project settings. Never put a service-role key or database password in frontend variables.

### Python API

See [backend/README.md](backend/README.md) for virtual environment setup, dependencies, environment variables, and the Render deployment configuration.

## Production deployment

- **Frontend:** Vercel project connected to this repository.
- **Backend:** Render Web Service `bioquery-api-python`, with `backend` as its root directory.
- **Production API URL:** `https://bioquery-api-python.onrender.com`

Set `VITE_API_URL` in the Vercel project to the production API URL, then redeploy the frontend. Vite environment variables are compiled into the frontend at build time.

## API routes

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | API health check |
| GET | `/api/pubmed/search?q=...` | Search PubMed |
| GET | `/api/pubmed/paper/{pmid}` | Retrieve a paper record |
| POST | `/api/ai/analyze-paper` | Generate a structured paper analysis |
| POST | `/api/ai/research-plan` | Generate a structured research plan |

Interactive API documentation is available at `/docs` on the running FastAPI service.

## Authentication

BioQuery uses Supabase Auth. The browser Supabase client uses the SDK's session persistence and token-refresh behavior. Users can explicitly sign out from the workspace.

## Security notes

- Keep `GEMINI_API_KEY`, Supabase service-role keys, database credentials, and other secrets on the server only.
- Do not commit `.env`, `.env.local`, or production secrets.
- The frontend should use only the Supabase publishable/anon key.
- Configure production environment variables in Vercel and Render dashboards.
