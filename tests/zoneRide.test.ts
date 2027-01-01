import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cadenceAt, climbingSpeed } from '../src/beforeRide';
import { MockTrainer } from '../src/ble/mock';
import { bodyOf } from '../src/bikes';
import { Controller } from '../src/controller';
import { DEFAULT_GEAR_TABLE } from '../src/gearing';
import { steadySpeed } from '../src/physics';
import { ProfileStore } from '../src/powerProfile';
import { MemoryRaceStore } from '../src/raceStore';
import { summarizeRide } from '../src/rideSummary';
import { routeFromFile, type Route } from '../src/route';
import { loadDifficulty, saveDifficulty } from '../src/routeLibrary';
import { loadSettings, saveSettings } from '../src/settings';
import { MemoryStore } from '../src/storage';
import { DEFAULT_SETTINGS, type Sample, type Settings } from '../src/types';
import { beforeRide } from '../src/ui/BeforeRide';
import { DEFAULT_ZONES } from '../src/zones';
import {
  planningPower,
  startGear,
  zoneDifficulty,
  zoneGearTable,
  zoneLabel,
  zoneShares,
  zoneState,
  zoneTarget,
} from '../src/zoneRide';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-01T10:00:00Z'));
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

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

const steep = makeRoute([...flat(500), ...flat(500, 0.12), ...flat(500)]);
const gentle = makeRoute(flat(1000, 0.01));
const body = bodyOf(75);
const pct = DEFAULT_ZONES.power;
const rpm = (route: Route, power: number, ratio: number, difficulty = 100) =>
  cadenceAt(climbingSpeed(route, difficulty, power, body), ratio);

describe('zone and planning power', () => {
  it('gives each zone its watts', () => {
    expect(zoneTarget(2, 250, pct)).toEqual({ zone: 2, low: 139, high: 188 });
    expect(zoneLabel(zoneTarget(2, 250, pct))).toBe('Z2 · 139–188 W');
    expect(zoneLabel(zoneTarget(1, 250, pct))).toBe('Z1 · up to 138 W');
  });

  it('plans with the middle of the zone, and 90 % of Z1', () => {
    expect(planningPower(2, 250, pct)).toBe(163);
    expect(planningPower(1, 250, pct)).toBe(124);
  });

  it('judges a value on a boundary into the zone it belongs to', () => {
    const t = zoneTarget(2, 250, pct);
    expect([138, 139, 188, 189].map((w) => zoneState(w, t))).toEqual([
      'below',
      'on',
      'on',
      'above',
    ]);
    expect(zoneState(0, zoneTarget(1, 250, pct))).toBe('on');
  });
});

describe('virtual gearing', () => {
  it('leaves the table alone when the lowest gear is easy enough', () => {
    expect(zoneGearTable(gentle, 100, 163, body, DEFAULT_GEAR_TABLE)).toBe(DEFAULT_GEAR_TABLE);
  });

  it('builds one from 80 rpm on the steepest stretch', () => {
    const t = zoneGearTable(steep, 100, 163, body, DEFAULT_GEAR_TABLE);
    expect(t).toHaveLength(24);
    expect(t[0]).toBeCloseTo(0.56, 1);
    expect(rpm(steep, 163, t[0]!)).toBeGreaterThanOrEqual(80);
    expect(rpm(steep, 163, t[0]!)).toBeLessThan(82);
    t.slice(1).forEach((r, i) => expect(r).toBeGreaterThan(t[i]!));
    // set by the descent of −2 %, and under the rider's highest
    expect(t[23]).toBeCloseTo(4.2, 0);
    expect(t[23]! * (80 / 60) * 2.1).toBeGreaterThanOrEqual(steadySpeed(body, 163, -0.02));
    expect(t[23]).toBeLessThanOrEqual(4.8);
  });

  it('never goes above the highest gear of the table', () => {
    const narrow = DEFAULT_GEAR_TABLE.map((r) => Math.min(r, 3));
    expect(zoneGearTable(steep, 100, 163, body, narrow).at(-1)).toBe(3);
  });

  it('starts nearest to 80 rpm on the flat', () => {
    const t = zoneGearTable(steep, 100, 163, body, DEFAULT_GEAR_TABLE);
    const ideal = steadySpeed(body, 163, 0) / ((80 / 60) * 2.1);
    const g = startGear(t, 163, body);
    for (const r of t) expect(Math.abs(t[g - 1]! - ideal)).toBeLessThanOrEqual(Math.abs(r - ideal));
  });
});

describe('difficulty with physical gears', () => {
  const ratio = 34 / 28;

  it('is the highest step that gives 80 rpm', () => {
    const { difficulty, enough } = zoneDifficulty(steep, 163, body, ratio);
    expect(enough).toBe(true);
    expect(difficulty % 5).toBe(0);
    expect(difficulty).toBeGreaterThanOrEqual(35);
    expect(difficulty).toBeLessThanOrEqual(45);
    expect(rpm(steep, 163, ratio, difficulty)).toBeGreaterThanOrEqual(80);
    expect(rpm(steep, 163, ratio, difficulty + 5)).toBeLessThan(80);
  });

  it('stays at 100 % where nothing is needed, and at 10 % where nothing is enough', () => {
    expect(zoneDifficulty(gentle, 163, body, ratio)).toEqual({ difficulty: 100, enough: true });
    expect(zoneDifficulty(steep, 60, body, 4)).toEqual({ difficulty: 10, enough: false });
  });
});

describe('shares', () => {
  const samples = (power: (number | undefined)[]) => power.map((p) => ({ power: p }) as Sample);
  const t = { zone: 2, low: 139, high: 188 };

  it('add up to 100 %, without the seconds with no reading', () => {
    expect(zoneShares(samples([100, 160, 200, undefined]), t)).toEqual({
      below: 34,
      on: 33,
      above: 33,
    });
    expect(zoneShares(samples([160, 160, 160, 100, 100, 200]), t)).toEqual({
      below: 33,
      on: 50,
      above: 17,
    });
    expect(zoneShares(samples([undefined]), t)).toBeUndefined();
  });
});

async function rig(settings: Partial<Settings> = {}, threshold: number | null = 250) {
  const trainer = new MockTrainer();
  const store = new MemoryStore();
  const races = new MemoryRaceStore();
  const profile = new ProfileStore(localStorage);
  if (threshold) profile.enter(threshold, 'estimated');
  const c = new Controller({
    settings: { ...DEFAULT_SETTINGS, ...settings },
    store,
    races,
    profile,
    createTrainer: async () => trainer,
    createStrap: async () => {
      throw new Error('no strap');
    },
  });
  await c.connect('trainer');
  await vi.advanceTimersByTimeAsync(0);
  trainer.riderPower = 160;
  return { c, trainer, store, races };
}

describe('a zone ride with virtual gears', () => {
  it('has the target, its own gears, and no ghost; ends in shares and a marked time', async () => {
    const { c, store, races } = await rig();
    c.selectRoute(gentle);
    c.useZone(2);
    expect(c.readyZone?.zone?.target).toEqual({ zone: 2, low: 139, high: 188 });
    c.toggleRecording();
    await vi.advanceTimersByTimeAsync(5000);
    expect(c.zoneNow).toEqual({
      target: expect.objectContaining({ zone: 2, low: 139, high: 188 }),
      state: 'on',
    });
    expect(c.ghostNow).toBeUndefined();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(c.routeComplete).toBe(true);
    expect(c.zoneNow).toBeUndefined();
    const ride = (await c.stop())!;
    expect((await races.all())[0]).toMatchObject({ id: ride.id, zone: 2 });
    const summary = summarizeRide(ride, c.settings);
    expect(summary.zoneRide).toMatchObject({ zone: 2, fromW: 139, toW: 188, percentIn: 100 });
    expect(summary.setup.gearTable).toEqual(DEFAULT_GEAR_TABLE);
    expect(summary.setup.gearPreset).toBe('default');
    expect(summary.route?.race).toEqual({ counted: true, timeSeconds: expect.any(Number) });
    expect((await store.listHistory())[0]?.zoneRide?.table).toEqual(DEFAULT_GEAR_TABLE);
  });

  it('keeps zone and gears over a reload, and against later settings', async () => {
    const first = await rig();
    first.c.selectRoute(steep);
    first.c.useZone(2);
    first.c.toggleRecording();
    await vi.advanceTimersByTimeAsync(15_000);
    const table = first.c.state.table;
    expect(table[0]).toBeLessThan(0.9);
    first.c.updateSettings({ ...first.c.settings, gearPreset: '46/30 11-34' });
    expect(first.c.state.table).toEqual(table);
    first.c.dispose();

    const { c } = await rig();
    const saved = (await first.store.loadInProgress())!;
    c.recovered = saved;
    c.resumeRecovered();
    expect(c.state.table).toEqual(table);
    expect(c.zoneNow?.target).toMatchObject({ zone: 2, low: 139, high: 188 });
    const summary = summarizeRide(saved, c.settings);
    expect(summary.setup.gearTable).toEqual(table);
    expect(summary.setup.gearPreset).toBeUndefined();
  });

  it('is gone with another choice, and after Stop', async () => {
    const { c } = await rig();
    c.selectRoute(steep);
    c.useZone(2);
    expect(c.state.table[0]).toBeLessThan(0.9);
    c.selectRoute(steep);
    expect(c.zone).toBeUndefined();
    expect(c.state.table).toBe(DEFAULT_GEAR_TABLE);
    c.useZone(3);
    c.toggleRecording();
    await vi.advanceTimersByTimeAsync(2000);
    await c.stop();
    expect(c.state.table).toBe(DEFAULT_GEAR_TABLE);
  });

  it('is not offered without a threshold power', async () => {
    const { c } = await rig({}, null);
    c.selectRoute(steep);
    expect(c.zonePlan(steep, 2, 'normal')).toBeUndefined();
    c.useZone(2);
    c.toggleRecording();
    await vi.advanceTimersByTimeAsync(1000);
    expect(c.recorder.ride?.zoneRide).toBeUndefined();
  });

  it('replaces the gearing warning in the dialog', async () => {
    const { c } = await rig();
    const o = c.rideOutlook({ kind: 'route', route: steep }, { zone: 2, bike: 'normal' });
    const content = beforeRide(o, c.settings, undefined)!;
    expect(content.gearing).toEqual({});
    expect(content.zone?.virtual?.ownTable).toBe(true);
    const best = c.rideOutlook({ kind: 'route', route: steep });
    expect(o.seconds).not.toBe(best.seconds);
  });
});

describe('a zone ride with physical gears', () => {
  it('eases the road, and leaves the stored difficulty alone', async () => {
    saveDifficulty(80);
    const { c } = await rig({ gearing: 'physical' });
    c.difficulty = 80;
    c.selectRoute(steep);
    c.useZone(2);
    const chosen = c.difficulty;
    expect(chosen).toBeLessThan(80);
    c.changeDifficulty(1);
    expect(loadDifficulty()).toBe(80);
    c.toggleRecording();
    await vi.advanceTimersByTimeAsync(3000);
    expect(c.recorder.ride?.route?.difficulty).toBe(chosen + 5);
    c.changeGradient(1);
    expect(c.difficulty).toBe(chosen + 10);
    await c.stop();
    expect(loadDifficulty()).toBe(80);
    expect(c.difficulty).toBe(80);
  });

  it('follows the gears of the bike, and gives back the difficulty on Back', async () => {
    const { c } = await rig({ gearing: 'physical' });
    c.selectRoute(steep);
    c.useZone(2);
    const with28 = c.difficulty;
    c.updateSettings({ ...c.settings, bikeCassette: '11-34' });
    expect(c.difficulty).toBeGreaterThan(with28);
    c.selectWorkout(undefined);
    expect(c.difficulty).toBe(100);
  });

  it('keeps the difficulty over a reload', async () => {
    const first = await rig({ gearing: 'physical' });
    first.c.selectRoute(steep);
    first.c.useZone(2);
    const chosen = first.c.difficulty;
    first.c.toggleRecording();
    await vi.advanceTimersByTimeAsync(15_000);
    first.c.dispose();
    const { c } = await rig({ gearing: 'physical' });
    c.recovered = (await first.store.loadInProgress())!;
    c.resumeRecovered();
    expect(c.difficulty).toBe(chosen);
    expect(loadDifficulty()).toBe(100);
  });
});

describe('settings', () => {
  it('has 50/34 and 11-28 by default, and drops what it does not know', () => {
    expect(loadSettings()).toMatchObject({
      bikeChainrings: '50/34',
      bikeCassette: '11-28',
      rideZone: 2,
    });
    saveSettings({ ...DEFAULT_SETTINGS, bikeCassette: 'x' as '11-28', rideZone: 7 });
    expect(loadSettings()).toMatchObject({ bikeCassette: '11-28', rideZone: 2 });
  });
});
