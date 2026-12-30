import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAR_VERSION, parOf, steadyRide, totalOf } from '../src/par';
import { bodyOf } from '../src/bikes';
import { courseOf } from '../src/race';
import { CALIBRATION_COURSES } from '../src/courses';
import { localRaces } from '../src/raceUpload';
import { parseRouteText, type Route } from '../src/route';
import { testsOf } from '../src/raceUpload';
import {
  abilityFrom,
  invalid,
  judge,
  judgeTest,
  tracesOf,
  type Past,
  type Upload,
} from '../src/serverCheck';
import type { Ride } from '../src/types';

const course = (file: string): Route => {
  const text = readFileSync(`routes/${file}.gpx`, 'utf8');
  const r = parseRouteText(text, file, new DOMParser());
  if (!r.ok) throw new Error(r.error);
  return r.value.route;
};

const setup = { riderMass: 75, bike: 'normal' as const, parVersion: PAR_VERSION };
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 9, 1);

/** A race at a steady power, as the app would upload it */
function race(route: Route, watts: number, over: Partial<Upload> = {}): Upload {
  const seconds = totalOf(steadyRide(route, watts, bodyOf(setup.riderMass)));
  return {
    kind: 'race',
    rideId: 'r1',
    route: 'builtin:tokyo',
    course: courseOf(route),
    date: T0 + 10 * DAY,
    seconds,
    model: 1,
    ...setup,
    power: new Array(Math.floor(seconds)).fill(watts),
    ...over,
  };
}

const past: Past[] = [
  { kind: 'short', date: T0, seconds: 180, efforts: [{ seconds: 180, watts: 300 }] },
  { kind: 'long', date: T0 + DAY, seconds: 720, efforts: [{ seconds: 720, watts: 250 }] },
];

describe('server check (FR-30.6)', () => {
  const tokyo = course('Tokyo');

  it('gets the time the app had, within 0.5 %', () => {
    const u = race(tokyo, 250);
    const v = judge(u, tokyo, past);
    expect(v.ok && Math.abs(v.seconds - u.seconds) / u.seconds).toBeLessThan(0.005);
  });

  it('keeps a trace and the par times, which the recording gives again later (FR-37.1)', () => {
    const u = race(tokyo, 250);
    const v = judge(u, tokyo, past);
    if (!v.ok || !v.scored) throw new Error('not scored');
    expect(v.trace).toHaveLength(Math.floor(v.seconds) + 1);
    expect(v.trace![0]).toBe(0);
    expect(v.trace!.at(-1)).toBeLessThanOrEqual(tokyo.length);
    expect(v.scored.parTimes.at(-1)).toBeCloseTo(v.scored.par, 1);
    const again = tracesOf(tokyo, {
      riderMass: u.riderMass!,
      bike: u.bike,
      cp: v.scored.cp,
      wprimeKj: v.scored.wprimeKj,
      power: u.power,
    })!;
    expect(again.trace).toEqual(v.trace);
    expect(again.parTimes.at(-1)).toBeCloseTo(v.scored.par, 0);
  });

  it('measures the ability from the two calibration races alone', () => {
    expect(abilityFrom(past.slice(0, 1), T0 + 5 * DAY)).toBeUndefined();
    const a = abilityFrom(past, T0 + 5 * DAY)!;
    expect(a.measured).toBe(true);
    expect(Math.round(a.cp)).toBe(233);
    // nothing from the day of the race or later counts
    expect(abilityFrom(past, T0)).toBeUndefined();
  });

  it('scores against par, and not at all without a measurement', () => {
    const u = race(tokyo, 250);
    const v = judge(u, tokyo, past);
    if (!v.ok || !v.scored) throw new Error('not scored');
    const par = parOf(tokyo, abilityFrom(past, u.date)!, bodyOf(setup.riderMass)).seconds;
    expect(v.scored.par).toBeCloseTo(par, 0);
    expect(v.scored.score).toBeCloseTo((v.seconds - v.scored.par) / v.scored.par, 6);
    const none = judge(u, tokyo, []);
    expect(none.ok && none.scored).toBeFalsy();
  });

  it('does not rank a ride far above the ability', () => {
    const v = judge(race(tokyo, 400), tokyo, past);
    expect(v.ok && v.scored?.unofficial).toBe('far');
  });

  it('refuses a time the power does not give, and another course', () => {
    const u = race(tokyo, 250);
    expect(judge({ ...u, seconds: u.seconds * 0.9 }, tokyo, past).ok).toBe(false);
    expect(judge({ ...u, power: u.power.slice(0, 60) }, tokyo, past).ok).toBe(false);
    expect(judge({ ...u, course: 'other' }, tokyo, past).ok).toBe(false);
  });

  it('refuses an upload that is not as expected', () => {
    const u = race(tokyo, 250);
    const now = T0 + 20 * DAY;
    expect(invalid(u, now)).toBeUndefined();
    expect(invalid(null, now)).toBeDefined();
    expect(invalid({ ...u, route: 'builtin:etna' }, now)).toBeDefined();
    expect(invalid({ ...u, riderMass: 5 }, now)).toBeDefined();
    expect(invalid({ ...u, power: [9999] }, now)).toBeDefined();
    expect(invalid({ ...u, model: 0 }, now)).toBeDefined();
    expect(invalid({ ...u, date: now + 2 * DAY }, now)).toBeDefined();
  });

  it('takes a test effort cut out of its ride, in place of a calibration race', () => {
    const end = T0 + 600_000;
    const ride = {
      id: 'x',
      startedAt: T0,
      samples: Array.from({ length: 601 }, (_, i) => ({ t: T0 + i * 1000, power: 300 })),
      ftpResults: [{ kind: 'cp', seconds: 180 }],
    } as unknown as Ride;
    const effort = { id: 'e', seconds: 180, watts: 300, at: new Date(end).toISOString() };
    const [test] = testsOf([{ ...effort, source: 'ride' }], [ride]);
    expect(test!.upload).toMatchObject({ kind: 'short', rideId: 'x:short', seconds: 180 });
    expect(test!.upload.power).toHaveLength(180);
    expect(invalid(test!.upload, T0 + DAY)).toBeUndefined();
    expect(invalid({ ...test!.upload, kind: 'long' }, T0 + DAY)).toBeDefined();
    const v = judgeTest(test!.upload);
    expect(v.ok && v.efforts[v.efforts.length - 1]).toMatchObject({ seconds: 180, watts: 300 });
    expect(testsOf([{ ...effort, source: 'entered' }], [ride])).toEqual([]);
    expect(testsOf([{ ...effort, source: 'ride' }], [])).toEqual([]);
  });
});

describe('a calibration race by time (FR-38.7)', () => {
  const { id } = CALIBRATION_COURSES.short;
  const r = parseRouteText(readFileSync('routes/Short test.json', 'utf8'), 'Short test');
  if (!r.ok) throw new Error(r.error);
  const road = r.value.route;
  const upload = (over: Partial<Upload> = {}): Upload =>
    race(road, 300, {
      kind: 'short',
      route: id,
      seconds: 180,
      power: new Array(180).fill(300),
      ...over,
    });
  const now = T0 + 20 * DAY;

  it('takes the recording of its time, and scores nothing', () => {
    expect(invalid(upload(), now)).toBeUndefined();
    const v = judge(upload(), road, past);
    if (!v.ok) throw new Error(v.error);
    expect(v.seconds).toBe(180);
    expect(v.scored).toBeUndefined();
    expect(v.efforts.at(-1)).toMatchObject({ seconds: 180, watts: 300 });
    expect(v.trace).toHaveLength(181);
  });

  it('refuses a shorter one, another time, and the wrong kind', () => {
    expect(invalid(upload({ power: new Array(159).fill(300) }), now)).toBeDefined();
    expect(invalid(upload({ seconds: 159, power: new Array(159).fill(300) }), now)).toBeDefined();
    expect(invalid(upload({ kind: 'long' }), now)).toBeDefined();
    expect(invalid(upload({ kind: 'race' }), now)).toBeDefined();
  });

  it('allows up to 20 s that were not recorded', () => {
    expect(invalid(upload({ power: new Array(160).fill(300) }), now)).toBeUndefined();
    const u = upload({ power: new Array(179).fill(300) });
    expect(invalid(u, now)).toBeUndefined();
    const v = judge(u, road, past);
    expect(v.ok && v.efforts.at(-1)).toMatchObject({ seconds: 179, watts: 300 });
  });

  it('refuses a recording that gets to the end of the road', () => {
    expect(judge(upload({ power: new Array(180).fill(2500) }), road, past).ok).toBe(true);
    const long = { ...road, gradient: road.gradient.slice(0, 40), length: 1000 };
    expect(judge(upload(), long, past).ok).toBe(false);
  });

  it('still takes a calibration ridden on Tokyo', () => {
    const tokyo = course('Tokyo');
    const u = race(tokyo, 300, { kind: 'short' });
    expect(invalid(u, now)).toBeUndefined();
    expect(judge(u, tokyo, past).ok).toBe(true);
  });

  it('is uploaded as the race it was', () => {
    const records = [id, CALIBRATION_COURSES.long.id, 'builtin:montreal', 'builtin:tokyo'].map(
      (route, i) => ({
        id: `r${i}`,
        route,
        course: 'c',
        date: T0 + i,
        seconds: 180,
        model: 1,
        riderMass: 75,
        bikeMass: 8,
        cda: 0.3,
        crr: 0.004,
        recording: { power: [1], heartRate: [null] },
      }),
    );
    expect(localRaces([], records).map((l) => l.upload.kind)).toEqual([
      'short',
      'long',
      'long',
      'short',
    ]);
  });
});
