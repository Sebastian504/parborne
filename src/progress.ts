/**
 * Threshold progress (FR-35): the log of the threshold power, the peak, what of a ride is worth
 * celebrating, the next target, and the notice before a decline. Pure: no I/O and no clock of its
 * own.
 */
import {
  CONFIRM_SHARE,
  DECLINE_AFTER_DAYS,
  DECLINE_STEP_DAYS,
  powerAt,
  RAISE_DURATIONS,
  stateOf,
  valuesAt,
  type Ability,
  type AbilityState,
} from './ability';

const DAY = 86_400_000;

// ---- the log (FR-35.1) ----

export type Cause = 'measured' | 'raised' | 'declined' | 'entered';

export interface LogEntry {
  /** ISO time */
  at: string;
  /** Threshold power from then on, whole W */
  watts: number;
  /** W′, kJ to one decimal */
  wprime: number;
  cause: Cause;
  /** The name of the ride, where there is one */
  ride?: string;
}

export const LOG_MAX_BYTES = 100_000;

export const isLogEntry = (v: unknown): v is LogEntry => {
  const x = v as LogEntry | null;
  return (
    !!x &&
    typeof x.at === 'string' &&
    Number.isFinite(Date.parse(x.at)) &&
    Number.isFinite(x.watts) &&
    Number.isFinite(x.wprime) &&
    ['measured', 'raised', 'declined', 'entered'].includes(x.cause) &&
    (x.ride === undefined || typeof x.ride === 'string')
  );
};

/** Under the size limit: the oldest declines go first, then the oldest of any kind */
export function trimLog(log: readonly LogEntry[], maxBytes = LOG_MAX_BYTES): LogEntry[] {
  const size = (e: LogEntry) => new TextEncoder().encode(JSON.stringify(e)).length + 1;
  const out = [...log];
  let bytes = out.reduce((a, e) => a + size(e), 1);
  while (bytes > maxBytes && out.length > 1) {
    const decline = out.findIndex((e) => e.cause === 'declined');
    const [gone] = out.splice(decline < 0 ? 0 : decline, 1);
    bytes -= size(gone!);
  }
  return out;
}

// ---- occasions (FR-35.2) ----

/** Where the rider stands, as far as a celebration needs it */
export interface Standing {
  state: AbilityState;
  /** Threshold power in whole W */
  watts?: number;
  /** W′, kJ to one decimal */
  wprime?: number;
  /** The highest measured threshold power */
  peak?: number;
  /** The measured threshold power as it was last, also after **Measure again** */
  last?: number;
}

interface Change {
  was: number;
  now: number;
}

export type Occasion =
  /** `more`: how much higher than the measurement before; never how much lower */
  | { kind: 'measured'; watts: number; more?: number }
  /** A rise: above the peak, or back up to it at most. `toPeak` is 0 at or above the peak. */
  | ({ kind: 'best' | 'comeback'; toPeak: number; sprint?: Change } & Change)
  | ({ kind: 'sprint' } & Change);

/** What happened between two standings. Only a measured ability is celebrated. */
export function occasionOf(before: Standing, after: Standing): Occasion | undefined {
  const { watts, wprime } = after;
  if (after.state !== 'measured' && after.state !== 'provisional') return undefined;
  if (watts === undefined || wprime === undefined) return undefined;
  const measuredBefore =
    before.state === 'measured' ||
    // a provisional ability that a ride raised stays provisional: that is a rise
    (before.state === 'provisional' && after.state === 'provisional');
  if (!measuredBefore) {
    if (after.state !== 'measured') return undefined;
    const more = before.last !== undefined && watts > before.last ? watts - before.last : undefined;
    return { kind: 'measured', watts, ...(more ? { more } : {}) };
  }
  const sprint =
    before.wprime !== undefined && wprime > before.wprime
      ? { was: before.wprime, now: wprime }
      : undefined;
  const was = before.watts!;
  if (watts > was) {
    const peak = before.peak ?? was;
    return {
      kind: watts > peak ? 'best' : 'comeback',
      was,
      now: watts,
      toPeak: Math.max(0, peak - watts),
      ...(sprint ? { sprint } : {}),
    };
  }
  return sprint && { kind: 'sprint', ...sprint };
}

// ---- the next target (FR-35.4) ----

export const NEXT_STEP_W = 5;
/** Efforts of 3 min raise W′, not the threshold power */
export const TARGET_MINUTES = [7, 12, 20] as const;
export const HOME_TARGET_MINUTES = 12;

export interface EffortGoal {
  minutes: number;
  watts: number;
}

export interface NextTarget {
  /** The threshold power to reach, W */
  watts: number;
  /** The peak, while the rider is below it */
  best?: number;
  efforts: EffortGoal[];
}

/** The efforts that raise the threshold power by the next step, or back to the peak */
export function nextTarget(
  values: { cp: number; wprime: number },
  peak: number | undefined,
): NextTarget {
  const shown = Math.round(values.cp);
  const below = peak !== undefined && shown < peak;
  const watts = below ? Math.min(peak, shown + NEXT_STEP_W) : shown + NEXT_STEP_W;
  return {
    watts,
    ...(below ? { best: peak } : {}),
    efforts: TARGET_MINUTES.map((minutes) => ({
      minutes,
      watts: Math.ceil(powerAt({ cp: watts, wprime: values.wprime }, minutes * 60)),
    })),
  };
}

// ---- defend it (FR-35.5) ----

export const NOTICE_DAYS = 14;

export interface Defend {
  /** Unix ms of the day the values start to fall */
  by: number;
  /** The threshold power to keep, W */
  watts: number;
  /** Any one of these confirms */
  efforts: EffortGoal[];
}

/** In the last days before a measured ability first declines */
export function defendNotice(a: Ability | undefined, now: number): Defend | undefined {
  if (!a || stateOf(a, now) !== 'measured') return undefined;
  const falls = DECLINE_AFTER_DAYS + DECLINE_STEP_DAYS;
  const since = Math.floor((now - Date.parse(a.confirmedAt)) / DAY);
  if (since < falls - NOTICE_DAYS || since >= falls) return undefined;
  const v = valuesAt(a, now);
  return {
    by: Date.parse(a.confirmedAt) + falls * DAY,
    watts: Math.round(v.cp),
    efforts: RAISE_DURATIONS.map((s) => ({
      minutes: s / 60,
      watts: Math.ceil(CONFIRM_SHARE * powerAt(v, s)),
    })),
  };
}
