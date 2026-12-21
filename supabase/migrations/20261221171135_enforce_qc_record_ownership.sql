-- Enforce owner and dataset consistency for analysis runs and artifacts.
-- RLS protects user-facing access; these composite foreign keys also protect
-- integrity when the trusted backend writes with service_role and bypasses RLS.

do $$
begin
    if exists (
        select 1
        from public.analysis_runs r
        join public.datasets d on d.id = r.dataset_id
        where r.owner_id <> d.owner_id
    ) then
        raise exception 'Cannot enforce QC ownership: analysis runs reference another owner dataset';
    end if;

    if exists (
        select 1
        from public.dataset_artifacts a
        join public.datasets d on d.id = a.dataset_id
        where a.owner_id <> d.owner_id
    ) then
        raise exception 'Cannot enforce QC ownership: artifacts reference another owner dataset';
    end if;

    if exists (
        select 1
        from public.dataset_artifacts a
        join public.analysis_runs r on r.id = a.analysis_run_id
        where a.owner_id <> r.owner_id
    ) then
        raise exception 'Cannot enforce QC ownership: artifacts reference another owner run';
    end if;

    if exists (
        select 1
        from public.dataset_artifacts a
        join public.analysis_runs r on r.id = a.analysis_run_id
        where a.dataset_id is not null
          and a.dataset_id <> r.dataset_id
    ) then
        raise exception 'Cannot enforce QC ownership: artifact dataset does not match its analysis run';
    end if;
end;
$$;

alter table public.datasets
    add constraint datasets_id_owner_unique unique (id, owner_id);

alter table public.analysis_runs
    add constraint analysis_runs_id_owner_unique unique (id, owner_id);

alter table public.analysis_runs
    add constraint analysis_runs_id_owner_dataset_unique unique (id, owner_id, dataset_id);

alter table public.analysis_runs
    drop constraint analysis_runs_dataset_id_fkey;

alter table public.analysis_runs
    add constraint analysis_runs_dataset_owner_fkey
    foreign key (dataset_id, owner_id)
    references public.datasets (id, owner_id)
    on delete restrict;

alter table public.dataset_artifacts
    drop constraint dataset_artifacts_dataset_id_fkey;

alter table public.dataset_artifacts
    add constraint dataset_artifacts_dataset_owner_fkey
    foreign key (dataset_id, owner_id)
    references public.datasets (id, owner_id)
    on delete cascade;

alter table public.dataset_artifacts
    drop constraint dataset_artifacts_analysis_run_id_fkey;

alter table public.dataset_artifacts
    add constraint dataset_artifacts_run_owner_fkey
    foreign key (analysis_run_id, owner_id)
    references public.analysis_runs (id, owner_id)
    on delete cascade;

-- When both IDs are present, require the artifact and run to refer to the
-- same dataset. The separate run-owner FK above also covers run-only artifacts.
alter table public.dataset_artifacts
    add constraint dataset_artifacts_run_dataset_owner_fkey
    foreign key (analysis_run_id, owner_id, dataset_id)
    references public.analysis_runs (id, owner_id, dataset_id)
    on delete cascade;
