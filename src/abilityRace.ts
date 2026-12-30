/**
 * The calibration races (FR-28.5 to FR-28.8, FR-28.13, FR-38): the warm-up, whether an effort
 * counts, and the pacing coaching. Pure.
 */
import { SPEED_MODEL_VERSION } from './physics';
import type { CalibrationRecord, Recording } from './score';
import { CALIBRATION_COURSES } from './courses';
import type { RaceKind } from './powerProfile';
import { finishedAt, ruledOut } from './race';
import { STALE_MS } from './state';
import type { Ride } from './types';
import type { Step } from './workout';

export type { RaceKind };

export const WARMUP_S = 180;
export const GET_READY_S = 30;
/** The phases of the warm-up, with their suggested power as a share of the threshold power */
const WARMUP_PHASES = [
  { name: 'Easy', seconds: 40, share: 0.45 },
  { name: 'Steady', seconds: 40, share: 0.6 },
  { name: 'Brisk', seconds: 40, share: 0.75 },
  { name: 'Short push', seconds: 30, share: 1 },
  { name: 'Get ready', seconds: GET_READY_S, share: 0.45 },
] as const;

/**
 * The warm-up drawn as the steps of a workout. Its powers are suggestions: the road is flat and
 * nothing is controlled. Without a threshold power only the shape is meant, in percent.
 */
export function warmupSteps(threshold: number | undefined): Step[] {
  let start = 0;
  return WARMUP_PHASES.map((p, index) => {
    const step: Step = {
      index,
      start,
      seconds: p.seconds,
      kind: 'steady',
      control: 'sim',
      name: p.name,
      // to the nearest 5 W: it is a rough aim
      watts: threshold ? Math.round((threshold * p.share) / 5) * 5 : p.share * 100,
    };
    start += p.seconds;
    return step;
  });
}

/** The phase `elapsed` seconds into the warm-up; the last one stays at its end */
export function warmupPhase(steps: readonly Step[], elapsed: number): Step {
  return steps.find((s) => elapsed < s.start + s.seconds) ?? steps[steps.length - 1]!;
}

/** What the bar says during a phase */
export const warmupPrompt = (phase: Step): string =>
  phase.name === 'Short push' || phase.name === 'Get ready' ? phase.name : 'Build up gently';

/** The model is unreliable under this: a shorter race against par is no effort of its own (FR-29.4) */
export const MIN_SHORT_S = 120;
export const LONG_WAIT_MS = 20 * 60_000;
/** A gap in the power readings longer than this ends the effort */
export const MAX_GAP_S = 5;

export const RACE_NAME: Record<RaceKind | 'scored', string> = {
  short: 'Short race',
  long: 'Long race',
  scored: 'Race',
};

/** Target of the long race: a share of the short one's average */
export const LONG_TARGET_SHARE = 0.78;
export const EASE_OFF_SHARE = 1.08;

/** The pacing phases of a calibration race, each up to a share of its time */
export const PHASES: Record<RaceKind, readonly { until: number; prompt: string }[]> = {
  short: [
    { until: 0.25, prompt: 'Build up. Don’t sprint.' },
    { until: 0.7, prompt: 'Hold it there.' },
    { until: 1, prompt: 'Now everything you have.' },
  ],
  long: [
    { until: 0.15, prompt: 'Hold back. It should feel too easy.' },
    { until: 0.5, prompt: 'Settle in. Breathe.' },
    { until: 0.75, prompt: 'Feeling good? Add a little.' },
    { until: 0.92, prompt: 'Dig in.' },
    { until: 1, prompt: 'Empty the tank.' },
  ],
};

/** The phase at this share of the race time, from 0; the last one stays at the end */
export function phaseAt(kind: RaceKind, share: number): number {
  const i = PHASES[kind].findIndex((p) => share < p.until);
  return i < 0 ? PHASES[kind].length - 1 : i;
}

export const coachPrompt = (kind: RaceKind, share: number): string =>
  PHASES[kind][phaseAt(kind, share)]!.prompt;

/**
 * The prompt and the target shown at this share of the race time. The target paces the first half
 * only, so that it does not cap the result.
 */
export function coaching(
  kind: RaceKind,
  share: number,
  targetW: number | undefined,
  power10s: number | undefined,
): { prompt: string; target?: number } {
  const target = share < 0.5 ? targetW : undefined;
  if (target === undefined) return { prompt: coachPrompt(kind, share) };
  const hard = power10s !== undefined && power10s > target * EASE_OFF_SHARE;
  return {
    prompt: hard ? `Ease off: ${target} W is enough for now.` : coachPrompt(kind, share),
    target,
  };
}

/** Race time and average power from Start to the finish, zeros included; none without a finish */
export function raceEffort(ride: Ride): { seconds: number; watts: number } | undefined {
  const race = ride.route?.race;
  if (race?.seconds === undefined) return undefined;
  // the average of the counted seconds only (FR-33.4)
  const samples = samplesOfRace(ride, finishedAt(race)).filter((s) => !s.neutral);
  if (!samples.length) return undefined;
  const sum = samples.reduce((a, s) => a + (s.power ?? 0), 0);
  return { seconds: race.seconds, watts: Math.round(sum / samples.length) };
}

const samplesOfRace = (ride: Ride, end: number) => ride.samples.filter((s) => s.t <= end + 500);

/** Power and heart rate of every second from Start to the finish; none without a finish */
export function recordingOf(ride: Ride): Recording | undefined {
  const race = ride.route?.race;
  if (race?.seconds === undefined) return undefined;
  // the zones too: the server replays the power and passes over them itself
  const samples = samplesOfRace(ride, finishedAt(race));
  if (!samples.length) return undefined;
  return {
    power: samples.map((s) => s.power ?? null),
    heartRate: samples.map((s) => s.heartRate ?? null),
  };
}

/** What to keep of a calibration race; none unless it counted */
export function calibrationRecordOf(ride: Ride): CalibrationRecord | undefined {
  const { race } = ride.route ?? {};
  const cal = ride.calibration;
  const recording = recordingOf(ride);
  if (!cal?.result || cal.result.why || !race?.setup || !recording) return undefined;
  return {
    id: ride.id,
    course: race.course,
    route: cal.course,
    date: ride.startedAt,
    seconds: race.seconds!,
    model: SPEED_MODEL_VERSION,
    ...race.setup,
    recording,
  };
}

/**
 * Why a calibration race can no longer count, known while it is ridden (FR-38.3); undefined while
 * it still can.
 */
export function voided(ride: Ride): string | undefined {
  const rr = ride.route;
  if (!rr) return 'This was not a calibration race.';
  return ruledOut(rr) ?? interrupted(ride);
}

/** Why a calibration race does not count; undefined when it does (FR-28.7, FR-38.2) */
export function whyNotCalibrated(ride: Ride): string | undefined {
  if (!ride.calibration || !ride.route) return 'This was not a calibration race.';
  const why = voided(ride);
  if (why) return why;
  const { seconds } = ride.route.race!;
  if (seconds === undefined) return 'It was stopped before the time was up.';
  if (seconds < CALIBRATION_COURSES[ride.calibration.kind].seconds) {
    return 'The end of the course was reached before the time was up.';
  }
  return undefined;
}

/** Why a finished race was not ridden in one piece (FR-28.7, FR-29.4); undefined when it was */
export function brokenEffort(ride: Ride): string | undefined {
  if (ride.route?.race?.seconds === undefined) return 'The end of the course was not reached.';
  return interrupted(ride);
}

/** A pause, a reload, or a gap in the power readings, up to the finish or so far */
function interrupted(ride: Ride): string | undefined {
  const race = ride.route?.race;
  if (!race) return undefined;
  const end = race.seconds === undefined ? Infinity : finishedAt(race);
  if (ride.events.some((e) => e.type === 'stop' && e.t < end - 500)) {
    return 'The ride was paused or reloaded. The effort has to be in one piece.';
  }
  // a reading stays in force for a while, so a gap shows that much later
  const allowed = MAX_GAP_S - STALE_MS / 1000;
  const gap = `The power readings stopped for more than ${MAX_GAP_S} s.`;
  const tooLate = (t: number, last: number) => t - last > (MAX_GAP_S + 1) * 1000;
  let missing = 0;
  let last = race.startedAt;
  for (const s of samplesOfRace(ride, end)) {
    missing = s.power === undefined ? missing + 1 : 0;
    if (missing > allowed || tooLate(s.t, last)) return gap;
    last = s.t;
  }
  // a race by time ends by the clock, also when no reading came for its last part
  if (race.limit !== undefined && race.seconds !== undefined && tooLate(end, last)) return gap;
  return undefined;
}
