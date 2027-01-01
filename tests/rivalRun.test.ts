/** Rival ghosts in a scored race, against the mock trainer and a field made for the test (FR-37) */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { measuredAbility } from '../src/ability';
import { MockTrainer } from '../src/ble/mock';
import { bodyOf } from '../src/bikes';
import { MemoryBoardStore } from '../src/boardStore';
import { Controller, FIELD_KEY, type FieldSource } from '../src/controller';
import type { FieldRow } from '../src/field';
import { pack, packTrace } from '../src/packed';
import { parOf, positionAt, steadyRide, totalOf } from '../src/par';
import { ProfileStore } from '../src/powerProfile';
import { parseRouteText } from '../src/route';
import { MemoryStore } from '../src/storage';
import { DEFAULT_SETTINGS } from '../src/types';

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'],
  });
  vi.setSystemTime(new Date('2026-12-27T10:00:00Z'));
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

const parsed = parseRouteText(readFileSync('routes/Tokyo.gpx', 'utf8'), 'Tokyo');
if (!parsed.ok) throw new Error(parsed.error);
const tokyo = parsed.value.route;
const body = bodyOf(DEFAULT_SETTINGS.riderMass);
const ABILITY = { cp: 200, wprime: 15 };
const par = parOf(tokyo, ABILITY, body);
const PAR_W = Math.round(par.power);

class SteadyTrainer extends MockTrainer {
  watts = PAR_W;
  override get power(): number {
    return this.watts;
  }
}

/** A rider who rode the course at a steady power against the same par */
async function row(name: string, watts: number, mine = false): Promise<FieldRow> {
  const ride = steadyRide(tokyo, watts, body);
  const seconds = totalOf(ride);
  const trace = Array.from({ length: Math.floor(seconds) + 1 }, (_, t) =>
    Math.round(positionAt(ride, t)),
  );
  return {
    name,
    score: (seconds - par.seconds) / par.seconds,
    trace: await packTrace(trace),
    par_times: await pack(par.times),
    mine,
  };
}

/** Unpacking is real I/O, which the fake timers do not drive */
async function settle() {
  for (let i = 0; i < 20; i++) await new Promise((res) => setImmediate(res));
}
/** Waits for that I/O, however long the machine takes; the test's own expectation says if not */
async function until(done: () => boolean) {
  const end = performance.now() + 4000;
  while (!done() && performance.now() < end) await new Promise((res) => setImmediate(res));
}
const fieldReady = (c: Controller) => until(() => c.raceNow?.field === 'ready');
async function run(s: number) {
  await settle();
  await vi.advanceTimersByTimeAsync(s * 1000);
}

async function rig(source: FieldSource | undefined, state: 'measured' | 'none' = 'measured') {
  if (state === 'measured') {
    const ability = measuredAbility(ABILITY, Date.now());
    localStorage.setItem('trainer-app.profile', JSON.stringify({ ability, efforts: [] }));
  }
  const trainer = new SteadyTrainer();
  const store = new MemoryStore();
  const boards = new MemoryBoardStore();
  const make = () => {
    const c = new Controller({
      settings: { ...DEFAULT_SETTINGS },
      store,
      boards,
      profile: new ProfileStore(),
      createTrainer: async () => trainer,
      createStrap: async () => {
        throw new Error('no strap');
      },
    });
    c.fieldSource = source;
    return c;
  };
  const c = make();
  await c.connect('trainer');
  await vi.advanceTimersByTimeAsync(1100);
  return { c, trainer, make, store };
}

function start(c: Controller) {
  c.selectRace({ kind: 'scored', course: 'builtin:tokyo', route: tokyo });
  c.endWarmup();
  c.toggleRecording();
}

const field = async () => [
  await row('Anna', PAR_W + 30),
  await row('Ben', PAR_W - 30),
  await row('Seb', PAR_W - 10, true),
];
const source = (rows: FieldRow[]) => ({
  signedIn: () => true,
  field: vi.fn(async () => rows),
});

describe('rival ghosts', () => {
  it('shows four ghosts, the gaps, and the place, and keeps the place with the result', async () => {
    const s = source(await field());
    const { c } = await rig(s);
    start(c);
    expect(s.field).toHaveBeenCalledTimes(1);
    await fieldReady(c);
    await run(5);
    expect(c.raceNow!.ahead).toBeUndefined();
    expect(c.raceNow!.behind).toBeUndefined();
    await run(40);
    const now = c.raceNow!;
    expect(now).toMatchObject({ place: 2, of: 3, field: 'ready' });
    expect(now.ahead).toMatchObject({ name: 'Anna' });
    expect(now.ahead!.gap).toBeGreaterThan(1);
    expect(now.behind).toMatchObject({ name: 'Ben' });
    expect(now.behind!.gap).toBeLessThan(-1);
    expect(now.best!.gap).toBeLessThan(0);
    expect(now.par!.position).toBeGreaterThan(0);
    while (!c.routeComplete) await run(1);
    await run(2);
    const ride = (await c.stop())!;
    expect(ride.scored!.result).toMatchObject({ fieldPlace: 2, fieldSize: 3 });
    // nothing of others is in the ride, and the field is gone
    expect(JSON.stringify(ride)).not.toContain('Anna');
    expect(localStorage.getItem(FIELD_KEY)).toBeNull();
    c.dispose();
  });

  it('switches each ghost off by itself, and all with Ghost', async () => {
    const { c } = await rig(source(await field()));
    start(c);
    await fieldReady(c);
    await run(30);
    c.updateSettings({ ...c.settings, aheadGhost: false, parGhost: false });
    expect(c.raceNow!.ahead).toBeUndefined();
    expect(c.raceNow!.par).toBeUndefined();
    expect(c.raceNow!.behind).toBeDefined();
    c.updateSettings({ ...c.settings, ghost: false });
    expect(c.raceNow).toBeUndefined();
    c.dispose();
  });

  it('starts at once with a slow server, and takes the field when it arrives', async () => {
    let arrive!: (rows: FieldRow[]) => void;
    const slow = new Promise<FieldRow[]>((res) => (arrive = res));
    const { c } = await rig({ signedIn: () => true, field: () => slow });
    start(c);
    expect(c.recorder.status).toBe('running');
    await run(30);
    expect(c.raceNow).toMatchObject({ field: 'loading' });
    expect(c.raceNow!.par).toBeDefined();
    arrive(await field());
    await fieldReady(c);
    await run(1);
    expect(c.raceNow).toMatchObject({ field: 'ready', of: 3 });
    c.dispose();
  });

  it('races on with par when the server cannot be reached', async () => {
    const { c } = await rig({
      signedIn: () => true,
      field: () => Promise.reject(new Error('offline')),
    });
    start(c);
    await run(30);
    expect(c.raceNow).toMatchObject({ field: 'failed' });
    expect(c.raceNow!.par).toBeDefined();
    c.dispose();
  });

  it('keeps the same field over a reload, without asking again', async () => {
    const s = source(await field());
    const { c, make, store } = await rig(s);
    start(c);
    await fieldReady(c);
    await run(30);
    c.dispose();
    const next = make();
    await run(1);
    next.recovered = await store.loadInProgress();
    next.resumeRecovered();
    await fieldReady(next);
    await run(30);
    expect(s.field).toHaveBeenCalledTimes(1);
    expect(next.raceNow).toMatchObject({ field: 'ready', of: 3 });
    next.dispose();
  });

  it('asks for no rivals when signed out or without a threshold power', async () => {
    const out = { signedIn: () => false, field: vi.fn() };
    const a = await rig(out);
    start(a.c);
    await run(30);
    expect(a.c.raceNow!.field).toBeUndefined();
    a.c.dispose();
    localStorage.clear();
    const without = source([]);
    const b = await rig(without, 'none');
    start(b.c);
    await run(1);
    expect(out.field).not.toHaveBeenCalled();
    expect(without.field).not.toHaveBeenCalled();
    b.c.dispose();
  });
});
