-- Bike types (FR-34.8): the bike of an upload, shown on the global board. Safe to run again.

alter table public.races add column if not exists bike text;

-- the function returns one column more, so it cannot be replaced in place
drop function if exists public.course_board(text, text, integer, integer, timestamptz);

-- As before, with the bike, and only scores of the app's own par formula.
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
  bike text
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
    p.bike
  from placed p
  join public.profiles n on n.id = p.rider
  where p.place <= 10 or p.rider = (select auth.uid())
  order by p.place;
$$;

revoke all on function public.course_board(text, text, integer, integer, timestamptz)
  from public, anon;
grant execute on function public.course_board(text, text, integer, integer, timestamptz)
  to authenticated;
