-- Restrict privileged trigger functions to their owning role.
-- Trigger and event-trigger execution does not require application roles to have EXECUTE.

alter function public.handle_new_user()
    set search_path = '';

alter function public.rls_auto_enable()
    set search_path = '';

revoke all on function public.handle_new_user()
    from public, anon, authenticated, service_role;

revoke all on function public.rls_auto_enable()
    from public, anon, authenticated, service_role;
