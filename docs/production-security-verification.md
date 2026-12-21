# BioQuery production security verification

This runbook separates checks that can run in CI from checks that require access to the deployed Supabase and application environments. Do not mark a live check complete based only on migration source code.

## 1. CI regression coverage

Run from the repository root:

```bash
cd backend
pip install -r requirements-dev.txt
pytest -q
```

The authentication suite verifies that AI endpoints reject missing bearer tokens and that protein analysis returns HTTP 429 after the authenticated user's request budget is exhausted.

## 2. Supabase migration and policy inspection

Run these read-only queries in the Supabase SQL Editor for the production project.

### Confirm RLS is enabled on application tables

```sql
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
    'datasets',
    'dataset_versions',
    'analysis_runs',
    'dataset_artifacts',
    'research_projects',
    'research_papers',
    'research_plans'
  )
order by c.relname;
```

### Review table policies

```sql
select schemaname, tablename, policyname, permissive, roles,
       cmd, qual, with_check
from pg_policies
where schemaname in ('public', 'storage')
  and tablename in (
    'datasets', 'dataset_versions', 'analysis_runs',
    'dataset_artifacts', 'research_projects',
    'research_papers', 'research_plans', 'objects'
  )
order by schemaname, tablename, policyname;
```

### Confirm the dataset bucket is private and size-limited

```sql
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'bioquery-datasets';
```

Expected: one row, `public = false`, and the configured upload size limit. Review the returned Storage object policies above to ensure reads, inserts, and deletes are scoped to the authenticated owner path.

### Review security-definer functions

```sql
select
  n.nspname as schema_name,
  p.proname as function_name,
  p.prosecdef as security_definer,
  p.proconfig as function_settings,
  p.proacl as privileges
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef
order by p.proname;
```

For each security-definer function, verify a fixed safe `search_path` and that execute privileges are limited to the roles that actually need them. Do not assume a NULL ACL means the function is safe; inspect effective default privileges as well.

## 3. Two-user isolation test

Use two separate test accounts (User A and User B). Do not use real user data.

1. Sign in as User A and create a dataset, upload a file, and create a research record.
2. Sign in as User B in a separate browser profile.
3. Attempt to read User A's dataset metadata and analysis artifacts using the UI and authenticated API.
4. Attempt to obtain a download URL for User A's dataset ID.
5. Attempt to read User A's Storage object path directly with User B's access token.
6. Confirm User B cannot read, update, or delete User A's records or objects. Expected result is denial (401/403/404 as appropriate), never another user's content.
7. Sign back in as User A and confirm the original records and file remain accessible.

Record the tested account pair, UTC timestamp, endpoint/object tested, and observed status. Never paste access tokens into an issue, PR, or log.

## 4. Production application smoke test

- Signup, email verification (if enabled), login, logout, and expired-session behavior.
- Dataset upload at normal size, metadata persistence, download, and delete.
- PDF upload, extraction, and evidence passage generation.
- PubMed search and paper details.
- Evidence analysis, paper analysis, research-plan generation, and protein analysis.
- Repeated AI requests as one user: confirm the configured limit returns HTTP 429 and a `Retry-After` header; confirm a second user has an independent budget.
- Check Render logs for unexpected 5xx responses, leaked provider response bodies, tokens, or uploaded document contents.

## 5. Deployment and secrets review

- Confirm Vercel and Render production environments contain only the variables required by their respective runtime.
- Frontend may contain the Supabase publishable/anon key; it must never contain the Supabase service-role key, Gemini key, or NVIDIA key.
- Keep Gemini, NVIDIA, and Supabase service-role credentials only in the backend's server-side environment.
- Rotate any credential that has been committed, logged, or exposed. Removing it from the latest commit does not revoke it.
- Confirm CORS allows only the production frontend and explicitly approved preview origins.
- The current in-memory AI limiter is per backend process. Before adding multiple Render instances/workers, move counters to shared storage (for example Redis or an API gateway) so limits cannot be bypassed across processes.

## 6. Release evidence

Attach CI links and the outputs of the read-only SQL checks to the release record. Mark the two-user test and production smoke test as **not verified** until someone runs them against the live project. A Supabase Preview failure is not proof that production migrations failed; inspect the Supabase branch/preview deployment logs and confirm the production migration history separately before taking action.
