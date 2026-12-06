-- Persist bounded dataset inspection metadata without storing biological payloads.
alter table public.datasets
    add column if not exists metadata jsonb not null default '{}'::jsonb;

create index if not exists datasets_metadata_gin_idx
    on public.datasets using gin (metadata);
