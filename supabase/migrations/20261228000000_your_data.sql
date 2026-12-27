-- Your data (FR-36): riders delete single uploads and their account, and read what Supabase holds
-- about their sign-ins. Riders get no right to delete from a table: these functions check the
-- caller. They run as their owner, which may read and delete in `auth`. Safe to run again.

-- The ride IDs of deleted uploads, so that automatic upload does not send them again (FR-36.2)
create table if not exists public.deleted_uploads (
  rider uuid not null references public.profiles (id) on delete cascade,
  ride_id text not null,
  primary key (rider, ride_id)
);

alter table public.deleted_uploads enable row level security;

revoke all on public.deleted_uploads from anon, authenticated;
grant select on public.deleted_uploads to authenticated;
grant all on public.deleted_uploads to service_role;

drop policy if exists "riders read their own deleted uploads" on public.deleted_uploads;
create policy "riders read their own deleted uploads" on public.deleted_uploads
  for select to authenticated using ((select auth.uid()) = rider);

-- an upload sent again is no longer a deleted one
create or replace function public.forget_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.deleted_uploads d where d.rider = new.rider and d.ride_id = new.ride_id;
  return new;
end;
$$;

revoke all on function public.forget_deletion() from public, anon, authenticated;

drop trigger if exists races_forget_deletion on public.races;
create trigger races_forget_deletion after insert on public.races
  for each row execute function public.forget_deletion();

-- The whole row goes, and its ride ID is noted, in one step
create or replace function public.delete_upload(upload text)
returns void
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.races r
    where r.rider = (select auth.uid()) and r.ride_id = upload
    returning r.rider, r.ride_id
  )
  insert into public.deleted_uploads (rider, ride_id)
  select g.rider, g.ride_id from gone g
  on conflict do nothing;
$$;

revoke all on function public.delete_upload(text) from public, anon;
grant execute on function public.delete_upload(text) to authenticated;

-- What `auth` holds about the caller, for the account export (FR-36.3). No token is in it.
create or replace function public.my_account_data()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'account', jsonb_build_object(
      'id', u.id,
      'email', u.email,
      'signedUp', u.created_at,
      'lastSignIn', u.last_sign_in_at
    ),
    'passkeys', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', k.friendly_name,
        'publicKey', encode(k.public_key, 'base64'),
        'created', k.created_at,
        'lastUsed', k.last_used_at
      ) order by k.created_at)
      from auth.webauthn_credentials k where k.user_id = u.id
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'created', s.created_at,
        'updated', s.updated_at,
        -- kept without a zone, and in UTC
        'refreshed', s.refreshed_at at time zone 'UTC',
        'ip', host(s.ip),
        'browser', s.user_agent
      ) order by s.created_at)
      from auth.sessions s where s.user_id = u.id
    ), '[]'::jsonb),
    'log', coalesce((
      select jsonb_agg(jsonb_build_object(
        'at', l.created_at,
        'ip', l.ip_address,
        'action', l.payload ->> 'action',
        'logType', l.payload ->> 'log_type',
        'actorId', l.payload ->> 'actor_id',
        'actorEmail', l.payload ->> 'actor_username',
        'details', l.payload -> 'traits'
      ) order by l.created_at)
      from auth.audit_log_entries l
      where l.payload ->> 'actor_id' = u.id::text
        or l.payload -> 'traits' ->> 'user_id' = u.id::text
    ), '[]'::jsonb)
  )
  from auth.users u
  where u.id = (select auth.uid());
$$;

revoke all on function public.my_account_data() from public, anon;
grant execute on function public.my_account_data() to authenticated;

-- The signed-in user, and only that one (FR-36.4). Profile, uploads, deleted ride IDs, passkeys,
-- and sessions go with the user. The log has no link to the user, so its entries are deleted here,
-- also those of an earlier account with the same address.
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  address text;
begin
  if caller is null then
    return;
  end if;
  select lower(u.email) into address from auth.users u where u.id = caller;
  delete from auth.audit_log_entries l
  where l.payload ->> 'actor_id' = caller::text
    or l.payload -> 'traits' ->> 'user_id' = caller::text
    or lower(l.payload ->> 'actor_username') = address
    or lower(l.payload -> 'traits' ->> 'user_email') = address;
  delete from auth.users u where u.id = caller;
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
