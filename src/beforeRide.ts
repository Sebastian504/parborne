/**
 * Before you ride (FR-32): what to have ready, and whether the gearing is too hard for the route.
 * Pure: no I/O and no clock.
 */
import { GEAR_PRESETS, gearTable, type GearPreset } from './gearing';
import { steadySpeed, type Body } from './physics';
import { headwindAt, type Route } from './route';
import type { Gearing } from './types';
import type { ResolvedWorkout } from './workout';

/** The ride about to be loaded */
export type Upcoming =
  | { kind: 'route' | 'scored' | 'calibration'; route: Route }
  | { kind: 'workout'; resolved: ResolvedWorkout };

export interface Outlook {
  name: string;
  /** Expected time without any warm-up; absent when it cannot be told */
  seconds?: number;
  /** Routes and races only, for the gearing warning */
  route?: Route;
  /** Percent */
  difficulty?: number;
  /** The rider's steady power for the ride, W */
  power?: number;
}

export const REMINDERS = [
  { id: 'fan', label: 'Fan', text: 'Switch it on', fromS: 5 * 60 },
  { id: 'water', label: 'Water', text: 'Fill a bottle', fromS: 10 * 60 },
  { id: 'towel', label: 'Towel', text: 'You will sweat', fromS: 10 * 60 },
  { id: 'food', label: 'Food', text: 'Take something to eat', fromS: 60 * 60 },
  { id: 'power', label: 'Power', text: 'Plug in your device', fromS: 15 * 60 },
] as const;
export type Reminder = (typeof REMINDERS)[number];

/**
 * @param seconds expected time; unknown shows all but food
 * @param charging what the browser reports; undefined when it cannot tell
 */
export function reminders(seconds: number | undefined, charging: boolean | undefined): Reminder[] {
  return REMINDERS.filter((r) => {
    if (r.id === 'power' && charging === true) return false;
    return seconds === undefined ? r.id !== 'food' : seconds >= r.fromS;
  });
}

export const STEEPEST_M = 500;
export const WARN_RPM = 60;
export const WHEEL_M = 2.1;
/** With physical gears the cassette is unknown: warn below this ratio (easier than 34×28) */
export const PHYSICAL_RATIO = 1.2;
export const EXAMPLE_CHAINRING = 34;
/** Easier gearing is offered only if its lowest gear is at least this much easier */
const WORTH_IT = 0.08;

/** The stretch of 500 m with the highest mean gradient: its gradient and mean headwind */
export function steepest(route: Route, difficulty: number): { slope: number; headwind: number } {
  const n = Math.min(route.gradient.length, Math.round(STEEPEST_M / route.step));
  let sum = 0;
  let best = -Infinity;
  let from = 0;
  route.gradient.forEach((g, i) => {
    sum += g;
    if (i >= n) sum -= route.gradient[i - n]!;
    if (i >= n - 1 && sum > best) {
      best = sum;
      from = i - n + 1;
    }
  });
  let wind = 0;
  for (let i = from; i < from + n; i++) wind += headwindAt(route, (i + 0.5) * route.step);
  return { slope: ((best / n) * difficulty) / 10_000, headwind: wind / n };
}

/** The speed on the steepest stretch, m/s */
export function climbingSpeed(route: Route, difficulty: number, power: number, body: Body): number {
  const { slope, headwind } = steepest(route, difficulty);
  return steadySpeed(body, power, slope, headwind);
}

export const cadenceAt = (speed: number, ratio: number): number => (speed / (ratio * WHEEL_M)) * 60;

export type GearingAdvice =
  | {
      gearing: 'virtual';
      /** rpm in the lowest gear */
      cadence: number;
      /** A preset for this ride that helps */
      easier?: GearPreset;
      /** No preset on offer reaches the cadence */
      bailOut: boolean;
    }
  | { gearing: 'physical'; chainring: number; cog: number };

const lowest = (p: GearPreset) => gearTable(p)[0]!;

/** What to warn of, or nothing (FR-32.3). `speed` is that of `climbingSpeed`. */
export function gearingAdvice(
  speed: number,
  gearing: Gearing,
  preset: GearPreset,
): GearingAdvice | undefined {
  /** The hardest ratio that still turns at the cadence */
  const needed = speed / ((WARN_RPM / 60) * WHEEL_M);
  if (gearing === 'physical') {
    if (needed >= PHYSICAL_RATIO) return undefined;
    return { gearing, chainring: EXAMPLE_CHAINRING, cog: Math.ceil(EXAMPLE_CHAINRING / needed) };
  }
  const low = lowest(preset);
  if (low <= needed) return undefined;
  const byEase = [...GEAR_PRESETS].sort((a, b) => lowest(b) - lowest(a));
  // the smallest change that is enough, or else the easiest
  const pick = byEase.find((p) => lowest(p) <= needed) ?? byEase.at(-1)!;
  const easier = lowest(pick) <= low * (1 - WORTH_IT) ? pick : undefined;
  return {
    gearing,
    cadence: cadenceAt(speed, low),
    ...(easier ? { easier } : {}),
    bailOut: !easier || lowest(easier) > needed,
  };
}
