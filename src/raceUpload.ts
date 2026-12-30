/** The races and test efforts in this browser as they can be uploaded (FR-30.5) */
import { calibrationKindOf } from './courses';
import { LEGACY_BIKE } from './bikes';
import { PAR_VERSION } from './par';
import { bandOf, type CpEffort } from './powerProfile';
import type { BoardEntry, CalibrationRecord, Recording } from './score';
import { rideName } from './rideName';
import {
  MAX_SECONDS,
  MIN_RIDE_S,
  RIDE_ROUTE,
  TEST_ROUTE,
  type Upload,
  type UploadKind,
} from './serverCheck';
import type { Ride } from './types';

export interface LocalRace {
  id: string;
  name: string;
  upload: Upload;
}

type Ridden = Pick<
  BoardEntry,
  'id' | 'course' | 'date' | 'seconds' | 'model' | 'riderMass' | 'bike'
>;

function uploadOf(kind: UploadKind, route: string, e: Ridden, recording: Recording): Upload {
  const { id, course, date, seconds, model, riderMass, bike } = e;
  return {
    kind,
    rideId: id,
    route,
    course,
    date,
    seconds,
    model,
    riderMass,
    // the server has the figures of each bike itself (FR-34.8)
    bike: bike ?? LEGACY_BIKE,
    parVersion: PAR_VERSION,
    power: recording.power,
    heartRate: recording.heartRate,
  };
}

/** "Zurich short" of "builtin:zurich-short" */
export const nameOf = (route: string) => {
  const s = route.replace(/^builtin:/, '').replaceAll('-', ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/**
 * The test efforts that can stand in for a calibration race, cut out of their rides. One whose
 * ride has left the history cannot be uploaded.
 */
export function testsOf(efforts: readonly CpEffort[], history: readonly Ride[]): LocalRace[] {
  return efforts.flatMap((e) => {
    const kind = e.source === 'ride' ? bandOf(e.seconds) : undefined;
    const end = Date.parse(e.at);
    if (!kind) return [];
    const ride = history.find(
      (r) =>
        r.ftpResults?.some((f) => f.kind === 'cp' && f.seconds === e.seconds) &&
        r.startedAt < end &&
        (r.samples[r.samples.length - 1]?.t ?? 0) >= end - 2000,
    );
    const samples = ride?.samples.filter((s) => s.t > end - e.seconds * 1000 && s.t <= end);
    if (!ride || !samples || samples.length < e.seconds - 2) return [];
    const upload: Upload = {
      kind,
      // one ride can hold both efforts
      rideId: `${ride.id}:${kind}`,
      route: TEST_ROUTE,
      date: end,
      seconds: e.seconds,
      power: samples.map((s) => s.power ?? null),
      heartRate: samples.map((s) => s.heartRate ?? null),
    };
    return [{ id: upload.rideId, name: `Test effort, ${Math.round(e.seconds / 60)} min`, upload }];
  });
}

/**
 * Test efforts and calibration and course races, oldest first: the server works out the ability from the uploads
 * before a race. A race from before recordings were kept cannot be uploaded.
 */
export function localRaces(
  board: readonly BoardEntry[],
  calibrations: readonly CalibrationRecord[],
  tests: readonly LocalRace[] = [],
): LocalRace[] {
  const races = board.flatMap((e) =>
    // a race from before bike types no longer ranks, and the server would not take it
    e.recording && e.bike && e.bike !== LEGACY_BIKE
      ? [{ id: e.id, name: e.name, upload: uploadOf('race', e.route, e, e.recording) }]
      : [],
  );
  const measured = calibrations.map((c) => {
    // before the races by time (FR-38), Montreal was the long race, and Tokyo and Zurich the short one
    const kind = calibrationKindOf(c.route) ?? (c.route === 'builtin:montreal' ? 'long' : 'short');
    return {
      id: c.id,
      name: `${nameOf(c.route)}, ${kind} calibration`,
      upload: uploadOf(kind, c.route, c, c.recording),
    };
  });
  return [...tests, ...measured, ...races].sort((a, b) => a.upload.date - b.upload.date);
}

/**
 * The uploads, with every other ride of the history added (FR-35.7): a ride that already goes up
 * as a race or as test efforts is not sent again. Oldest first. No heart rate is taken.
 */
export function withRides(races: readonly LocalRace[], history: readonly Ride[]): LocalRace[] {
  const taken = new Set(races.map((r) => r.id.split(':')[0]!));
  const rides = history.flatMap((ride) => {
    const power = ride.samples.slice(0, MAX_SECONDS).map((s) => s.power ?? null);
    if (taken.has(ride.id) || power.length < MIN_RIDE_S || power.every((p) => p === null))
      return [];
    const upload: Upload = {
      kind: 'ride',
      rideId: ride.id,
      route: RIDE_ROUTE,
      date: ride.startedAt,
      seconds: power.length,
      power,
    };
    return [{ id: ride.id, name: rideName(ride), upload }];
  });
  return [...races, ...rides].sort((a, b) => a.upload.date - b.upload.date);
}

/** Without the rider's consent the heart rate stays here */
export const withoutHeartRate = (u: Upload): Upload => ({ ...u, heartRate: undefined });
