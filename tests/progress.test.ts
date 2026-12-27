import { describe, expect, it } from 'vitest';
import { measuredAbility, withRide, type Ability } from '../src/ability';
import { ProfileStore } from '../src/powerProfile';
import {
  defendNotice,
  nextTarget,
  occasionOf,
  trimLog,
  type LogEntry,
  type Standing,
} from '../src/progress';

const DAY = 86_400_000;
const T0 = Date.UTC(2027, 0, 1, 10);

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

const measured = (watts: number, extra: Partial<Standing> = {}): Standing => ({
  state: 'measured',
  watts,
  wprime: 15,
  peak: 250,
  last: watts,
  ...extra,
});

/** A profile measured at CP 244 W, with a clock the test moves */
function store(cp = 244) {
  let now = T0;
  const stored = JSON.stringify({
    ability: measuredAbility({ cp, wprime: 15 }, T0),
    efforts: [],
  });
  const p = new ProfileStore(memory({ 'trainer-app.profile': stored }), () => new Date(now));
  return { p, at: (day: number) => (now = T0 + day * DAY) };
}
const steady = (watts: number, seconds: number) => Array<number>(seconds).fill(watts);

describe('what a ride is celebrated for (FR-35.2)', () => {
  it('tells a new best from a comeback', () => {
    expect(occasionOf(measured(250), measured(252))).toMatchObject({ kind: 'best', was: 250 });
    expect(occasionOf(measured(244), measured(250))).toMatchObject({
      kind: 'comeback',
      toPeak: 0,
    });
    // a declined value raised by 1 W
    expect(occasionOf(measured(244), measured(245))).toMatchObject({
      kind: 'comeback',
      toPeak: 5,
    });
  });

  it('tells a larger W′ alone, and with a rise', () => {
    expect(occasionOf(measured(244), measured(244, { wprime: 16 }))).toEqual({
      kind: 'sprint',
      was: 15,
      now: 16,
    });
    expect(occasionOf(measured(244), measured(246, { wprime: 16 }))).toMatchObject({
      kind: 'comeback',
      sprint: { was: 15, now: 16 },
    });
    expect(occasionOf(measured(244), measured(244))).toBeUndefined();
  });

  it('celebrates nothing entered', () => {
    const entered = (watts: number): Standing => ({ state: 'entered', watts, wprime: 15 });
    expect(occasionOf(entered(200), entered(230))).toBeUndefined();
  });

  it('celebrates a measurement, and names no old number that was higher', () => {
    const before: Standing = { state: 'entered', watts: 250, wprime: 15, last: 250 };
    expect(occasionOf(before, measured(240))).toEqual({ kind: 'measured', watts: 240 });
    expect(occasionOf(before, measured(256))).toEqual({ kind: 'measured', watts: 256, more: 6 });
    // a first measurement: an entered value is no old number
    expect(occasionOf({ state: 'entered', watts: 100, wprime: 15 }, measured(240))).toEqual({
      kind: 'measured',
      watts: 240,
    });
    expect(occasionOf({ state: 'provisional', watts: 230, last: 230 }, measured(240))).toEqual({
      kind: 'measured',
      watts: 240,
      more: 10,
    });
  });
});

describe('the next target (FR-35.4)', () => {
  const values = { cp: 244, wprime: 15 };

  it('is 5 W up, with the power for 7, 12, and 20 minutes', () => {
    expect(nextTarget(values, 244)).toEqual({
      watts: 249,
      efforts: [
        { minutes: 7, watts: 285 },
        { minutes: 12, watts: 270 },
        { minutes: 20, watts: 262 },
      ],
    });
  });

  it('ends at the peak where that is closer', () => {
    expect(nextTarget(values, 260)).toMatchObject({ watts: 249, best: 260 });
    expect(nextTarget(values, 246)).toMatchObject({ watts: 246, best: 246 });
  });

  it('raises the threshold power by the step when ridden', () => {
    const at = T0 + DAY;
    for (const cp of [243.6, 244, 244.4]) {
      const a = measuredAbility({ cp, wprime: 15.3 }, T0);
      const next = nextTarget(a, undefined);
      for (const e of next.efforts) {
        const after = withRide(a, steady(e.watts, e.minutes * 60), at);
        expect(Math.round(after.cp)).toBeGreaterThanOrEqual(next.watts);
      }
    }
  });
});

describe('the notice before a decline (FR-35.5)', () => {
  const a: Ability = measuredAbility({ cp: 244, wprime: 15 }, T0);

  it('stands from day 106 until the value falls', () => {
    expect(defendNotice(a, T0 + 105 * DAY)).toBeUndefined();
    const notice = defendNotice(a, T0 + 106 * DAY)!;
    expect(notice).toMatchObject({ watts: 244, by: T0 + 120 * DAY });
    expect(notice.efforts.map((e) => e.minutes)).toEqual([3, 7, 12, 20]);
    expect(defendNotice(a, T0 + 119 * DAY)).toBeDefined();
    expect(defendNotice(a, T0 + 120 * DAY)).toBeUndefined();
  });

  it('goes after a confirming effort', () => {
    const at = T0 + 110 * DAY;
    const [first] = defendNotice(a, at)!.efforts;
    const after = withRide(a, steady(first!.watts, first!.minutes * 60), at);
    expect(defendNotice(after, at)).toBeUndefined();
  });
});

describe('the log and the peak (FR-35.1)', () => {
  it('starts with the value of the day', () => {
    const { p } = store();
    expect(p.profile.log).toMatchObject([{ watts: 244, wprime: 15, cause: 'measured' }]);
    expect(p.profile.peak).toBe(244);
  });

  it('logs a rise with its ride, a decline, and the comeback', () => {
    const { p, at } = store();
    at(1);
    p.recordRide(steady(280, 720), T0 + DAY, [], 'Tokyo');
    const top = p.profile.peak!;
    expect(top).toBeGreaterThan(244);
    expect(p.profile.log!.at(-1)).toMatchObject({ cause: 'raised', ride: 'Tokyo', watts: top });

    at(125);
    expect(p.takeDecline()).toBeDefined();
    expect(p.profile.log!.at(-1)).toMatchObject({ cause: 'declined' });
    expect(p.profile.peak).toBe(top);
    expect(p.standing().watts).toBeLessThan(top);
  });

  it('logs nothing for a ride that only confirms', () => {
    const { p, at } = store();
    at(1);
    p.recordRide(steady(264, 720), T0 + DAY);
    expect(p.profile.log).toHaveLength(1);
  });

  it('forgets the peak on Measure again, and keeps the log', () => {
    const { p } = store();
    p.measureAgain();
    expect(p.profile.peak).toBeUndefined();
    expect(p.profile.last).toBe(244);
    expect(p.profile.log).toHaveLength(1);
  });

  it('survives a reload', () => {
    const storage = memory();
    const p = new ProfileStore(storage, () => new Date(T0));
    p.enter(200, 'entered');
    const again = new ProfileStore(storage, () => new Date(T0));
    expect(again.profile.log).toEqual(p.profile.log);
    expect(again.profile.peak).toBeUndefined();
  });

  it('drops the oldest declines first when it gets too large', () => {
    const entry = (cause: LogEntry['cause'], watts: number): LogEntry => ({
      at: new Date(T0).toISOString(),
      watts,
      wprime: 15,
      cause,
    });
    const log = [entry('measured', 1), entry('declined', 2), entry('raised', 3)];
    expect(trimLog(log, 200).map((e) => e.watts)).toEqual([1, 3]);
    expect(trimLog(log, 100).map((e) => e.watts)).toEqual([3]);
    expect(trimLog(log).length).toBe(3);
  });
});
