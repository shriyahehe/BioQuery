-- Preserve the existing owner checks while evaluating auth.uid() once per statement.
-- This avoids per-row auth function evaluation on research plan operations.

drop policy if exists "Users can create own research plans" on public.research_plans;
create policy "Users can create own research plans"
    on public.research_plans
    for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own research plans" on public.research_plans;
create policy "Users can delete own research plans"
    on public.research_plans
    for delete
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "Users can update own research plans" on public.research_plans;
create policy "Users can update own research plans"
    on public.research_plans
    for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists "Users can view own research plans" on public.research_plans;
create policy "Users can view own research plans"
    on public.research_plans
    for select
    to authenticated
    using ((select auth.uid()) = user_id);
