/**
 * Made-up riders with races on the race courses, for testing rival ghosts and boards: on the dev
 * server with `?mock`, and on the development project (`scripts/seed.mjs`). Their rides are checked
 * and scored by the server's own code. The same numbers on every run.
 */
import { bodyOf } from './bikes';
import type { FieldRow } from './field';
import { finishOf, jumpFrom, neutralZones, zoneAt } from './neutral';
import { PAR_VERSION, parOf } from './par';
import { ride, SPEED_MODEL_VERSION } from './physics';
import { courseOf } from './race';
import { gradientAt, headwindAt, type Route } from './route';
import {
  judge,
  judgeTest,
  replay,
  TEST_ROUTE,
  type Past,
  type Upload,
  type Verdict,
} from './serverCheck';
import { uploadRow } from './uploadRow';

export interface TestRider {
  name: string;
  cp: number;
  /** kJ */
  wprime: number;
  mass: number;
  /** Their racing as a share of the power of their own par: above 1 is under par */
  level: number;
  habit: Habit;
}

/**
 * How a rider spreads their power over a course: the share of it at points along the way, straight
 * between them.
 */
const HABITS = {
  even: [
    [0, 1],
    [1, 1],
  ],
  // far too fast, then blown
  blowup: [
    [0, 1.45],
    [0.2, 1.35],
    [0.35, 0.85],
    [0.6, 0.72],
    [1, 0.8],
  ],
  // holds back, then comes through
  negative: [
    [0, 0.72],
    [0.4, 0.85],
    [0.7, 1.15],
    [1, 1.35],
  ],
  // loses heart in the middle
  sag: [
    [0, 1.2],
    [0.3, 1],
    [0.5, 0.72],
    [0.75, 0.9],
    [1, 1.25],
  ],
} as const;
export type Habit = keyof typeof HABITS;

/** Each habit's average over the way, so that they differ in timing and not in strength */
const AVERAGE = Object.fromEntries(
  Object.entries(HABITS).map(([habit, points]) => [
    habit,
    points.slice(1).reduce((sum, [at, v], i) => {
      const [from, was] = points[i]!;
      return sum + ((at - from) * (was + v)) / 2;
    }, 0),
  ]),
) as Record<Habit, number>;

/** The habit's share at a part `f` of the way, 0 to 1 */
function shareAt(habit: Habit, f: number): number {
  const points: readonly (readonly [number, number])[] = HABITS[habit];
  const i = Math.max(
    1,
    points.findIndex(([at]) => at >= f),
  );
  const [a, va] = points[i - 1]!;
  const [b, vb] = points[i]!;
  const along = Math.min(1, Math.max(0, f - a) / (b - a));
  return (va + (vb - va) * along) / AVERAGE[habit];
}

const rider = (
  name: string,
  cp: number,
  wprime: number,
  mass: number,
  level: number,
  habit: Habit,
) => ({
  name,
  cp,
  wprime,
  mass,
  level,
  habit,
});

export const TEST_RIDERS: readonly TestRider[] = [
  rider('Test Anna', 215, 16, 61, 1.04, 'even'),
  rider('Test Ben', 290, 20, 82, 1.04, 'blowup'),
  rider('Test Carla', 180, 12, 55, 1.01, 'negative'),
  rider('Test Dario', 320, 24, 78, 0.98, 'even'),
  rider('Test Elin', 240, 15, 66, 0.91, 'sag'),
  rider('Test Frida', 200, 14, 70, 0.87, 'negative'),
  rider('Test Gian', 260, 18, 90, 0.83, 'blowup'),
  rider('Test Hanna', 170, 11, 63, 0.79, 'even'),
  rider('Test Ivo', 300, 22, 74, 0.74, 'negative'),
  rider('Test Jana', 225, 13, 58, 0.69, 'blowup'),
  rider('Test Kurt', 190, 17, 95, 0.63, 'sag'),
  rider('Test Lea', 275, 19, 68, 0.57, 'even'),
];

const DAY = 86_400_000;

/** A small seeded generator (mulberry32), seeded by a text */
function random(seed: string): () => number {
  let a = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TestUpload {
  upload: Upload;
  verdict: Extract<Verdict, { ok: true }>;
}

function accepted(upload: Upload, verdict: Verdict): TestUpload {
  if (!verdict.ok) throw new Error(`${upload.rideId}: ${verdict.error}`);
  return { upload, verdict };
}

/** The two test efforts that give a rider a measured threshold power, well before the races */
export function testEfforts(r: TestRider, now: number): TestUpload[] {
  return (
    [
      ['short', 180, 71],
      ['long', 720, 70],
    ] as const
  ).map(([kind, seconds, daysAgo]) => {
    const watts = Math.round(r.cp + (r.wprime * 1000) / seconds);
    const upload: Upload = {
      kind,
      rideId: `seed:${kind}`,
      route: TEST_ROUTE,
      date: now - daysAgo * DAY,
      seconds,
      power: new Array<number>(seconds).fill(watts),
    };
    return accepted(upload, judgeTest(upload));
  });
}

export const pastOf = (uploads: readonly TestUpload[]): Past[] =>
  uploads.map(({ upload, verdict }) => ({
    kind: upload.kind,
    date: upload.date,
    seconds: verdict.seconds,
    efforts: verdict.efforts,
  }));

/**
 * The power of every second: harder uphill, with surges and noise, around `watts` spread by the
 * rider's habit.
 * A neutral zone passes without power.
 */
function pacing(
  route: Route,
  watts: number,
  mass: number,
  habit: Habit,
  rnd: () => number,
): number[] {
  const body = bodyOf(mass);
  const zones = neutralZones(route);
  const finish = finishOf(route);
  const surge = { size: 0.04 + 0.1 * rnd(), period: 8 + 30 * rnd(), phase: 7 * rnd() };
  // not every day the same
  const depth = 0.7 + 0.5 * rnd();
  const power: number[] = [];
  let x = 0;
  let speed = 0;
  while (x < finish && power.length < 6 * 3600) {
    const slope = gradientAt(route, x) / 100;
    const p = Math.round(
      watts *
        (1 + 1.5 * Math.max(-0.05, Math.min(0.08, slope))) *
        (1 + surge.size * Math.sin(power.length / surge.period + surge.phase)) *
        (1 + depth * (shareAt(habit, x / finish) - 1)) *
        (0.96 + 0.08 * rnd()),
    );
    power.push(p);
    const m = ride(body, speed, p, slope, headwindAt(route, x), 1);
    x += m.distance;
    speed = m.speed;
    const zone = zoneAt(zones, x);
    if (zone) {
      x += zone.to - jumpFrom(zone, x);
      for (let i = 0; i < zone.seconds; i++) power.push(0);
    }
  }
  return power;
}

/** A rider's race on a course, or undefined for a course they have not raced */
export function testRace(
  r: TestRider,
  courseId: string,
  route: Route,
  now: number,
): TestUpload | undefined {
  const rnd = random(`${r.name} ${courseId}`);
  if (rnd() < 0.15) return undefined;
  const target = parOf(route, { cp: r.cp, wprime: r.wprime }, bodyOf(r.mass)).power;
  const date = now - Math.floor(1 + 59 * rnd()) * DAY;
  const past = pastOf(testEfforts(r, now));
  let level = r.level + 0.03 * (rnd() - 0.5);
  // far under par would not rank: then a little less
  for (let tries = 0; tries < 6; tries++, level -= 0.02) {
    const power = pacing(
      route,
      target * level,
      r.mass,
      r.habit,
      random(`${r.name} ${courseId} pacing`),
    );
    const seconds = replay(route, power, bodyOf(r.mass))?.seconds;
    if (seconds === undefined) return undefined;
    const upload: Upload = {
      kind: 'race',
      rideId: `seed:${courseId.replace('builtin:', '')}`,
      route: courseId,
      course: courseOf(route),
      date,
      seconds,
      model: SPEED_MODEL_VERSION,
      parVersion: PAR_VERSION,
      riderMass: r.mass,
      bike: 'normal',
      power,
    };
    const found = accepted(upload, judge(upload, route, past));
    if (found.verdict.scored && !found.verdict.scored.unofficial) return found;
  }
  return undefined;
}

/** The field of a course as the server would give it */
export async function testField(
  courseId: string,
  route: Route,
  now = Date.now(),
): Promise<FieldRow[]> {
  const rows: FieldRow[] = [];
  for (const r of TEST_RIDERS) {
    const found = testRace(r, courseId, route, now);
    if (!found) continue;
    const row = await uploadRow(r.name, found.upload, found.verdict, []);
    rows.push({
      name: r.name,
      score: row.score!,
      trace: row.trace!,
      par_times: row.par_times!,
      mine: false,
    });
  }
  return rows;
}
