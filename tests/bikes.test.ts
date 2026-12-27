import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Upcoming } from '../src/beforeRide';
import { BIKE_CHOICES, BIKES, bodyOf } from '../src/bikes';
import { MockTrainer } from '../src/ble/mock';
import { Controller } from '../src/controller';
import { gearName, nearestGear, OMA_MAX_RATIO, OMA_MIN_RATIO, omaRatio } from '../src/omafiets';
import { equivalentPower, PAR_VERSION, parOf, parPower, steadyRide, totalOf } from '../src/par';
import { courseOf } from '../src/race';
import { localRaces } from '../src/raceUpload';
import { samplesCsv, summarizeRide } from '../src/rideSummary';
import { parseRouteText, type Route } from '../src/route';
import { shareOf, unofficialOf, type CalibrationRecord } from '../src/score';
import { invalid, judge, type Upload } from '../src/serverCheck';
import { loadSettings } from '../src/settings';
import { MemoryStore } from '../src/storage';
import { DEFAULT_SETTINGS, type Settings } from '../src/types';
import { beforeRide } from '../src/ui/BeforeRide';

const course = (name: string): Route => {
  const r = parseRouteText(readFileSync(`routes/${name}.gpx`, 'utf8'), name, new DOMParser());
  if (!r.ok) throw new Error(r.error);
  return r.value.route;
};

const ability = { cp: 220, wprime: 15 };

async function rig(settings: Partial<Settings> = {}) {
  const trainer = new MockTrainer();
  const store = new MemoryStore();
  const c = new Controller({
    settings: { ...DEFAULT_SETTINGS, ...settings },
    store,
    createTrainer: async () => trainer,
    createStrap: async () => {
      throw new Error('no strap');
    },
  });
  await c.connect('trainer');
  await vi.advanceTimersByTimeAsync(0);
  c.profile.enter(220, 'tested');
  return { c, store };
}

describe('bike types (FR-34)', () => {
  const tokyo = course('Tokyo');

  it('gives each of the normal, TT, and hill-climb bikes some built-in routes', () => {
    const wins = { normal: 0, tt: 0, climb: 0 };
    for (const file of readdirSync('routes').filter((f) => f.endsWith('.gpx'))) {
      const route = course(file.slice(0, -4));
      const times = (['normal', 'tt', 'climb'] as const).map(
        (b) => [b, totalOf(steadyRide(route, 220, bodyOf(75, b)))] as const,
      );
      wins[times.sort((a, b) => a[1] - b[1])[0]![0]]++;
    }
    for (const n of Object.values(wins)) expect(n).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it('gives the same power different times against the same par', () => {
    const on = (b: 'tt' | 'normal') => totalOf(steadyRide(tokyo, 250, bodyOf(75, b)));
    expect(on('tt')).toBeLessThan(on('normal') - 1);
  });

  it('does not take a well-chosen bike for a stronger rider', () => {
    const route = course('Dutch Headwind Championships-short');
    const body = bodyOf(75, 'tt');
    // at the expected power, on the better bike
    const par = parOf(route, ability, bodyOf(75));
    const seconds = totalOf(steadyRide(route, parPower(ability, par.seconds), body));
    expect(seconds).toBeLessThan(par.seconds);
    const share = shareOf(equivalentPower(route, seconds, body), ability, seconds);
    expect(unofficialOf('measured', share)).toBeUndefined();
  });

  it('gets a low omafiets gear in a headwind and a high one on a calm flat road', () => {
    const windy = omaRatio(course('Dutch Headwind Championships'), 100, 165, 75);
    const flat = omaRatio(course('NY Central Park'), 100, 165, 75);
    expect(windy).toBeLessThan(1);
    expect(flat).toBeGreaterThan(2.5);
    for (const r of [windy, flat]) {
      expect(r).toBeGreaterThanOrEqual(OMA_MIN_RATIO);
      expect(r).toBeLessThanOrEqual(OMA_MAX_RATIO);
    }
    expect(omaRatio(tokyo, 100, undefined, 75)).toBe(2);
    expect(nearestGear(1.2)).toEqual({ chainring: 34, cog: 28 });
    expect(nearestGear(2)).toEqual({ chainring: 50, cog: 25 });
    expect(gearName(nearestGear(34 / 36))).toBe('34×36');
    expect(nearestGear(0.6)).toEqual({ chainring: 34, cog: 36, above: true });
    expect(gearName(nearestGear(0.6))).toBe('above 34×36');
  });
});

describe('choosing a bike (FR-34.2)', () => {
  const route = course('Tokyo');
  const upcoming: Upcoming = { kind: 'route', route };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T10:00:00Z'));
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('changes no time and no reminder, and only the gearing', async () => {
    const { c } = await rig({ gearing: 'physical' });
    const content = beforeRide(c.rideOutlook(upcoming), c.settings, false)!;
    expect(content.choose).toBe(true);
    expect(Object.keys(content.gearing)).toEqual([...BIKE_CHOICES]);
    expect(content.gearing.omafiets?.one?.keep).toBeDefined();
    c.useBike('omafiets');
    expect(beforeRide(c.rideOutlook(upcoming), c.settings, false)).toMatchObject({
      seconds: content.seconds,
      list: content.list,
    });
  });

  it('cannot shift the omafiets, and has no bail-out gears', async () => {
    const { c } = await rig();
    c.selectRoute(route);
    c.useBike('omafiets');
    c.toggleRecording();
    const ratio = c.state.ratio;
    expect(ratio).toBe(c.recorder.ride!.omaRatio);
    expect(c.canShiftEasier).toBe(false);
    expect(c.canShiftHarder).toBe(false);
    c.shift(-1);
    c.shift(1);
    expect(c.state.ratio).toBe(ratio);
    expect(c.state.bailOut).toBe(0);
    await c.stop();
  });

  it('is kept with the ride, and the normal bike is chosen again', async () => {
    const { c } = await rig();
    c.selectRoute(route);
    c.useBike('tt');
    c.toggleRecording();
    await vi.advanceTimersByTimeAsync(3000);
    const ride = (await c.stop())!;
    expect(ride.bike).toBe('tt');
    expect(summarizeRide(ride, c.settings).setup).toMatchObject({ bike: 'tt', bikeMassKg: 10 });
    expect(samplesCsv(ride)).toContain('gear');
    expect(c.state.bike).toBe('normal');
    c.selectRoute(route);
    c.useBike('climb');
    c.selectWorkout(undefined);
    expect(c.state.bike).toBe('normal');
  });

  it('drops the old bike settings', () => {
    localStorage.setItem('trainer-app.settings', JSON.stringify({ bikeMass: 7, cda: 0.2, crr: 1 }));
    const s = loadSettings() as unknown as Record<string, unknown>;
    expect([s.bikeMass, s.cda, s.crr]).toEqual([undefined, undefined, undefined]);
  });
});

describe('the server and bikes (FR-34.8)', () => {
  const tokyo = course('Tokyo');
  const now = Date.UTC(2026, 11, 28);
  const upload = (bike: 'tt' | 'old-standard', over: object = {}): Upload => {
    const seconds = totalOf(steadyRide(tokyo, 250, bodyOf(75, bike)));
    return {
      kind: 'race',
      rideId: 'r1',
      route: 'builtin:tokyo',
      course: courseOf(tokyo),
      date: now - 1000,
      seconds,
      model: 1,
      riderMass: 75,
      bike,
      parVersion: PAR_VERSION,
      power: new Array(Math.floor(seconds)).fill(250),
      ...over,
    };
  };

  it('judges made-up figures with those of its own list', () => {
    const u = upload('tt', { bikeMass: 3, cda: 0.15, crr: 0.001 });
    expect(invalid(u, now)).toBeUndefined();
    const v = judge(u, tokyo, []);
    expect(v.ok && Math.abs(v.seconds - u.seconds)).toBeLessThan(2);
  });

  it('refuses an older par version, with a note to update', () => {
    expect(invalid(upload('tt', { parVersion: 2 }), now)).toMatch(/Update the app/);
    expect(invalid(upload('tt', { parVersion: undefined }), now)).toMatch(/Update the app/);
    expect(invalid(upload('tt', { bike: 'rocket' }), now)).toBeDefined();
  });

  it('takes the old standard for a calibration race only', () => {
    expect(invalid(upload('old-standard'), now)).toBeDefined();
    expect(invalid(upload('old-standard', { kind: 'short' }), now)).toBeUndefined();
    expect(BIKES['old-standard']).toMatchObject({ massKg: 10, cda: 0.32, crr: 0.004 });
  });

  it('sends a calibration race from before bike types as on the old standard', () => {
    const record: CalibrationRecord = {
      id: 'c',
      course: courseOf(tokyo),
      route: 'builtin:tokyo',
      date: now,
      seconds: 200,
      model: 1,
      riderMass: 75,
      bikeMass: 10,
      cda: 0.32,
      crr: 0.004,
      recording: { power: [200], heartRate: [null] },
    };
    const [race] = localRaces([], [record]);
    expect(race!.upload).toMatchObject({ bike: 'old-standard', parVersion: PAR_VERSION });
    expect(race!.upload).not.toHaveProperty('cda');
  });
});
