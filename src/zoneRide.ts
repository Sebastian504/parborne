/**
 * Zone rides (FR-39): a route ridden to hold a power zone, with the gearing or the difficulty set up
 * so that the zone can be held on the climbs. Pure: no I/O and no clock.
 */
import { cadenceAt, climbingSpeed, WHEEL_M } from './beforeRide';
import {
  CHAINRINGS,
  BIKE_CASSETTES,
  GEAR_COUNT,
  type BikeCassette,
  type Chainrings,
} from './gearing';
import type { RealGear } from './omafiets';
import { steadySpeed, type Body } from './physics';
import { DIFFICULTY_MAX, DIFFICULTY_MIN, DIFFICULTY_STEP, type Route } from './route';
import type { Sample, ZoneTarget } from './types';
import { boundaries } from './zones';

/** The cadence aimed at on the steepest 500 m (FR-39.3) */
export const ZONE_RPM = 80;
/** Z1 to Z5 are offered */
export const OFFERED_ZONES = 5;
/** Z1 has no lower end: the ride is planned with this share of its upper boundary */
const Z1_SHARE = 0.9;
/** The highest gear still turns at the cadence on a calm road this steep downwards */
const EASY_DESCENT = -0.02;

/** A power zone in watts. `pct` are the upper boundaries, percent of the threshold power. */
export function zoneTarget(zone: number, threshold: number, pct: readonly number[]): ZoneTarget {
  const b = boundaries(threshold, pct);
  // a value on a boundary belongs to the lower zone (FR-22)
  return { zone, ...(zone > 1 ? { low: b[zone - 2]! + 1 } : {}), high: b[zone - 1]! };
}

/** The power the ride is planned with: the middle of the zone (FR-39.2) */
export function planningPower(zone: number, threshold: number, pct: readonly number[]): number {
  const b = boundaries(threshold, pct);
  const high = b[zone - 1]!;
  return Math.round(zone === 1 ? high * Z1_SHARE : (b[zone - 2]! + high) / 2);
}

/** The ratio that turns at the cadence at this speed */
const ratioAt = (speed: number): number => speed / ((ZONE_RPM / 60) * WHEEL_M);

const cent = (v: number) => Math.round(v * 100) / 100;

/**
 * The gear table of the ride (FR-39.3): the rider's own, when its lowest gear is easy enough, else
 * 24 gears from one that is, with steps as large as usual.
 *
 * @param difficulty percent
 */
export function zoneGearTable(
  route: Route,
  difficulty: number,
  power: number,
  body: Body,
  base: readonly number[],
): readonly number[] {
  const needed = ratioAt(climbingSpeed(route, difficulty, power, body));
  if (base[0]! <= needed) return base;
  // down, so that gear 1 is no harder than needed
  const low = Math.max(0.01, Math.floor(needed * 100) / 100);
  const top = base[GEAR_COUNT - 1]!;
  const least = Math.ceil(ratioAt(steadySpeed(body, power, EASY_DESCENT, 0)) * 100) / 100;
  const high = Math.min(top, Math.max((low * top) / base[0]!, least));
  return Array.from({ length: GEAR_COUNT }, (_, i) =>
    cent(low * (high / low) ** (i / (GEAR_COUNT - 1))),
  );
}

/** The gear, 1 to 24, nearest to the cadence at this power on a calm flat road */
export function startGear(table: readonly number[], power: number, body: Body): number {
  const ideal = ratioAt(steadySpeed(body, power, 0, 0));
  const off = table.map((r) => Math.abs(r - ideal));
  return 1 + off.indexOf(Math.min(...off));
}

/** Small chainring on the largest cog */
export function lowestRealGear(chainrings: Chainrings, cassette: BikeCassette): RealGear {
  return { chainring: CHAINRINGS[chainrings][1], cog: BIKE_CASSETTES[cassette][1] };
}

/**
 * The difficulty of a ride with physical gears (FR-39.4): the highest step at which `ratio` turns at
 * the cadence on the steepest 500 m. `enough` is false when not even the lowest step does.
 */
export function zoneDifficulty(
  route: Route,
  power: number,
  body: Body,
  ratio: number,
): { difficulty: number; enough: boolean } {
  for (let d = DIFFICULTY_MAX; d >= DIFFICULTY_MIN; d -= DIFFICULTY_STEP) {
    if (cadenceAt(climbingSpeed(route, d, power, body), ratio) >= ZONE_RPM) {
      return { difficulty: d, enough: true };
    }
  }
  return { difficulty: DIFFICULTY_MIN, enough: false };
}

export type ZoneState = 'below' | 'on' | 'above';

export function zoneState(watts: number, t: ZoneTarget): ZoneState {
  const v = Math.round(watts);
  if (t.low !== undefined && v < t.low) return 'below';
  return v > t.high ? 'above' : 'on';
}

export type ZoneShares = Record<ZoneState, number>;

/**
 * The share of the time below, in, and above the zone, in whole percent that add up to 100
 * (FR-39.7). Seconds without a reading do not count; nothing without a single one.
 */
export function zoneShares(samples: readonly Sample[], t: ZoneTarget): ZoneShares | undefined {
  const count: ZoneShares = { below: 0, on: 0, above: 0 };
  let n = 0;
  for (const s of samples) {
    if (s.power === undefined) continue;
    count[zoneState(s.power, t)]++;
    n++;
  }
  if (!n) return undefined;
  const keys = ['below', 'on', 'above'] as const;
  const exact = keys.map((k) => (count[k] / n) * 100);
  const out = exact.map(Math.floor);
  // what rounding down lost goes to the largest remainders
  const byRest = [0, 1, 2].sort((a, b) => exact[b]! - out[b]! - (exact[a]! - out[a]!));
  const lost = 100 - out.reduce((a, b) => a + b, 0);
  for (const i of byRest.slice(0, lost)) out[i]!++;
  return { below: out[0]!, on: out[1]!, above: out[2]! };
}

/** "139–188 W", or "up to 138 W" for Z1 */
export const zoneWatts = (t: ZoneTarget): string =>
  t.low === undefined ? `up to ${t.high} W` : `${t.low}–${t.high} W`;

/** "Z2 · 139–188 W" */
export const zoneLabel = (t: ZoneTarget): string => `Z${t.zone} · ${zoneWatts(t)}`;

/** "72 % in Z2 · 18 % below · 10 % above" */
export const sharesText = (s: ZoneShares, zone: number): string =>
  `${s.on} % in Z${zone} · ${s.below} % below · ${s.above} % above`;
