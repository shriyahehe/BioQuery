-- Reproducible analysis-run metadata and generated artifacts.
-- This milestone prepares execution tracking; it does not train models.

create table if not exists public.analysis_runs (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references auth.users(id) on delete cascade,
    dataset_id uuid not null references public.datasets(id) on delete restrict,
    dataset_version_id uuid,
    analysis_type text not null check (analysis_type in (
        'dataset_qc', 'differential_expression', 'protein_sequence', 'protein_structure'
    )),
    status text not null default 'queued'
        check (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
    parameters jsonb not null default '{}'::jsonb,
    software_versions jsonb not null default '{}'::jsonb,
    input_fingerprints jsonb not null default '[]'::jsonb,
    result_summary jsonb,
    provenance_manifest jsonb,
    error_code text,
    error_message text,
    started_at timestamptz,
    finished_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (finished_at is null or started_at is not null)
);

create table if not exists public.dataset_artifacts (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references auth.users(id) on delete cascade,
    dataset_id uuid references public.datasets(id) on delete cascade,
    analysis_run_id uuid references public.analysis_runs(id) on delete cascade,
    artifact_type text not null check (length(trim(artifact_type)) between 1 and 80),
    file_format text not null check (length(trim(file_format)) between 1 and 32),
    size_bytes bigint not null check (size_bytes > 0),
    sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
    storage_key text not null unique,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    check (dataset_id is not null or analysis_run_id is not null)
);

alter table public.dataset_versions
    add constraint dataset_versions_id_dataset_unique unique (id, dataset_id);

alter table public.analysis_runs
    add constraint analysis_runs_version_matches_dataset_fk
    foreign key (dataset_version_id, dataset_id)
    references public.dataset_versions(id, dataset_id)
    on delete restrict;

create index if not exists analysis_runs_owner_created_idx
    on public.analysis_runs(owner_id, created_at desc);
create index if not exists analysis_runs_dataset_idx
    on public.analysis_runs(dataset_id, created_at desc);
create index if not exists dataset_artifacts_owner_created_idx
    on public.dataset_artifacts(owner_id, created_at desc);
create index if not exists dataset_artifacts_run_idx
    on public.dataset_artifacts(analysis_run_id);

alter table public.analysis_runs enable row level security;
alter table public.dataset_artifacts enable row level security;

grant select, insert, update, delete on public.analysis_runs to authenticated;
grant select, insert, update, delete on public.dataset_artifacts to authenticated;

create policy "Owners can read their analysis runs"
on public.analysis_runs for select to authenticated
using (owner_id = (select auth.uid()));

create policy "Owners can queue analysis runs for their datasets"
on public.analysis_runs for insert to authenticated
with check (
    owner_id = (select auth.uid())
    and exists (
        select 1 from public.datasets d
        where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
);

create policy "Owners can update their analysis runs"
on public.analysis_runs for update to authenticated
using (owner_id = (select auth.uid()))
with check (
    owner_id = (select auth.uid())
    and exists (
        select 1 from public.datasets d
        where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
);

create policy "Owners can delete their analysis runs"
on public.analysis_runs for delete to authenticated
using (owner_id = (select auth.uid()));

create policy "Owners can read their artifacts"
on public.dataset_artifacts for select to authenticated
using (owner_id = (select auth.uid()));

create policy "Owners can register their artifacts"
on public.dataset_artifacts for insert to authenticated
with check (
    owner_id = (select auth.uid())
    and (
        dataset_id is null
        or exists (
            select 1 from public.datasets d
            where d.id = dataset_id and d.owner_id = (select auth.uid())
        )
    )
    and (
        analysis_run_id is null
        or exists (
            select 1 from public.analysis_runs r
            where r.id = analysis_run_id and r.owner_id = (select auth.uid())
        )
    )
);

create policy "Owners can update their artifacts"
on public.dataset_artifacts for update to authenticated
using (owner_id = (select auth.uid()))
with check (
    owner_id = (select auth.uid())
    and (
        dataset_id is null
        or exists (
            select 1 from public.datasets d
            where d.id = dataset_id and d.owner_id = (select auth.uid())
        )
    )
    and (
        analysis_run_id is null
        or exists (
            select 1 from public.analysis_runs r
            where r.id = analysis_run_id and r.owner_id = (select auth.uid())
        )
    )
);

create policy "Owners can delete their artifacts"
on public.dataset_artifacts for delete to authenticated
using (owner_id = (select auth.uid()));

create policy "Dataset owners can read generated artifact objects"
on storage.objects for select to authenticated
using (
    bucket_id = 'bioquery-datasets'
    and owner_id = (select auth.uid()::text)
);
