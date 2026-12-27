/**
 * Rival ghosts (FR-37): the other riders' rides of a course on your par, the riders next ahead of
 * and behind you, and your place among them. Pure: no I/O and no clock of its own.
 */
import { unpack, unpackTrace } from './packed';
import { convert, timeAt, type Timeline } from './par';
import { ghostTimeAt } from './race';

/** This many riders ahead ride along as ghosts */
export const AHEAD_SHOWN = 4;
/** Over the first metres all ghosts are level */
export const LEVEL_M = 100;
/** A rider changes from ahead to behind, or back, only this far past level, s */
export const HOLD_S = 1;
/** The months of rides a field and the current board hold */
const CURRENT_MONTHS = 24;

export function currentSince(now: number): string {
  const d = new Date(now);
  d.setMonth(d.getMonth() - CURRENT_MONTHS);
  return d.toISOString();
}

/** One line of the database function `course_field`: the series are packed */
export interface FieldRow {
  name: string;
  score: number;
  trace: string;
  par_times: string;
  /** The caller's own best upload */
  mine: boolean;
}

/** A ride of a course, as far as its ghost needs it */
export interface GhostRide {
  seconds: number;
  /** Route position in whole metres for every second of race time */
  trace: number[];
  /** Their par at every step of the course, and at its end, s */
  parTimes: number[];
}

export interface FieldRide extends GhostRide {
  name: string;
  score: number;
  mine: boolean;
}

/** Lines that cannot be read are left out */
export async function readField(rows: readonly FieldRow[]): Promise<FieldRide[]> {
  const rides = await Promise.all(
    rows.map(async (row): Promise<FieldRide | undefined> => {
      try {
        const trace = await unpackTrace(row.trace);
        const parTimes = (await unpack(row.par_times)) as number[];
        const par = parTimes.at(-1)!;
        return {
          name: row.name,
          score: row.score,
          mine: row.mine,
          // the score is (time − par) / par
          seconds: par * (1 + row.score),
          trace,
          parTimes,
        };
      } catch {
        return undefined;
      }
    }),
  );
  return rides.filter((r) => r !== undefined);
}

/**
 * Their ride placed on your par (FR-29.6), position by position. Undefined when it is not of the
 * same course. `finish` is where the race ends.
 */
export function onYourPar(ride: GhostRide, par: Timeline, finish: number): Timeline | undefined {
  if (ride.parTimes.length !== par.times.length) return undefined;
  const at = { step: par.step, length: par.length };
  const times = par.times.map((_, i) => ghostTimeAt(ride, Math.min(finish, i * par.step), finish));
  return convert({ ...at, times }, { ...at, times: ride.parTimes }, par);
}

export interface Rival {
  /** Display names are unique */
  name: string;
  line: Timeline;
}

export interface Standing {
  /** Who has passed where you are (ahead of you), and who has not (behind) */
  ahead: Set<string>;
  /** The rider next ahead, to catch, and next behind, to stay away from */
  next?: string;
  last?: string;
  /** Those ahead of the next one, closest first */
  then: string[];
  /** One more than the number of rivals ahead, out of them and you */
  place: number;
  of: number;
}

/**
 * Where you stand after race time `t` at position `x`. `was` is the standing a second ago: a role
 * changes only when a rider is `HOLD_S` past level, so that two level riders do not flicker.
 * Undefined while all are level.
 */
export function standingAt(
  rivals: readonly Rival[],
  t: number,
  x: number,
  was?: Standing,
): Standing | undefined {
  if (x < LEVEL_M) return undefined;
  // positive: their ghost passed here before you
  const gaps = new Map(rivals.map((r) => [r.name, t - timeAt(r.line, x)]));
  const ahead = new Set<string>();
  for (const [name, gap] of gaps) {
    const before = was?.ahead.has(name);
    if (before === undefined || !was ? gap > 0 : before ? gap > -HOLD_S : gap >= HOLD_S) {
      ahead.add(name);
    }
  }
  /** The closest of one side; the one of a second ago stays while no other is clearly closer */
  const closest = (side: boolean, held: string | undefined): string | undefined => {
    let best: string | undefined;
    for (const name of gaps.keys()) {
      if (ahead.has(name) !== side) continue;
      const gap = gaps.get(name)!;
      if (best === undefined || (side ? gap < gaps.get(best)! : gap > gaps.get(best)!)) best = name;
    }
    if (best === undefined || held === undefined || !gaps.has(held) || ahead.has(held) !== side) {
      return best;
    }
    return Math.abs(gaps.get(held)! - gaps.get(best)!) < HOLD_S ? held : best;
  };
  const next = closest(true, was?.next);
  const last = closest(false, was?.last);
  const then = [...ahead]
    .filter((name) => name !== next)
    .sort((a, b) => gaps.get(a)! - gaps.get(b)!)
    .slice(0, AHEAD_SHOWN - 1);
  return {
    then,
    ahead,
    ...(next !== undefined ? { next } : {}),
    ...(last !== undefined ? { last } : {}),
    place: 1 + ahead.size,
    of: 1 + gaps.size,
  };
}
