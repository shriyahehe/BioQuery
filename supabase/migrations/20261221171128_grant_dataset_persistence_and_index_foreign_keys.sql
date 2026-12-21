-- The trusted FastAPI backend persists QC run and artifact records with the
-- Supabase service_role key. RLS bypass does not replace SQL table privileges.
grant select, insert, update on public.analysis_runs to service_role;
grant select, insert, update on public.dataset_artifacts to service_role;

-- Cover foreign-key lookups on referencing columns during parent updates/deletes.
create index if not exists analysis_runs_dataset_version_dataset_idx
    on public.analysis_runs (dataset_version_id, dataset_id);

create index if not exists dataset_artifacts_dataset_id_idx
    on public.dataset_artifacts (dataset_id);
