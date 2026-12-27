import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cadenceAt,
  climbingSpeed,
  gearingAdvice,
  reminders,
  steepest,
  type Upcoming,
} from '../src/beforeRide';
import { MockTrainer } from '../src/ble/mock';
import { Controller } from '../src/controller';
import { gearTable, simulationParams } from '../src/gearing';
import { bodyOf } from '../src/bikes';
import { steadySpeed } from '../src/physics';
import { samplesCsv, summarizeRide } from '../src/rideSummary';
import { routeFromFile, type Route } from '../src/route';
import { MemoryStore } from '../src/storage';
import { DEFAULT_SETTINGS, type Settings } from '../src/types';
import { beforeRide } from '../src/ui/BeforeRide';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-27T10:00:00Z'));
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

const range = { minPct: -10, maxPct: 20 };
const M_PER_DEG = (Math.PI / 180) * 6_371_008.8;

/** A road north with these gradients, one per 25 m */
function makeRoute(slopes: number[]): Route {
  const elevation = [1000];
  for (const g of slopes) elevation.push((elevation.at(-1) as number) + 25 * g);
  const r = routeFromFile({
    format: 'trainer-app-route',
    version: 1,
    name: 'Test road',
    step: 25,
    elevation: elevation.map((e) => Math.round(e * 10) / 10),
    lat: elevation.map((_, i) => Math.round((47 + (i * 25) / M_PER_DEG) * 1e5) / 1e5),
    lon: elevation.map(() => 8),
  });
  if (!r.ok) throw new Error(r.error);
  return r.value.route;
}
const flat = (m: number, g = 0) => Array<number>(m / 25).fill(g);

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
  return { c, trainer, store };
}

describe('reminders', () => {
  const ids = (s: number | undefined, charging?: boolean) =>
    reminders(s, charging).map((r) => r.id);

  it('shows each from its limit on, and not a second below', () => {
    for (const [id, min] of [
      ['fan', 5],
      ['water', 10],
      ['towel', 10],
      ['power', 15],
      ['food', 60],
    ] as const) {
      expect(ids(min * 60)).toContain(id);
      expect(ids(min * 60 - 1)).not.toContain(id);
      expect(ids(min * 60, false)).toContain(id);
    }
  });

  it('asks for no power while charging', () => {
    expect(ids(3600, true)).toEqual(['fan', 'water', 'towel', 'food']);
    expect(ids(undefined, true)).toEqual(['fan', 'water', 'towel']);
  });

  it('shows all but food for an unknown time', () => {
    expect(ids(undefined)).toEqual(['fan', 'water', 'towel', 'power']);
    expect(ids(undefined, false)).toEqual(['fan', 'water', 'towel', 'power']);
  });
});

describe('gearing warning', () => {
  const route = makeRoute([...flat(1000, 0.02), ...flat(500, 0.1), ...flat(500, 0.01)]);
  const body = bodyOf(DEFAULT_SETTINGS.riderMass);

  it('takes the steepest 500 m, eased by the difficulty', () => {
    expect(steepest(route, 100).slope).toBeCloseTo(0.1, 3);
    expect(steepest(route, 50).slope).toBeCloseTo(0.05, 3);
    expect(steepest(makeRoute(flat(500, 0.04)), 100).slope).toBeCloseTo(0.04, 3);
  });

  it('gives the cadence of the speed model in the lowest gear', () => {
    const speed = climbingSpeed(route, 100, 150, body);
    expect(speed).toBeCloseTo(steadySpeed(body, 150, steepest(route, 100).slope), 6);
    const advice = gearingAdvice(speed, 'virtual', 'default');
    expect(advice).toMatchObject({ gearing: 'virtual', bailOut: true });
    expect(advice?.gearing === 'virtual' && advice.cadence).toBeCloseTo(
      (speed / (0.9 * 2.1)) * 60,
      6,
    );
    // no preset is 8 % easier than the default table
    expect(advice).not.toHaveProperty('easier');
  });

  it('warns below 60 rpm only', () => {
    // the speed at which the lowest gear of the default table turns 60 rpm
    const at60 = 0.9 * 2.1;
    expect(cadenceAt(at60, 0.9)).toBeCloseTo(60);
    expect(gearingAdvice(at60 * 1.001, 'virtual', 'default')).toBeUndefined();
    expect(gearingAdvice(at60 * 0.999, 'virtual', 'default')).toBeDefined();
  });

  it('offers the smallest change that is enough, or else the easiest preset', () => {
    const current = '53/39 11-28';
    const enough = gearingAdvice(1.15 * 2.1, 'virtual', current);
    expect(enough).toMatchObject({ easier: '53/39 11-34' });
    expect(enough).toMatchObject({ bailOut: false });
    expect(gearingAdvice(0.5 * 2.1, 'virtual', current)).toMatchObject({
      easier: '46/30 11-34',
      bailOut: true,
    });
  });

  it('names a cassette with physical gears, below a ratio of 1.2', () => {
    expect(gearingAdvice(1.2 * 2.1, 'physical', 'default')).toBeUndefined();
    expect(gearingAdvice(1.07 * 2.1, 'physical', 'default')).toEqual({
      gearing: 'physical',
      chainring: 34,
      cog: 32,
    });
  });

  it('opens no dialog when there is nothing to say', async () => {
    const { c } = await rig();
    const short: Upcoming = { kind: 'route', route: makeRoute(flat(1000)) };
    c.profile.enter(200, 'tested');
    const outlook = c.rideOutlook(short);
    expect(outlook.seconds).toBeLessThan(300);
    // a route always asks for the bike, a workout with nothing to say does not (FR-34.2)
    expect(beforeRide(outlook, c.settings, false)).toMatchObject({ choose: true, list: [] });
    const workout = { name: 'Short', seconds: 120 };
    expect(beforeRide(workout, c.settings, true)).toBeUndefined();
    // without a threshold power the time is unknown, and there is no warning
    const unknown = (await rig()).c;
    localStorage.clear();
    expect(unknown.rideOutlook(short).power).toBeUndefined();
  });

  it('keeps the warning when the reminders are off', async () => {
    const { c } = await rig({ reminders: false });
    c.profile.enter(120, 'tested');
    const content = beforeRide(c.rideOutlook({ kind: 'route', route }), c.settings, false);
    expect(content?.list).toEqual([]);
    expect(content?.gearing.normal?.advice).toBeDefined();
  });
});

describe('easier gearing', () => {
  it('changes the table of one ride and not the setting', async () => {
    const { c, store } = await rig({ gearPreset: '53/39 11-28' });
    c.selectRoute(makeRoute(flat(1000)));
    c.useGearPreset('46/30 11-34');
    c.toggleRecording();
    c.state.gear = 1;
    expect(c.state.ratio).toBe(gearTable('46/30 11-34')[0]);
    expect(c.settings.gearPreset).toBe('53/39 11-28');
    await vi.advanceTimersByTimeAsync(3000);
    const ride = (await c.stop())!;
    expect(summarizeRide(ride, c.settings).setup.gearPreset).toBe('46/30 11-34');
    expect(c.state.preset).toBeUndefined();
    expect((await store.listHistory())[0]?.gearPreset).toBe('46/30 11-34');
  });

  it('goes with another choice of ride', async () => {
    const { c } = await rig();
    c.selectRoute(makeRoute(flat(1000)));
    c.useGearPreset('46/30 11-34');
    c.selectWorkout(undefined);
    expect(c.state.preset).toBeUndefined();
  });
});

describe('bail-out gears', () => {
  const steps = [1, 0.87, 0.76, 0.66];
  const sim = (settings: Settings, bailOut: number) =>
    simulationParams({ settings, gear: 1, bailOut, baseGradient: 0.1, range }).params.gradientPct;

  it('lowers the resistance by the share of the step, in both gearing modes', async () => {
    for (const gearing of ['virtual', 'physical'] as const) {
      const { c, trainer } = await rig({ gearing });
      const settings = c.settings;
      // at a standstill there is no air resistance in the sent gradient
      trainer.cadence = 0;
      c.state.gear = gearing === 'virtual' ? 1 : 12;
      c.state.gradient = 0.1;
      for (const step of [1, 2, 3]) {
        await vi.advanceTimersByTimeAsync(300);
        c.shift(-1);
        await vi.advanceTimersByTimeAsync(300);
        expect(c.state.bailOut).toBe(step);
        expect(c.state.k).toBeCloseTo(
          steps[step]! * (gearing === 'virtual' ? 0.9 / (34 / 14) : 1),
          6,
        );
        expect(trainer.lastSim?.gradient).toBe(Math.round(sim(settings, step) * 100));
      }
      expect(c.canShiftEasier).toBe(false);
      c.shift(-1);
      expect(c.state.bailOut).toBe(3);
      for (let i = 0; i < 3; i++) c.shift(1);
      expect(c.state.bailOut).toBe(0);
      expect(c.state.gear).toBe(gearing === 'virtual' ? 1 : 12);
      if (gearing === 'physical') expect(c.canShiftHarder).toBe(false);
    }
  });

  it('slows the distance off a route, and not on one', async () => {
    const run = async (bail: boolean, route?: Route) => {
      const { c, trainer } = await rig({ gearing: 'physical' });
      trainer.riderPower = 200;
      if (route) c.selectRoute(route);
      c.toggleRecording();
      if (bail) for (let i = 0; i < 3; i++) c.shift(-1);
      await vi.advanceTimersByTimeAsync(60_000);
      const distance = c.state.distance;
      c.dispose();
      await c.stop();
      return distance;
    };
    const route = makeRoute(flat(2000, 0.08));
    expect(await run(true, route)).toBeCloseTo(await run(false, route), 6);
    expect(await run(true)).toBeLessThan(await run(false));
  });

  it('records the step in the CSV and the seconds in the summary', async () => {
    const { c } = await rig();
    c.toggleRecording();
    c.state.gear = 1;
    await vi.advanceTimersByTimeAsync(2000);
    c.shift(-1);
    c.shift(-1);
    await vi.advanceTimersByTimeAsync(3000);
    const ride = (await c.stop())!;
    expect(samplesCsv(ride)).toContain(',B2,');
    expect(summarizeRide(ride, c.settings).bailOutSeconds).toBe(3);
    // every ride starts without one
    c.shift(-1);
    c.toggleRecording();
    expect(c.state.bailOut).toBe(0);
  });

  it('comes back after a reload', async () => {
    const { c, store } = await rig();
    c.toggleRecording();
    c.state.gear = 1;
    c.shift(-1);
    await vi.advanceTimersByTimeAsync(12_000);
    c.dispose();
    const again = new Controller({
      settings: { ...DEFAULT_SETTINGS },
      store,
      createTrainer: async () => new MockTrainer(),
      createStrap: async () => {
        throw new Error('no strap');
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    again.resumeRecovered();
    expect(again.state.bailOut).toBe(1);
    again.dispose();
  });

  it('has none in ERG, the gear calibration ride, or a trainer test', async () => {
    const { c } = await rig();
    c.state.gear = 1;
    c.shift(-1);
    c.selectWorkout({
      name: 'Erg',
      segments: [{ type: 'steady', seconds: 60, watts: 150, control: 'erg' }],
    } as never);
    c.toggleRecording();
    await vi.advanceTimersByTimeAsync(2000);
    expect(c.ergActive).toBe(true);
    expect(c.state.bailOut).toBe(0);
    c.shift(-1);
    expect(c.state.bailOut).toBe(0);
    await c.stop();

    c.state.gear = 1;
    c.shift(-1);
    c.startCalibration();
    expect(c.state.bailOut).toBe(0);
    c.shift(-1);
    expect(c.state.bailOut).toBe(0);
    c.calibration?.cancel();

    c.state.gear = 1;
    c.shift(-1);
    expect(c.startTrainerTest('mass')).toBe(true);
    c.shift(-1);
    expect(c.state.bailOut).toBe(0);
    c.closeTrainerTest();
    c.dispose();
  });
});
