-- Uploads of other rides, and the mark on the global board (FR-35.7, FR-35.8). Safe to run again.

alter table public.races drop constraint if exists races_kind_check;
alter table public.races add constraint races_kind_check
  check (kind in ('race', 'short', 'long', 'ride'));

-- this upload raised the rider's threshold power on the server
alter table public.races add column if not exists raised boolean not null default false;

-- the function returns one column more, so it cannot be replaced in place
drop function if exists public.course_board(text, text, integer, integer, timestamptz);

-- As before, with the mark of a rider whose threshold power rose in the last 30 days.
create function public.course_board(
  course_id text,
  course_hash text,
  speed_model integer,
  formula integer,
  since timestamptz default null
)
returns table (
  place bigint,
  name text,
  score real,
  seconds real,
  par real,
  cp real,
  wkg real,
  ridden_at timestamptz,
  mine boolean,
  bike text,
  raised boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (r.rider)
      r.rider, r.score, r.seconds, r.par, r.cp, r.rider_mass, r.ridden_at, r.bike
    from public.races r
    where (select auth.uid()) is not null
      and r.kind = 'race'
      and r.route = course_id
      and r.course = course_hash
      and r.score is not null
      and r.unofficial is null
      and r.model = speed_model
      and r.par_version = formula
      and (since is null or r.ridden_at >= since)
    order by r.rider, r.score, r.ridden_at
  ),
  placed as (
    select b.*, row_number() over (order by b.score, b.ridden_at) as place from best b
  )
  select
    p.place,
    n.display_name,
    p.score,
    p.seconds,
    p.par,
    p.cp,
    (p.cp / nullif(p.rider_mass, 0))::real,
    p.ridden_at,
    p.rider = (select auth.uid()),
    p.bike,
    exists (
      select 1 from public.races x
      where x.rider = p.rider and x.raised and x.ridden_at >= now() - interval '30 days'
    )
  from placed p
  join public.profiles n on n.id = p.rider
  where p.place <= 10 or p.rider = (select auth.uid())
  order by p.place;
$$;

revoke all on function public.course_board(text, text, integer, integer, timestamptz)
  from public, anon;
grant execute on function public.course_board(text, text, integer, integer, timestamptz)
  to authenticated;
