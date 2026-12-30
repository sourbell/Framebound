-- Framebound / family web. Private documents; the PostgREST role receives
-- no privilege to choose a different owner or replace a document directly.
begin;
create table if not exists public.framebound_libraries (
  owner uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  document jsonb not null check (jsonb_typeof(document) = 'object'
    and octet_length(document::text) <= 4194304),
  changed_at timestamptz not null default now()
);
alter table public.framebound_libraries enable row level security;
revoke all on public.framebound_libraries from public, anon, authenticated;
grant select on public.framebound_libraries to authenticated;

-- A previously issued access JWT must not grant data access after logout.
-- Read role from admin-owned app metadata, never from editable user_metadata.
create or replace function public.framebound_member()
returns text language sql stable security definer set search_path = ''
as $$
  select u.raw_app_meta_data->>'framebound' from auth.users u
  join auth.sessions s on s.user_id = u.id
  where u.id = (select auth.uid())
    and s.id::text = (select auth.jwt()->>'session_id')
    and (s.not_after is null or s.not_after > now())
    and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until < now())
    and u.raw_app_meta_data->>'framebound' in ('owner','member')
$$;
revoke all on function public.framebound_member() from public, anon;
grant execute on function public.framebound_member() to authenticated;

drop policy if exists read_own_library on public.framebound_libraries;
create policy read_own_library on public.framebound_libraries for select
to authenticated using (
  owner = (select auth.uid()) and (select public.framebound_member()) is not null
);

-- Only the authenticated subject can create revision one, then advance
-- exactly one revision at a time. Returning null denotes a write conflict.
create or replace function public.framebound_save(expected bigint, snapshot jsonb)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  who uuid := auth.uid();
  result bigint;
begin
  if who is null or public.framebound_member() is null then
    raise insufficient_privilege;
  end if;
  if coalesce(snapshot->>'account','') !~ '^[a-zA-Z0-9_.-]{1,64}$'
    or snapshot->>'schema' is distinct from '1'
    or snapshot#>>'{personal,account}' is distinct from snapshot->>'account'
    or jsonb_typeof(snapshot#>'{personal,synced}') is distinct from 'array'
    or jsonb_typeof(snapshot#>'{personal,syncedWishes}') is distinct from 'array'
    or jsonb_typeof(snapshot#>'{personal,local}') is distinct from 'array' then
    raise invalid_parameter_value;
  end if;
  if expected = 0 then
    insert into public.framebound_libraries(owner,revision,document)
      values (who,1,snapshot) on conflict do nothing returning revision into result;
  elsif expected > 0 then
    update public.framebound_libraries
      set revision = revision+1, document = snapshot, changed_at = now()
      where owner = who and revision = expected
        and document->>'account' = snapshot->>'account'
      returning revision into result;
  end if;
  return result;
end $$;
revoke all on function public.framebound_save(bigint,jsonb) from public, anon;
grant execute on function public.framebound_save(bigint,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
