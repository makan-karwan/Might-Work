-- Lets GET /api/health confirm the database is reachable (milestone M1) without reading any user
-- data, so it works for visitors who are not logged in.
create function public.health_check()
returns boolean
language sql
stable
set search_path = ''
as $$
  select true;
$$;

revoke execute on function public.health_check() from public;
grant execute on function public.health_check() to anon, authenticated;
