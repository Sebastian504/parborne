import { describe, expect, it } from 'vitest';
import { onYourPar, readField, standingAt, type Rival, type Standing } from '../src/field';
import { pack, packTrace, unpackTrace } from '../src/packed';
import { positionAt, timeAt, totalOf, type Timeline } from '../src/par';

const LENGTH = 1000;
/** A ride at a steady speed, as a line over a course of 100 m steps */
const steady = (speed: number): Timeline => ({
  step: 100,
  length: LENGTH,
  times: Array.from({ length: 11 }, (_, i) => (i * 100) / speed),
});
const rival = (name: string, speed: number): Rival => ({ name, line: steady(speed) });

describe('a rival on your par (FR-37)', () => {
  it('finishes with their score on your par, and keeps their pacing', () => {
    // their par: 10 m/s; they rode the first half at 8 m/s and the second at 12.5 m/s
    const trace = Array.from({ length: 103 }, (_, t) =>
      Math.round(t <= 62.5 ? t * 8 : 500 + (t - 62.5) * 12.5),
    );
    const theirs = { seconds: 102.5, trace, parTimes: steady(10).times };
    const yours = steady(5);
    const line = onYourPar(theirs, yours, LENGTH)!;
    expect(totalOf(line)).toBeCloseTo(yours.times.at(-1)! * 1.025, 5);
    expect(timeAt(line, 500) / timeAt(yours, 500)).toBeCloseTo(62.5 / 50, 2);
    expect(onYourPar({ ...theirs, parTimes: [0, 1] }, yours, LENGTH)).toBeUndefined();
  });

  it('is read from packed rows, and an unreadable one is left out', async () => {
    const trace = [0, 9, 20, 29];
    expect(await unpackTrace(await packTrace(trace))).toEqual(trace);
    const row = {
      name: 'Anna',
      score: -0.02,
      trace: await packTrace(trace),
      par_times: await pack([0, 50, 100]),
      mine: false,
    };
    const rides = await readField([row, { ...row, name: 'Ben', trace: 'bm90IGd6aXA=' }]);
    expect(rides).toHaveLength(1);
    expect(rides[0]).toMatchObject({ name: 'Anna', seconds: 98, trace });
  });

  it('takes under 1 MB for 100 riders and an hour', async () => {
    const trace = Array.from({ length: 3600 }, (_, t) =>
      Math.round(t * 8 + 40 * Math.sin(t / 30) + 3 * Math.sin(t / 3.7)),
    );
    const parTimes = Array.from({ length: 1160 }, (_, i) => Math.round(i * 310.3 + 7) / 100);
    const one = (await packTrace(trace)).length + (await pack(parTimes)).length;
    expect(one * 100).toBeLessThan(1_000_000);
  });
});

describe('ahead and behind (FR-37.3)', () => {
  const rivals = [rival('Fast', 12), rival('Quick', 11), rival('Slow', 9), rival('Slower', 8)];
  /** You ride at 10 m/s */
  const at = (x: number, was?: Standing, list = rivals) => standingAt(list, x / 10, x, was);

  it('leaves both empty over the first 100 m', () => {
    expect(at(99)).toBeUndefined();
    expect(at(100)).toBeDefined();
  });

  it('gives the closest of each side, and your place', () => {
    expect(at(500)).toMatchObject({ next: 'Quick', last: 'Slow', place: 3, of: 5 });
  });

  it('names up to three more ahead of the next one, closest first', () => {
    const list = [12, 13, 14, 15, 16].map((v) => rival(`at ${v}`, v));
    expect(at(500, undefined, list)).toMatchObject({
      next: 'at 12',
      then: ['at 13', 'at 14', 'at 15'],
      place: 6,
    });
  });

  it('makes the rider you pass the one behind, and brings up the next', () => {
    const list = [rival('Far', 12), rival('Near', 10.5)];
    // at 400 m after 40 s: both have passed, Near last
    const before = standingAt(list, 40, 400)!;
    expect(before).toMatchObject({ next: 'Near', place: 3 });
    expect(before.last).toBeUndefined();
    // a sprint takes you past Near
    expect(standingAt(list, 41, 450, before)).toMatchObject({
      next: 'Far',
      last: 'Near',
      place: 2,
    });
  });

  it('does not swap two level riders back and forth', () => {
    const list = [rival('Level', 10)];
    let s = standingAt(list, 50.3, 500)!;
    expect(s.next).toBe('Level');
    for (const t of [49.7, 50.5, 49.2, 50]) {
      s = standingAt(list, t, 500, s)!;
      expect(s.next).toBe('Level');
    }
    s = standingAt(list, 49, 500, s)!;
    expect(s).toMatchObject({ last: 'Level', place: 1 });
    expect(s.next).toBeUndefined();
    s = standingAt(list, 50.9, 500, s)!;
    expect(s.last).toBe('Level');
    s = standingAt(list, 51, 500, s)!;
    expect(s.next).toBe('Level');
  });

  it('keeps the rider ahead while another is level with them', () => {
    const list = [rival('A', 11), rival('B', 11.1)];
    const s = standingAt(list, 50, 500)!;
    expect(s.next).toBe('A');
    expect(standingAt(list, 50, 500, { ...s, next: 'B' })!.next).toBe('B');
  });

  it('shows leading, last, alone, and behind a finished rider', () => {
    expect(at(500, undefined, [rival('Slow', 9)])).toMatchObject({ place: 1, of: 2 });
    expect(at(500, undefined, [rival('Slow', 9)])!.next).toBeUndefined();
    expect(at(500, undefined, [rival('Fast', 12)])!.last).toBeUndefined();
    expect(at(500, undefined, [])).toMatchObject({ place: 1, of: 1 });
    // they finished long ago and wait at the end
    const list = [rival('Done', 100)];
    expect(positionAt(list[0]!.line, 60)).toBe(LENGTH);
    expect(standingAt(list, 60, 600)).toMatchObject({ next: 'Done', place: 2 });
  });
});
