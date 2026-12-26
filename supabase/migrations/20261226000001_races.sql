-- Uploaded races (FR-30.5, FR-30.6). Only the server writes them. Safe to run again.

create table if not exists public.races (
  rider uuid not null references public.profiles (id) on delete cascade,
  ride_id text not null,
  kind text not null check (kind in ('race', 'short', 'long')),
  route text not null,
  course text not null,
  ridden_at timestamptz not null,
  -- from the server's own ride over the course, and as the app had it
  seconds real not null,
  claimed_seconds real not null,
  -- the best efforts of the ride, which the ability is computed from
  efforts jsonb not null,
  -- null for a calibration race, and while the ability is not measured
  par real,
  score real,
  share real,
  equivalent real,
  cp real,
  wprime_kj real,
  par_version integer,
  unofficial text,
  model integer not null,
  rider_mass real not null,
  bike_mass real not null,
  cda real not null,
  crr real not null,
  -- power and heart rate of every second, as gzipped JSON in base64
  recording text not null,
  uploaded_at timestamptz not null default now(),
  primary key (rider, ride_id)
);

alter table public.races enable row level security;

revoke all on public.races from anon, authenticated;
grant select on public.races to authenticated;
grant all on public.races to service_role;
grant select on public.profiles to service_role;

drop policy if exists "riders read their own races" on public.races;
create policy "riders read their own races" on public.races
  for select to authenticated using ((select auth.uid()) = rider);
