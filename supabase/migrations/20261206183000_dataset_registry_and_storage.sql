-- BioQuery dataset registry and private object storage.
-- Large biological payloads live in Storage; Postgres stores metadata only.

create table if not exists public.datasets (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references auth.users(id) on delete cascade,
    source text not null check (source in ('ncbi_geo', 'uniprot', 'rcsb_pdb')),
    accession text not null check (length(accession) between 1 and 80),
    title text not null check (length(trim(title)) between 1 and 1000),
    organism text,
    description text,
    license text,
    visibility text not null default 'private' check (visibility in ('private', 'public')),
    lifecycle text not null default 'registered'
        check (lifecycle in ('discovered', 'registered', 'ingesting', 'available', 'failed', 'archived')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (owner_id, source, accession)
);

create table if not exists public.dataset_versions (
    id uuid primary key default gen_random_uuid(),
    dataset_id uuid not null references public.datasets(id) on delete cascade,
    version integer not null check (version > 0),
    file_format text not null check (length(trim(file_format)) between 1 and 32),
    size_bytes bigint not null check (size_bytes > 0),
    sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
    storage_key text not null unique,
    source_url text not null check (source_url like 'https://%'),
    created_at timestamptz not null default now(),
    unique (dataset_id, version)
);

create index if not exists datasets_owner_created_idx
    on public.datasets(owner_id, created_at desc);
create index if not exists datasets_source_accession_idx
    on public.datasets(source, accession);
create index if not exists dataset_versions_dataset_created_idx
    on public.dataset_versions(dataset_id, created_at desc);

alter table public.datasets enable row level security;
alter table public.dataset_versions enable row level security;

grant select, insert, update, delete on public.datasets to authenticated;
grant select, insert, update, delete on public.dataset_versions to authenticated;

create policy "Dataset owners can read their datasets or public datasets"
on public.datasets for select to authenticated
using (owner_id = (select auth.uid()) or visibility = 'public');

create policy "Users can register their own datasets"
on public.datasets for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy "Dataset owners can update their datasets"
on public.datasets for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

create policy "Dataset owners can delete their datasets"
on public.datasets for delete to authenticated
using (owner_id = (select auth.uid()));

create policy "Users can read versions of accessible datasets"
on public.dataset_versions for select to authenticated
using (
    exists (
        select 1 from public.datasets d
        where d.id = dataset_id
          and (d.owner_id = (select auth.uid()) or d.visibility = 'public')
    )
);

create policy "Dataset owners can add versions"
on public.dataset_versions for insert to authenticated
with check (
    exists (
        select 1 from public.datasets d
        where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
);

create policy "Dataset owners can update versions"
on public.dataset_versions for update to authenticated
using (
    exists (
        select 1 from public.datasets d
        where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
)
with check (
    exists (
        select 1 from public.datasets d
        where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
);

create policy "Dataset owners can delete versions"
on public.dataset_versions for delete to authenticated
using (
    exists (
        select 1 from public.datasets d
        where d.id = dataset_id and d.owner_id = (select auth.uid())
    )
);

insert into storage.buckets (id, name, public, file_size_limit)
values ('bioquery-datasets', 'bioquery-datasets', false, 104857600)
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit;

create policy "Dataset owners can upload objects"
on storage.objects for insert to authenticated
with check (
    bucket_id = 'bioquery-datasets'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Dataset owners can read their objects"
on storage.objects for select to authenticated
using (
    bucket_id = 'bioquery-datasets'
    and owner_id = (select auth.uid()::text)
);

create policy "Dataset owners can delete their objects"
on storage.objects for delete to authenticated
using (
    bucket_id = 'bioquery-datasets'
    and owner_id = (select auth.uid()::text)
);
