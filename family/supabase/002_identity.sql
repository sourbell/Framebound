-- Single read per request: session must be active and membership current.
begin;
create or replace function public.framebound_identity()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'role', m.kind)
  from auth.users u cross join (select public.framebound_member() kind) m
  where u.id = (select auth.uid()) and m.kind is not null
$$;
revoke all on function public.framebound_identity() from public, anon;
grant execute on function public.framebound_identity() to authenticated;
notify pgrst, 'reload schema';
commit;
