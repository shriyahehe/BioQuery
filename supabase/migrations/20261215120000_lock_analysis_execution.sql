-- Lock analysis execution records to the trusted backend and enforce artifact linkage.
-- Authenticated users retain read access; service_role performs writes after verifying
-- the caller's Supabase JWT and dataset ownership in the API.

revoke insert, update, delete on public.analysis_runs from authenticated;
revoke insert, update, delete on public.dataset_artifacts from authenticated;

drop policy if exists "Owners can queue analysis runs for their datasets" on public.analysis_runs;
drop policy if exists "Owners can update their analysis runs" on public.analysis_runs;
drop policy if exists "Owners can delete their analysis runs" on public.analysis_runs;

drop policy if exists "Owners can register their artifacts" on public.dataset_artifacts;
drop policy if exists "Owners can update their artifacts" on public.dataset_artifacts;
drop policy if exists "Owners can delete their artifacts" on public.dataset_artifacts;

create or replace function public.enforce_dataset_artifact_integrity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    linked_run public.analysis_runs%rowtype;
    linked_dataset public.datasets%rowtype;
begin
    if new.analysis_run_id is not null then
        select * into linked_run
        from public.analysis_runs
        where id = new.analysis_run_id;

        if not found then
            raise exception 'Referenced analysis run does not exist';
        end if;

        if linked_run.owner_id <> new.owner_id then
            raise exception 'Artifact owner must match analysis run owner';
        end if;

        if new.dataset_id is null then
            new.dataset_id := linked_run.dataset_id;
        elsif new.dataset_id <> linked_run.dataset_id then
            raise exception 'Artifact dataset must match analysis run dataset';
        end if;
    end if;

    if new.dataset_id is null then
        raise exception 'Artifact must reference a dataset or analysis run';
    end if;

    select * into linked_dataset
    from public.datasets
    where id = new.dataset_id;

    if not found then
        raise exception 'Referenced dataset does not exist';
    end if;

    if linked_dataset.owner_id <> new.owner_id then
        raise exception 'Artifact owner must match dataset owner';
    end if;

    if new.storage_key not like new.owner_id::text || '/' || new.dataset_id::text || '/%' then
        raise exception 'Artifact storage key must be scoped to its owner and dataset';
    end if;

    return new;
end;
$$;

drop trigger if exists dataset_artifacts_integrity on public.dataset_artifacts;
create trigger dataset_artifacts_integrity
before insert or update on public.dataset_artifacts
for each row execute function public.enforce_dataset_artifact_integrity();

-- Keep the trigger function unavailable to ordinary application roles.
revoke all on function public.enforce_dataset_artifact_integrity() from public, anon, authenticated;
