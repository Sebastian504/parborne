/**
 * The server's check of an uploaded race (FR-30.6): it rides the power on its own copy of the
 * course, works out the rider's ability from the earlier uploads, and scores the race with the
 * same code as the app. Pure: the server's glue is in `supabase/functions/`.
 */
import {
  bestAverage,
  fitAbility,
  measuredAbility,
  PROVISIONAL_AFTER_DAYS,
  rideEfforts,
  stateOf,
  valuesAt,
  withEfforts,
  type Ability,
  type Effort,
} from './ability';
import { bodyOf, isBikeId, LEGACY_BIKE, type BikeId } from './bikes';
import { bandOf } from './powerProfile';
import { calibrationKindOf, CALIBRATION_COURSES, RACE_COURSES } from './courses';
import { finishOf, jumpFrom, neutralZones, zoneAt } from './neutral';
import { equivalentPower, PAR_VERSION, parOf } from './par';
import { ride, SPEED_MODEL_VERSION, type Body } from './physics';
import { courseOf } from './race';
import { gradientAt, headwindAt, type Route } from './route';
import { scoreOf, shareOf, unofficialOf } from './score';

/** 'ride' is any other recorded ride: it raises the ability and goes on no board (FR-35.7) */
export type UploadKind = 'race' | 'short' | 'long' | 'ride';

/** The `route` of an effort of the test workout, which has no course */
export const TEST_ROUTE = 'test';
/** The `route` of an upload of the kind 'ride' */
export const RIDE_ROUTE = 'ride';
/** A shorter ride has no effort that could raise anything */
export const MIN_RIDE_S = 180;
/** How many seconds more or fewer than its time a race by time may have recorded (FR-38.7) */
export const TIMED_TOLERANCE_S = 20;

export interface Upload {
  /** 'short' and 'long' are the calibration races, and the test efforts that stand in for them */
  kind: UploadKind;
  rideId: string;
  /** Library id of the course, or `TEST_ROUTE` */
  route: string;
  /** Unix ms of the Start, or of the end of a test effort */
  date: number;
  /** The time the app measured, or the length of the test effort, s */
  seconds: number;
  /** The course's fingerprint (FR-25.1), the speed model, and the setup: a race has them all */
  course?: string;
  model?: number;
  riderMass?: number;
  /** `old-standard` for a calibration race from before bike types; a test effort has none */
  bike?: BikeId;
  /** The par formula of the app that sends it; a test effort needs none */
  parVersion?: number;
  power: (number | null)[];
  /** Absent without the rider's consent */
  heartRate?: (number | null)[];
}

/** How far the server's time may be from the app's */
export const TIME_TOLERANCE = 0.01;
export const MAX_SECONDS = 6 * 3600;
const DAY = 86_400_000;

const within = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

const series = (v: unknown, max: number) =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.length <= MAX_SECONDS &&
  v.every((x) => x === null || within(x, 0, max));

/** Why an upload is refused as it stands; undefined when it can be checked */
export function invalid(u: Partial<Upload> | null, now: number): string | undefined {
  const bad = 'This upload is not as expected. Update the app.';
  if (!u || typeof u !== 'object') return bad;
  if (u.kind !== 'race' && u.kind !== 'short' && u.kind !== 'long' && u.kind !== 'ride') return bad;
  if (typeof u.rideId !== 'string' || !u.rideId || u.rideId.length > 100) return bad;
  const day = within(u.date, Date.UTC(2026, 0, 1), now + DAY);
  const heart = u.heartRate === undefined || series(u.heartRate, 250);
  if (u.kind === 'ride') {
    // no heart rate: the server keeps no seconds of these rides
    const ride =
      u.route === RIDE_ROUTE &&
      day &&
      u.heartRate === undefined &&
      within(u.seconds, MIN_RIDE_S, MAX_SECONDS) &&
      series(u.power, 2500) &&
      Math.abs(u.power!.length - u.seconds!) <= 2;
    return ride ? undefined : bad;
  }
  if (u.route === TEST_ROUTE) {
    const effort =
      day &&
      heart &&
      within(u.seconds, 60, MAX_SECONDS) &&
      u.kind === bandOf(u.seconds!) &&
      series(u.power, 2500) &&
      Math.abs(u.power!.length - u.seconds!) <= 2;
    return effort ? undefined : bad;
  }
  const timed = typeof u.route === 'string' ? calibrationKindOf(u.route) : undefined;
  if (!timed && (typeof u.route !== 'string' || !RACE_COURSES.includes(u.route))) {
    return 'This is not a race course.';
  }
  if (u.model !== SPEED_MODEL_VERSION) {
    return 'The race was ridden with another version of the speed model. Update the app.';
  }
  // a calibration race by time is not scored, so par does not matter
  if (!timed && u.parVersion !== PAR_VERSION) {
    return 'Par has changed since this version of the app. Update the app.';
  }
  const sound =
    typeof u.course === 'string' &&
    day &&
    within(u.seconds, 30, MAX_SECONDS) &&
    within(u.riderMass, 30, 200) &&
    isBikeId(u.bike) &&
    // only a calibration race can be on the bike of earlier rides: it is not scored
    (u.bike !== LEGACY_BIKE || u.kind !== 'race') &&
    series(u.power, 2500) &&
    heart &&
    (!timed ||
      (u.kind === timed &&
        u.seconds === CALIBRATION_COURSES[timed].seconds &&
        Math.abs(u.power!.length - u.seconds) <= TIMED_TOLERANCE_S));
  return sound ? undefined : bad;
}

export interface Replay {
  /** The race time, without the neutral zones */
  seconds: number;
  /** The recorded seconds that count: those outside the zones */
  counted: (number | null)[];
  /** Route position in whole metres for every second of race time, from second 0 (FR-37.1) */
  trace: number[];
}

/**
 * The course ridden by the speed model with this power each second. A neutral zone passes over its
 * fixed number of seconds and keeps the speed (FR-33.7). Undefined when the power does not get the
 * rider to the end. With a `limit` the race is one by time (FR-38): it takes that long, wherever it
 * gets to, unless it reaches the end first.
 */
export function replay(
  route: Route,
  power: readonly (number | null)[],
  body: Body,
  limit?: number,
): Replay | undefined {
  const zones = neutralZones(route);
  const finish = finishOf(route);
  const counted: (number | null)[] = [];
  const trace: number[] = [];
  let x = 0;
  let speed = 0;
  for (let i = 0; i < Math.min(power.length, limit ?? Infinity); i++) {
    const m = ride(body, speed, power[i] ?? 0, gradientAt(route, x) / 100, headwindAt(route, x), 1);
    counted.push(power[i] ?? null);
    trace.push(Math.round(x));
    if (x + m.distance >= finish) {
      const share = m.distance > 0 ? Math.max(0, (finish - x) / m.distance) : 0;
      return { seconds: counted.length - 1 + share, counted, trace };
    }
    x += m.distance;
    speed = m.speed;
    const zone = zoneAt(zones, x);
    if (zone) {
      x += zone.to - jumpFrom(zone, x);
      i += zone.seconds;
    }
  }
  if (limit !== undefined) {
    trace.push(Math.round(x));
    return { seconds: limit, counted, trace };
  }
  // the recording is in whole seconds: it may end a moment before the line
  if (x < finish * 0.99 || speed <= 0) return undefined;
  trace.push(Math.round(Math.min(x, finish)));
  return { seconds: counted.length + (finish - x) / speed, counted, trace };
}

export const timeFromPower = (
  route: Route,
  power: readonly (number | null)[],
  body: Body,
): number | undefined => replay(route, power, body)?.seconds;

/** One earlier upload, as far as the ability needs it */
export interface Past {
  kind: UploadKind;
  date: number;
  seconds: number;
  efforts: Effort[];
}

/** The average of the whole race, which a calibration measures from: its counted seconds only */
export function wholeEffort(counted: Upload['power'], seconds: number): Effort {
  const sum = counted.reduce<number>((a, p) => a + (p ?? 0), 0);
  return { seconds, watts: Math.round(sum / counted.length) };
}

/**
 * What this upload adds to the ability: its best efforts, and the race as one of its own length.
 * `counted` is given for a course with neutral zones, where a race is no such effort (FR-33.4); a
 * calibration race still measures from its counted seconds.
 */
export function effortsOf(u: Upload, seconds: number, counted?: Upload['power']): Effort[] {
  const power = u.power.map((p) => p ?? undefined);
  const race = wholeEffort(counted ?? u.power, seconds);
  const best = rideEfforts(power);
  if (u.kind === 'race' && counted) return best;
  return [
    ...best,
    { ...race, raises: seconds < 300 ? ('wprime' as const) : ('cp' as const) },
  ].filter((e) => bestAverage(power, Math.floor(e.seconds)) !== undefined);
}

/** The rider's ability from the uploads before `at`, oldest first, by the rules of FR-28 */
export function abilityFrom(past: readonly Past[], at: number): Ability | undefined {
  let a: Ability | undefined;
  let slots: Partial<Record<'short' | 'long', Effort & { date: number }>> = {};
  for (const p of [...past].filter((p) => p.date < at).sort((x, y) => x.date - y.date)) {
    if (a && !a.provisional && stateOf(a, p.date) === 'provisional') {
      a = { ...a, provisional: true };
      slots = {};
    }
    const whole = p.efforts[p.efforts.length - 1];
    if (a) a = { ...withEfforts(a, p.efforts, p.date), lastRideAt: new Date(p.date).toISOString() };
    // neither a race nor any other ride stands in for a calibration
    if (p.kind === 'race' || p.kind === 'ride' || !whole) continue;
    for (const kind of ['short', 'long'] as const) {
      const s = slots[kind];
      if (s && p.date - s.date > PROVISIONAL_AFTER_DAYS * DAY) delete slots[kind];
    }
    const held = slots[p.kind];
    if (!held || whole.watts > held.watts) {
      slots[p.kind] = { seconds: whole.seconds, watts: whole.watts, date: p.date };
    }
    if (a && stateOf(a, p.date) === 'measured') continue;
    const { short, long } = slots;
    if (!short || !long) continue;
    const fit = fitAbility(short, long);
    if (fit.ok) a = measuredAbility(fit, p.date);
  }
  return a;
}

/**
 * Did this upload raise the server's threshold power of a measured rider, in whole watts
 * (FR-35.8)? A measurement itself is no rise.
 */
export function raisedBy(past: readonly Past[], added: Past): boolean {
  const at = Math.max(added.date, ...past.map((p) => p.date)) + 1;
  const before = abilityFrom(past, at);
  if (!before?.measured) return false;
  const after = abilityFrom([...past, added], at)!;
  return Math.round(valuesAt(after, at).cp) > Math.round(valuesAt(before, at).cp);
}

/** Any other ride: only its best efforts count (FR-35.7) */
export function judgeRide(u: Upload): Verdict {
  const efforts = rideEfforts(u.power.map((p) => p ?? undefined));
  return { ok: true, seconds: u.seconds, efforts };
}

export type Verdict =
  | { ok: false; error: string }
  | {
      ok: true;
      seconds: number;
      efforts: Effort[];
      /** Of a ride over a course */
      trace?: number[];
      /** Absent for a calibration race, and while the rider's ability is not measured */
      scored?: {
        par: number;
        /** Par at every step of the course, and at its end, s */
        parTimes: number[];
        score: number;
        share: number;
        equivalent: number;
        cp: number;
        wprimeKj: number;
        parVersion: number;
        unofficial?: 'provisional' | 'far';
      };
    };

/** A test effort has no course to ride: its power is taken as recorded */
export function judgeTest(u: Upload): Verdict {
  const missing = u.power.filter((p) => p === null).length;
  if (missing > u.seconds * 0.05) {
    return { ok: false, error: 'Too many power readings are missing from this effort.' };
  }
  return { ok: true, seconds: u.seconds, efforts: effortsOf(u, u.seconds) };
}

const roundedTimes = (times: readonly number[]) => times.map((t) => Math.round(t * 100) / 100);

/** A race on the server, as far as its trace and par times are worked out from it */
export interface StoredRace {
  riderMass: number;
  bike?: string | null;
  /** The ability the server scored it with, and the par formula */
  cp: number;
  wprimeKj: number;
  power: (number | null)[];
}

/**
 * The trace and par times of an earlier upload, from its recording (FR-37.1). The caller picks
 * rows of this route, speed model, and par formula. Undefined when the power does not get to the
 * end.
 */
export function tracesOf(
  route: Route,
  race: StoredRace,
): { trace: number[]; parTimes: number[] } | undefined {
  const bike = isBikeId(race.bike) ? race.bike : LEGACY_BIKE;
  const ridden = replay(route, race.power, bodyOf(race.riderMass, bike));
  if (!ridden) return undefined;
  const ability = { cp: race.cp, wprime: race.wprimeKj };
  const par = parOf(route, ability, bodyOf(race.riderMass));
  return { trace: ridden.trace, parTimes: roundedTimes(par.times) };
}

export function judge(u: Upload, route: Route, past: readonly Past[]): Verdict {
  if (courseOf(route) !== u.course) {
    return { ok: false, error: 'The course has changed since this race. Update the app.' };
  }
  const body = bodyOf(u.riderMass!, u.bike);
  const timed = calibrationKindOf(u.route);
  const limit = timed && CALIBRATION_COURSES[timed].seconds;
  const ridden = replay(route, u.power, body, limit);
  const seconds = ridden?.seconds;
  if (seconds === undefined || Math.abs(seconds - u.seconds) > u.seconds * TIME_TOLERANCE) {
    return {
      ok: false,
      error:
        'The recorded power does not give the time of the race, for example after a pause or a lost connection.',
    };
  }
  const zones = neutralZones(route).length > 0;
  // a second or so of a race by time may not be recorded: its effort is as long as what is
  const length = limit === undefined ? seconds : Math.min(seconds, u.power.length);
  const efforts = effortsOf(u, length, zones ? ridden!.counted : undefined);
  const verdict: Verdict = { ok: true, seconds, efforts, trace: ridden!.trace };
  const a = abilityFrom(past, u.date);
  if (u.kind !== 'race' || !a?.measured) return verdict;
  const state = stateOf(a, u.date);
  const values = valuesAt(a, u.date);
  // par is always that of the normal bike; the equivalent power is of the bike ridden (FR-34.5)
  const ridePar = parOf(route, values, bodyOf(u.riderMass!));
  const par = ridePar.seconds;
  const equivalent = equivalentPower(route, seconds, body);
  const share = shareOf(equivalent, values, seconds);
  const unofficial = unofficialOf(state === 'provisional' ? 'provisional' : 'measured', share);
  if (unofficial === 'far' && !zones) {
    // stronger than thought: the power the model gives for this time raises too
    const race = verdict.efforts[verdict.efforts.length - 1]!;
    race.watts = Math.max(race.watts, Math.round(equivalent));
  }
  return {
    ...verdict,
    scored: {
      par,
      parTimes: roundedTimes(ridePar.times),
      score: scoreOf(seconds, par),
      share,
      equivalent: Math.round(equivalent),
      cp: values.cp,
      wprimeKj: values.wprime,
      parVersion: PAR_VERSION,
      ...(unofficial === 'far' || unofficial === 'provisional' ? { unofficial } : {}),
    },
  };
}
