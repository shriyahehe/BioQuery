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

### Confirm RLS is enabled on all application tables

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
order by c.relname;
```

Review every public application table. RLS should be enabled on every table exposed to user-facing roles. `health_check` should also be reviewed for whether it needs user-facing access.

### Review public and Storage policies

```sql
select schemaname, tablename, policyname, permissive, roles,
       cmd, qual, with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;
```

The current application tables include:

- `datasets`
- `dataset_versions`
- `analysis_runs`
- `dataset_artifacts`
- `research_projects`
- `saved_papers`
- `search_history`
- `profiles`
- `research_plans`

Check that user-owned records are scoped to `auth.uid()`. Review permissive policies carefully: multiple permissive policies for the same command are combined with OR, so an overly broad policy can weaken a restrictive-looking owner policy.

For `storage.objects`, confirm that policies are scoped to the `bioquery-datasets` bucket and the authenticated object's owner or owner folder. Check for broad policies on `objects`, including policies that apply to all buckets or all authenticated users.

### Confirm the dataset bucket is private and size-limited

```sql
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'bioquery-datasets';
```

Expected: one row, `public = false`, and the configured upload size limit. Review the Storage object policies above to ensure reads, inserts, and deletes are scoped to the authenticated owner.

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

Use two separate test accounts (User A and User B), separate browser profiles, and disposable test records. Never use real user data.

### Establish positive controls first

1. Sign in as User A.
2. Create a disposable dataset and upload a test file.
3. Create a research project and a saved paper/search record owned by A.
4. Confirm A can read the dataset, project, saved paper, file metadata, and file contents.
5. If testing deletion, create a separate disposable dataset that has never had a QC analysis run. QC foreign-key relationships may prevent deletion even by its owner.

If A cannot perform the positive-control operation, the corresponding denial for B is inconclusive.

### Test as User B

Sign in as B in a separate browser profile. Use B's own access token for every request.

| Test | Method | Expected |
| --- | --- | --- |
| Request A's protected API resources without a bearer token | API request with token omitted | Denied |
| Read A's private dataset metadata | Supabase query / API | Denied or no A rows returned |
| Rename A's disposable dataset | Direct Supabase UPDATE using B's session | No row changed |
| Delete A's no-QC disposable dataset | Direct Supabase DELETE using B's session | No row deleted |
| Run analysis using A's dataset ID | Deployed API using B's token | Denied |
| Create a record with A's user ID | API and, where applicable, direct Supabase INSERT using B's session | Rejected |
| Attach B's record to A's project ID | API and, where applicable, direct Supabase INSERT using B's session | Rejected |
| Obtain a download URL for A's file | Download URL endpoint using B's token | Denied |
| Read A's Storage object path directly | Storage request using B's token | Denied |
| Request a public-style path for A's private file, or omit the signed URL query string | Storage request using B's token | Denied |

There is no dataset rename or delete route in the current API. Test those operations directly through Supabase using B's authenticated session, not by inventing API endpoints.

### Interpret responses correctly

- HTTP 401, 403, or 404 is an acceptable denial where appropriate.
- A 200 response with an empty list can be acceptable if the endpoint intentionally filters inaccessible records.
- Supabase UPDATE or DELETE may return 200 or 204 with no changed rows. Verify the database state afterward from A's account.
- HTTP 500 is a test failure, not a security pass. Investigate the underlying error.
- A signed download URL already generated by A may remain usable by anyone holding it until it expires. The security test is whether B can generate a new signed URL or access the private object directly.
- Run each positive-control request as A first. A denial for B proves nothing if the operation also fails for A.

### Verify state after attempts

1. Sign back in as A.
2. Confirm the original dataset, project, saved paper, file metadata, and file contents remain accessible.
3. Confirm B's attempted update or delete did not change A's records.
4. Record account pair (test labels only), UTC timestamp, endpoint/object tested, method, status, response body, and observed database state.
5. Never paste access tokens, passwords, or signed URLs into an issue, PR, or log.

## 4. Production application smoke test

- Signup, email verification (if enabled), login, logout, and expired-session behavior.
- Dataset upload at normal size, metadata persistence, download, and delete using a disposable no-QC dataset.
- PDF upload, extraction, and evidence passage generation.
- PubMed search and paper details.
- Evidence analysis, paper analysis, research-plan generation, and protein analysis.
- Repeated AI requests as one user: confirm the configured limit returns HTTP 429 and a `Retry-After` header; confirm a second user has an independent budget.
- Check Render logs for unexpected 5xx responses, leaked provider response bodies, tokens, or uploaded document contents.

## 5. Ownership and service-role boundary

- Verify that trusted FastAPI routes validate the authenticated user's ownership before performing any privileged write with the Supabase service-role key.
- RLS does not protect against mistakes in trusted service-role code because service-role access bypasses RLS.
- Confirm QC records cannot associate an owner ID with another user's dataset, analysis run, or artifact.
- Before testing multiple Render instances/workers, remember that the current in-memory AI limiter is per backend process. Move counters to shared storage (for example Redis or an API gateway) before horizontal scaling.

## 6. Public dataset visibility

Datasets with `visibility = 'public'` intentionally expose their metadata according to the dataset SELECT policy. Confirm that this sharing behavior is intentional and that private uploaded objects remain private. Public metadata visibility must not imply public access to private Storage objects.

## 7. Deployment and secrets review

- Confirm Vercel and Render production environments contain only the variables required by their respective runtime.
- Frontend may contain the Supabase publishable/anon key; it must never contain the Supabase service-role key, Gemini key, or NVIDIA key.
- Keep Gemini, NVIDIA, and Supabase service-role credentials only in the backend's server-side environment.
- Rotate any credential that has been committed, logged, or exposed. Removing it from the latest commit does not revoke it.
- Confirm CORS allows only the production frontend and explicitly approved preview origins.

## 8. Release evidence

Attach CI links and the outputs of the read-only SQL checks to the release record. Mark the two-user test and production smoke test as **not verified** until someone runs them against the live project. A Supabase Preview failure is not proof that production migrations failed; inspect the Supabase branch/preview deployment logs and confirm the production migration history separately before taking action.
