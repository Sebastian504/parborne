-- Rival ghosts (FR-37): the trace and par times of a race, the field of a course, and no time of
-- day on the global board. Safe to run again.

-- Packed as the recording is. Worked out from it by the upload function, at the upload or later.
alter table public.races add column if not exists trace text;
alter table public.races add column if not exists par_times text;

-- One line per rider, their best ranked race, as far as their ghost needs it: no power, heart
-- rate, mass, or date. The caller's own line is their best for their own ghost: of any age, and a
-- provisional score when no race of theirs ranks. A line without a trace is one still to fill in.
create or replace function public.course_field(
  course_id text,
  course_hash text,
  speed_model integer,
  formula integer,
  since timestamptz default null
)
returns table (
  name text,
  score real,
  trace text,
  par_times text,
  mine boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (r.rider)
      r.rider, r.score, r.trace, r.par_times
    from public.races r
    where (select auth.uid()) is not null
      and r.kind = 'race'
      and r.route = course_id
      and r.course = course_hash
      and r.score is not null
      and r.model = speed_model
      and r.par_version = formula
      and (
        (r.unofficial is null and (since is null or r.ridden_at >= since))
        or (
          r.rider = (select auth.uid())
          and (r.unofficial is null or r.unofficial = 'provisional')
        )
      )
    order by r.rider, (r.unofficial is not null), r.score, r.ridden_at
  )
  select
    n.display_name,
    b.score,
    b.trace,
    b.par_times,
    b.rider = (select auth.uid())
  from best b
  join public.profiles n on n.id = b.rider
  order by b.score;
$$;

revoke all on function public.course_field(text, text, integer, integer, timestamptz)
  from public, anon;
grant execute on function public.course_field(text, text, integer, integer, timestamptz)
  to authenticated;

-- the function returns another type, so it cannot be replaced in place
drop function if exists public.course_board(text, text, integer, integer, timestamptz);

-- As before, with the date of a race instead of its time.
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
  ridden_at date,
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
    (p.ridden_at at time zone 'UTC')::date,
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
