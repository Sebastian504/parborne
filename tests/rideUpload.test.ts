import { describe, expect, it } from 'vitest';
import { measuredAbility } from '../src/ability';
import { withRides, type LocalRace } from '../src/raceUpload';
import {
  abilityFrom,
  invalid,
  judgeRide,
  raisedBy,
  type Past,
  type Upload,
} from '../src/serverCheck';
import type { Ride } from '../src/types';

const NOW = Date.UTC(2027, 0, 20);
const DAY = 86_400_000;

const ride = (id: string, seconds: number, watts = 250): Ride => ({
  id,
  startedAt: NOW - DAY,
  status: 'stopped',
  events: [],
  samples: Array.from({ length: seconds }, (_, i) => ({
    t: NOW - DAY + i * 1000,
    power: watts,
    heartRate: 150,
    distance: 0,
    gradient: 0,
    gear: 1,
  })),
});

const uploadOf = (r: Ride) => withRides([], [r])[0]!.upload;

describe('the upload of another ride (FR-35.7)', () => {
  it('holds the power and the date, and no heart rate', () => {
    const u = uploadOf(ride('a', 600));
    expect(u).toMatchObject({ kind: 'ride', rideId: 'a', seconds: 600, date: NOW - DAY });
    expect(u.heartRate).toBeUndefined();
    expect(invalid(u, NOW)).toBeUndefined();
  });

  it('leaves out short rides, and those that go up as a race or test efforts', () => {
    const race = { id: 'r' } as LocalRace;
    const test = { id: 't:short' } as LocalRace;
    const history = [ride('short', 179), ride('r', 600), ride('t', 600)];
    const taken = [{ ...race, upload: uploadOf(ride('r', 600)) }];
    taken.push({ ...test, upload: uploadOf(ride('t', 600)) });
    expect(withRides(taken, history).map((u) => u.id)).toEqual(['r', 't:short']);
  });

  it('is refused with a heart rate, or as too short', () => {
    const u = uploadOf(ride('a', 600));
    expect(invalid({ ...u, heartRate: [150] }, NOW)).toBeDefined();
    expect(invalid({ ...u, seconds: 100, power: u.power.slice(0, 100) }, NOW)).toBeDefined();
  });

  const past = (u: Upload): Past => {
    const v = judgeRide(u);
    if (!v.ok) throw new Error(v.error);
    return { kind: u.kind, date: u.date, seconds: v.seconds, efforts: v.efforts };
  };
  const calibration = (kind: 'short' | 'long', seconds: number, watts: number): Past => ({
    kind,
    date: NOW - 10 * DAY,
    seconds,
    efforts: [{ seconds, watts }],
  });
  const measuredPast = [calibration('short', 180, 290), calibration('long', 720, 235)];

  it('keeps the best efforts at 3, 7, 12, and 20 minutes', () => {
    expect(past(uploadOf(ride('a', 800))).efforts.map((e) => e.seconds)).toEqual([180, 420, 720]);
  });

  it('raises the ability, and marks the rise', () => {
    const strong = past(uploadOf(ride('a', 720, 260)));
    const after = abilityFrom([...measuredPast, strong], NOW)!;
    expect(after.cp).toBeGreaterThan(measuredAbility({ cp: 217, wprime: 13 }, NOW).cp + 20);
    expect(raisedBy(measuredPast, strong)).toBe(true);
    expect(raisedBy(measuredPast, past(uploadOf(ride('b', 720, 180))))).toBe(false);
  });

  it('never completes a measurement', () => {
    const strong = past(uploadOf(ride('a', 720, 260)));
    expect(abilityFrom([measuredPast[0]!, strong], NOW)).toBeUndefined();
    expect(raisedBy([measuredPast[0]!], strong)).toBe(false);
  });
});
