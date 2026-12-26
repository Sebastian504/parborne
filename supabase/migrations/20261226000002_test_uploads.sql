-- Test efforts can be uploaded (FR-30.5): they have no course, so no setup, and as for every ride
-- that is not a race, their second-by-second data is not kept. Safe to run again.

alter table public.races
  alter column model drop not null,
  alter column rider_mass drop not null,
  alter column bike_mass drop not null,
  alter column cda drop not null,
  alter column crr drop not null,
  alter column recording drop not null;
