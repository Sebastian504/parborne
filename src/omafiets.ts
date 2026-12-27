/**
 * The one gear of the omafiets (FR-34.6), chosen for the course: no fixed ratio serves both a
 * headwind of 8 Beaufort and a calm flat road. Pure.
 */
import { bodyOf } from './bikes.ts';
import { neutralZones } from './neutral.ts';
import { steadyRide, totalOf } from './par.ts';
import type { Route } from './route.ts';

export const OMA_RPM = 60;
export const WHEEL_M = 2.1;
export const OMA_MIN_RATIO = 0.6;
export const OMA_MAX_RATIO = 3.5;
/** Without a power there is no speed to aim at */
export const OMA_DEFAULT_RATIO = 2;

/**
 * The ratio that gives 60 rpm at the average speed of the omafiets on this course at this power.
 * Neutral zones do not count.
 *
 * @param difficulty percent
 */
export function omaRatio(
  route: Route,
  difficulty: number,
  power: number | undefined,
  riderMass: number,
): number {
  if (power === undefined) return OMA_DEFAULT_RATIO;
  const seconds = totalOf(steadyRide(route, power, bodyOf(riderMass, 'omafiets'), difficulty));
  const metres = neutralZones(route).reduce((a, z) => a - (z.to - z.from), route.length);
  if (!(seconds > 0)) return OMA_DEFAULT_RATIO;
  const ratio = metres / seconds / ((OMA_RPM / 60) * WHEEL_M);
  return Math.round(Math.min(OMA_MAX_RATIO, Math.max(OMA_MIN_RATIO, ratio)) * 100) / 100;
}

/** The largest cog that is named: cassettes with larger ones are rare */
export const MAX_COG = 36;

export interface RealGear {
  chainring: number;
  cog: number;
  /** The nearest cog is larger than `cog`, which is then `MAX_COG` */
  above?: true;
}

/** The gear of a real bike that comes nearest (FR-34.6) */
export function nearestGear(ratio: number): RealGear {
  const chainring = ratio < 2 ? 34 : 50;
  const cog = Math.round(chainring / ratio);
  return cog > MAX_COG ? { chainring, cog: MAX_COG, above: true } : { chainring, cog };
}

/** "34×28", or "above 34×36": it is the two together that make the gear */
export const gearName = (g: RealGear): string =>
  `${g.above ? 'above ' : ''}${g.chainring}×${g.cog}`;
