-- Enforce ownership across project and paper relationships.
-- Row-level policies protect row access; these constraints prevent cross-owner references.

do $$
begin
    if exists (
        select 1
        from public.saved_papers sp
        join public.research_projects rp on rp.id = sp.project_id
        where sp.user_id <> rp.user_id
    ) then
        raise exception 'Cannot enforce saved_papers ownership: cross-owner project references exist';
    end if;

    if exists (
        select 1
        from public.research_plans pl
        join public.research_projects rp on rp.id = pl.project_id
        where pl.user_id <> rp.user_id
    ) then
        raise exception 'Cannot enforce research_plans ownership: cross-owner project references exist';
    end if;

    if exists (
        select 1
        from public.research_plans pl
        join public.saved_papers sp on sp.id = pl.paper_id
        where pl.user_id <> sp.user_id
    ) then
        raise exception 'Cannot enforce research_plans ownership: cross-owner paper references exist';
    end if;
end;
$$;

alter table public.research_projects
    add constraint research_projects_id_user_id_unique unique (id, user_id);

alter table public.saved_papers
    add constraint saved_papers_id_user_id_unique unique (id, user_id);

alter table public.saved_papers
    drop constraint if exists saved_papers_project_id_fkey;

alter table public.saved_papers
    add constraint saved_papers_project_owner_fkey
    foreign key (project_id, user_id)
    references public.research_projects (id, user_id)
    on delete set null (project_id);

alter table public.research_plans
    drop constraint if exists research_plans_project_id_fkey;

alter table public.research_plans
    add constraint research_plans_project_owner_fkey
    foreign key (project_id, user_id)
    references public.research_projects (id, user_id)
    on delete cascade;

alter table public.research_plans
    drop constraint if exists research_plans_paper_id_fkey;

alter table public.research_plans
    add constraint research_plans_paper_owner_fkey
    foreign key (paper_id, user_id)
    references public.saved_papers (id, user_id)
    on delete set null (paper_id);

create index if not exists saved_papers_project_user_idx
    on public.saved_papers (project_id, user_id);

create index if not exists research_plans_project_user_idx
    on public.research_plans (project_id, user_id);

create index if not exists research_plans_paper_user_idx
    on public.research_plans (paper_id, user_id);
