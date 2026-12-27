-- The global board of a course (FR-30.7). Riders cannot read each other's races: this function
-- gives a signed-in rider just the lines of the board. Safe to run again.

-- One line per rider, their best ranked race: the top 10, and the caller's own line if lower.
-- The speed model and par formula are the app's, as scores of others do not compare with them.
create or replace function public.course_board(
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
  mine boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (r.rider)
      r.rider, r.score, r.seconds, r.par, r.cp, r.rider_mass, r.ridden_at
    from public.races r
    where (select auth.uid()) is not null
      and r.kind = 'race'
      and r.route = course_id
      and r.course = course_hash
      and r.score is not null
      and r.unofficial is null
      and r.model = speed_model
      -- as in score.ts: formula 1 gave the same par as formula 2 up to 20 minutes
      and (r.par_version = formula or (formula = 2 and r.par_version = 1 and r.par <= 1200))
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
    p.rider = (select auth.uid())
  from placed p
  join public.profiles n on n.id = p.rider
  where p.place <= 10 or p.rider = (select auth.uid())
  order by p.place;
$$;

revoke all on function public.course_board(text, text, integer, integer, timestamptz)
  from public, anon;
grant execute on function public.course_board(text, text, integer, integer, timestamptz)
  to authenticated;
