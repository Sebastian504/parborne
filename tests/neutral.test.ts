import { Decoder, Stream } from '@garmin/fitsdk';
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockTrainer } from '../src/ble/mock';
import { Controller } from '../src/controller';
import { RACE_COURSES } from '../src/courses';
import { buildFit, totals } from '../src/fit';
import { fillZones } from '../src/fitFill';
import { neutralZones, zoneSeconds } from '../src/neutral';
import { parOf, steadyRide, totalOf } from '../src/par';
import { bodyOf } from '../src/bikes';
import { courseOf } from '../src/race';
import { MemoryRaceStore } from '../src/raceStore';
import { roadPoints } from '../src/rideImage';
import { samplesCsv, summarizeRide } from '../src/rideSummary';
import { parseRouteText, routeFromFile, type Route } from '../src/route';
import { estimateFromRoute, makeEstimator, routeFacts } from '../src/routeFacts';
import { timeFromPower } from '../src/serverCheck';
import { MemoryStore } from '../src/storage';
import { DEFAULT_SETTINGS, type Ride } from '../src/types';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-27T10:00:00Z'));
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

const M_PER_DEG = (Math.PI / 180) * 6_371_008.8;
const STEP = 25;

/** A road due north, of stretches given as [metres, gradient in percent] */
function road(...stretches: [number, number][]): Route {
  const elevation = [2000];
  for (const [metres, pct] of stretches) {
    for (let d = 0; d < metres; d += STEP) elevation.push(elevation.at(-1)! + (STEP * pct) / 100);
  }
  const r = routeFromFile({
    format: 'trainer-app-route',
    version: 1,
    name: 'Road',
    step: STEP,
    elevation,
    lat: elevation.map((_, i) => 47 + (i * STEP) / M_PER_DEG),
    lon: elevation.map(() => 8),
  });
  if (!r.ok) throw new Error(r.error);
  return r.value.route;
}

/** 500 m at 2 %, 800 m at −6 %, 500 m at 2 % */
const hilly = () => road([500, 2], [800, -6], [500, 2]);
const spans = (r: Route) => neutralZones(r).map((z) => [z.from, z.to]);

describe('which stretches are neutralized (FR-33.1)', () => {
  it('takes a descent the reference rider would coast down faster than 40 km/h', () => {
    expect(spans(road([500, 0], [600, -3.4], [500, 0]))).toEqual([[500, 1100]]);
    expect(spans(road([500, 0], [600, -3.2], [500, 0]))).toEqual([]);
  });

  it('counts a stretch of 500 m or more', () => {
    expect(spans(road([500, 0], [500, -5], [500, 0]))).toEqual([[500, 1000]]);
    expect(spans(road([500, 0], [475, -5], [500, 0]))).toEqual([]);
  });

  it('joins stretches no more than 100 m apart', () => {
    const two = (gap: number) => road([500, 0], [300, -5], [gap, 0], [300, -5], [500, 0]);
    expect(spans(two(100))).toEqual([[500, 1200]]);
    expect(spans(two(125))).toEqual([]);
  });

  it('takes the whole descent around a zone, and joins zones on the same one', () => {
    const fast: [number, number] = [500, -5];
    expect(spans(road([500, 1], [300, -1], fast, [200, -2], [500, 1]))).toEqual([[500, 1500]]);
    expect(spans(road([500, 1], fast, [600, -1], fast, [500, 1]))).toEqual([[500, 2100]]);
    // a short flat or rise does not end the descent, a longer one does
    expect(spans(road([500, 1], fast, [100, 1], [300, -1], [500, 1]))).toEqual([[500, 1400]]);
    expect(spans(road([500, 1], fast, [125, 1], [300, -1], [500, 1]))).toEqual([[500, 1000]]);
    // and a shallow descent alone is ridden
    expect(spans(road([500, 1], [2000, -2], [500, 1]))).toEqual([]);
  });

  it('gives 20 s plus 10 s per kilometre, at most 90 s', () => {
    expect([500, 1400, 7000, 20_000].map(zoneSeconds)).toEqual([25, 34, 90, 90]);
  });

  it('finds the zones of the built-in routes, and none on a race course', () => {
    const found: Record<string, [number, number]> = {};
    for (const f of readdirSync('routes').filter((f) => f.endsWith('.gpx'))) {
      const r = parseRouteText(readFileSync(`routes/${f}`, 'utf8'), f, new DOMParser());
      if (!r.ok) throw new Error(r.error);
      const zones = neutralZones(r.value.route);
      if (!zones.length) continue;
      const km = zones.reduce((a, z) => a + z.to - z.from, 0) / 1000;
      found[f.replace('.gpx', '')] = [zones.length, Math.round(km * 10) / 10];
      const id = `builtin:${f.replace('.gpx', '').toLowerCase()}`;
      expect(RACE_COURSES).not.toContain(id);
    }
    expect(found).toEqual({
      'Wuling Pass (Taiwan)': [7, 9.9],
      Petersberg: [3, 6.6],
      Tuscany: [2, 6.1],
      Lanzarote: [3, 2.8],
      Etna: [1, 2.1],
      'Mt Blue Sky': [1, 2.1],
      'Col des Borderes': [1, 0.7],
    });
  });

  it('changes the fingerprint of a route with zones only', () => {
    const flat = road([1800, 1]);
    // as before there were zones
    expect(courseOf(flat)).toMatch(/^[0-9a-f]{28}$/);
    expect(courseOf(road([1800, 1]))).toBe(courseOf(flat));
    expect(neutralZones(flat)).toEqual([]);
  });
});

describe('times (FR-33.3)', () => {
  const body = bodyOf(DEFAULT_SETTINGS.riderMass);

  it('lets par pass over a zone in no time and at the same speed', () => {
    const r = hilly();
    const t = steadyRide(r, 200, body);
    const at = (m: number) => t.times[m / STEP]!;
    expect(at(1300)).toBe(at(500));
    // the 500 m after the zone, at the speed of before it, on the same gradient
    expect(at(1325) - at(1300)).toBeCloseTo(at(500) - at(475), 0);
    expect(parOf(r, { cp: 250, wprime: 15 }, body).seconds).toBeLessThan(totalOf(t) + 60);
  });

  it('estimates the ridden road plus the fixed time', () => {
    const r = hilly();
    const p = { ...body, power: 200, difficulty: 100 };
    const zone = neutralZones(r)[0]!;
    const full = estimateFromRoute(r, p).seconds;
    const alone = estimateFromRoute(road([1000, 2]), p).seconds;
    expect(full).toBeCloseTo(alone + zone.seconds, 0);
    expect(makeEstimator(p)(routeFacts(r)).seconds).toBeCloseTo(full, 0);
  });
});

class SteadyTrainer extends MockTrainer {
  watts = 200;
  override get power(): number {
    return this.watts;
  }
}

async function rig(store = new MemoryStore()) {
  const trainer = new SteadyTrainer();
  const c = new Controller({
    settings: { ...DEFAULT_SETTINGS },
    store,
    races: new MemoryRaceStore(),
    createTrainer: async () => trainer,
    createStrap: async () => {
      throw new Error('no strap');
    },
  });
  await c.connect('trainer');
  await vi.advanceTimersByTimeAsync(1100);
  return { c, trainer, store };
}
const run = (s: number) => vi.advanceTimersByTimeAsync(s * 1000);

async function start(c: Controller, r = hilly()) {
  c.selectRoute(r);
  c.toggleRecording();
}

async function intoZone(c: Controller) {
  while (!c.recorder.ride!.route!.passing) await run(1);
}

async function finish(c: Controller) {
  while (!c.routeComplete) await run(1);
}

const raceOf = (c: Controller) => c.recorder.ride!.route!.race!;
const powers = (ride: Ride) => ride.samples.map((s) => s.power ?? null);

describe('the fast-forward (FR-33.2)', () => {
  it('passes the zone in its fixed time, which the race time leaves out', async () => {
    const { c } = await rig();
    const r = hilly();
    await start(c, r);
    await intoZone(c);
    const zone = neutralZones(r)[0]!;
    const distance = c.state.distance;
    const speed = c.state.modelSpeed;
    expect(c.state.gradient).toBe(0);
    expect(c.neutralNow).toEqual({ left: zone.seconds });
    expect(c.canSkipRoute).toBe(false);
    await run(10);
    expect(c.neutralNow).toEqual({ left: zone.seconds - 10 });
    expect(c.shownPosition()).toBeGreaterThan(zone.from);
    expect(c.shownPosition()).toBeLessThan(zone.to);
    expect(c.shownPosition(true)).toBe(zone.from);
    await run(zone.seconds - 10);
    expect(c.recorder.ride!.route!.passing).toBe(false);
    expect(c.state.distance).toBe(distance);
    expect(c.state.modelSpeed).toBe(speed);
    expect(c.routePosition).toBeGreaterThanOrEqual(zone.to);
    await finish(c);
    const ride = c.recorder.ride!;
    const race = raceOf(c);
    expect(race.leftOut).toBe(zone.seconds);
    const wall = (ride.samples.at(-1)!.t - race.startedAt) / 1000;
    expect(wall - race.seconds!).toBeGreaterThan(zone.seconds - 1);
    expect(wall - race.seconds!).toBeLessThan(zone.seconds + 1);
    expect(ride.samples.filter((s) => s.neutral)).toHaveLength(zone.seconds);
  });

  it('warns 200 m before', async () => {
    const { c } = await rig();
    await start(c);
    while (c.routePosition < 320) await run(1);
    expect(c.neutralNow).toEqual({ ahead: 500 - c.routePosition });
  });

  it('leaves out no more than the fixed time with a pause inside', async () => {
    const { c } = await rig();
    await start(c);
    await intoZone(c);
    await run(5);
    c.toggleRecording();
    await run(100);
    c.toggleRecording();
    await finish(c);
    expect(raceOf(c).leftOut).toBe(neutralZones(c.route!)[0]!.seconds);
  });

  it('does not auto-pause while coasting through it', async () => {
    const { c, trainer } = await rig();
    await start(c);
    await intoZone(c);
    trainer.watts = 0;
    trainer.cadence = 0;
    await run(neutralZones(c.route!)[0]!.seconds - 1);
    expect(c.recorder.status).toBe('running');
  });

  it('resumes the zone after a reload, with clock and position', async () => {
    const first = await rig();
    await start(first.c);
    await intoZone(first.c);
    await run(8);
    const position = first.c.routePosition;
    first.c.recorder.save();
    await first.c.recorder.flush();
    first.c.dispose();
    vi.clearAllTimers();
    const { c } = await rig(first.store);
    await run(1);
    c.resumeRecovered();
    const zone = neutralZones(c.route!)[0]!;
    expect(c.routePosition).toBeCloseTo(position, 0);
    expect((c.neutralNow as { left: number }).left).toBeLessThan(zone.seconds - 8);
    await finish(c);
    expect(raceOf(c).leftOut).toBe(zone.seconds);
  });

  it('ends the race at the start of a zone that reaches the finish', async () => {
    const { c } = await rig();
    const r = road([500, 2], [600, -6]);
    await start(c, r);
    await intoZone(c);
    expect(raceOf(c).seconds).toBeGreaterThan(0);
    expect(c.routeComplete).toBe(false);
    await finish(c);
    const ride = c.recorder.ride!;
    expect(timeFromPower(r, powers(ride), bodyOf(DEFAULT_SETTINGS.riderMass))).toBeCloseTo(
      raceOf(c).seconds!,
      0,
    );
  });
});

async function ridden() {
  const { c } = await rig();
  const r = hilly();
  await start(c, r);
  await finish(c);
  const race = { ...raceOf(c) };
  const ride = (await c.stop())!;
  return { ride, r, race, zone: neutralZones(r)[0]! };
}

describe('the server check (FR-33.7)', () => {
  it('has the time of the app within 0.5 %', async () => {
    const { ride, r, race } = await ridden();
    const seconds = timeFromPower(r, powers(ride), bodyOf(DEFAULT_SETTINGS.riderMass))!;
    expect(Math.abs(seconds - race.seconds!) / race.seconds!).toBeLessThan(0.005);
  });
});

describe('recording (FR-33.6)', () => {
  it('leaves the zone out of distance, descent, and averages', async () => {
    const { ride, zone } = await ridden();
    const t = totals(ride);
    expect(t.neutralSec).toBe(zone.seconds);
    expect(t.distance).toBeLessThan(1800 - 800 + 60);
    const summary = summarizeRide(ride, DEFAULT_SETTINGS);
    expect(summary.route!.neutralSeconds).toBe(zone.seconds);
    expect(samplesCsv(ride).split('\n')[0]).toMatch(/,neutral$/);
    const { pts, zones } = roadPoints(ride);
    expect(zones).toHaveLength(1);
    expect(pts.at(-1)!.distance).toBeCloseTo(t.distance + 800, 0);
  });

  it('fills the FIT file in as if the zone had been coasted', async () => {
    const { ride, zone } = await ridden();
    const filled = fillZones(ride);
    const coasted = filled.samples.filter((s) => s.power === 0 && s.heartRate === undefined);
    // no gap in time or road
    filled.samples.slice(1).forEach((s, i) => {
      expect(s.t - filled.samples[i]!.t).toBe(1000);
      expect(s.distance - filled.samples[i]!.distance).toBeLessThan(25);
      expect(s.lat! - filled.samples[i]!.lat!).toBeLessThan(25 / M_PER_DEG);
    });
    expect(filled.samples.at(-1)!.distance).toBeCloseTo(totals(ride).distance + 800, 0);
    expect(coasted.length).toBeGreaterThan(zone.seconds);
    const before = totals(ride);
    const after = totals(filled);
    expect(after.end).toBe(before.end);
    expect(after.elapsedSec - before.elapsedSec).toBe(coasted.length - zone.seconds);

    const { messages, errors } = new Decoder(Stream.fromByteArray(buildFit(ride))).read();
    expect(errors).toEqual([]);
    expect(messages.recordMesgs).toHaveLength(filled.samples.length);
    expect(messages.sessionMesgs![0]!.totalDescent).toBeGreaterThan(45);
  });
});
