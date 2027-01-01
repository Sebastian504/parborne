import { BIKES, bodyOf, type BikeId } from './bikes.ts';
import { roadForce } from './physics.ts';
import type { Settings } from './types.ts';

/** Pure functions only. See PRD "Virtual gearing model". */

export const GEAR_COUNT = 24;
export const DEFAULT_GEAR = 12;
export const AIR_DENSITY = 1.2;
export const G = 9.80665;

export const DEFAULT_GEAR_TABLE: readonly number[] = [
  0.9, 0.97, 1.04, 1.12, 1.2, 1.3, 1.39, 1.5, 1.61, 1.73, 1.86, 2.0, 2.16, 2.32, 2.49, 2.68, 2.88,
  3.1, 3.34, 3.59, 3.86, 4.15, 4.46, 4.8,
];

/** Chainring pairs (big/small) and cassettes (smallest-largest cog) the rider can choose */
export const CHAINRINGS = { '53/39': [53, 39], '50/34': [50, 34], '46/30': [46, 30] } as const;
export const CASSETTES = { '11-28': [11, 28], '11-34': [11, 34], '10-32': [10, 32] } as const;
export type Chainrings = keyof typeof CHAINRINGS;
export type Cassette = keyof typeof CASSETTES;
/** The cassettes of a bike with physical gears (FR-39.5) */
export const BIKE_CASSETTES = {
  '11-28': [11, 28],
  '11-30': [11, 30],
  '11-32': [11, 32],
  '11-34': [11, 34],
  '10-32': [10, 32],
} as const;
export type BikeCassette = keyof typeof BIKE_CASSETTES;
/** `default`, or chainrings and cassette, e.g. `50/34 11-34` */
export type GearPreset = 'default' | `${Chainrings} ${Cassette}`;

export const GEAR_PRESETS: GearPreset[] = [
  'default',
  ...(Object.keys(CHAINRINGS) as Chainrings[]).flatMap((r) =>
    (Object.keys(CASSETTES) as Cassette[]).map((c): GearPreset => `${r} ${c}`),
  ),
];

export function isGearPreset(v: unknown): v is GearPreset {
  return GEAR_PRESETS.includes(v as GearPreset);
}

/** Lowest and highest ratio of a preset: small ring on the big cog up to big ring on the small cog */
export function presetRange(preset: GearPreset): { low: number; high: number } {
  if (preset === 'default') {
    return {
      low: DEFAULT_GEAR_TABLE[0] as number,
      high: DEFAULT_GEAR_TABLE[GEAR_COUNT - 1] as number,
    };
  }
  const [rings, cassette] = preset.split(' ') as [Chainrings, Cassette];
  const [big, small] = CHAINRINGS[rings];
  const [first, last] = CASSETTES[cassette];
  return { low: small / last, high: big / first };
}

const tables = new Map<GearPreset, readonly number[]>();

/** 24 ratios, geometric from the lowest to the highest gear of the preset, to 0.01 */
export function gearTable(preset: GearPreset = 'default'): readonly number[] {
  if (preset === 'default') return DEFAULT_GEAR_TABLE;
  let t = tables.get(preset);
  if (!t) {
    const { low, high } = presetRange(preset);
    t = Array.from(
      { length: GEAR_COUNT },
      (_, i) => Math.round(low * (high / low) ** (i / (GEAR_COUNT - 1)) * 100) / 100,
    );
    tables.set(preset, t);
  }
  return t;
}

/**
 * Descents are sent down to this even if the trainer's range ends higher: the range is for setting
 * an incline, and the RCR reports 0 % as its lowest.
 */
export const SIM_MIN_PCT = -10;

/** The resistance of B1 to B3, as a share of the lowest gear, or of the real gear (FR-32.5) */
export const BAIL_OUT_FACTORS = [0.87, 0.76, 0.66] as const;
export const BAIL_OUT_STEPS = BAIL_OUT_FACTORS.length;

/** The share for a bail-out step; 1 for step 0, which is none */
export function bailOutFactor(step: number): number {
  return BAIL_OUT_FACTORS[step - 1] ?? 1;
}

export interface SimParams {
  /** Wind speed, m/s */
  windSpeed: number;
  /** Gradient, percent */
  gradientPct: number;
  crr: number;
  /** Wind resistance coefficient, kg/m */
  cw: number;
}

export interface InclinationRange {
  minPct: number;
  maxPct: number;
}

export interface EncodedSim {
  windSpeed: number; // sint16, 0.001 m/s
  gradient: number; // sint16, 0.01 %
  crr: number; // uint8, 0.0001
  cw: number; // uint8, 0.01 kg/m
}

export function clampGear(gear: number): number {
  return Math.min(GEAR_COUNT, Math.max(1, Math.round(gear)));
}

export function realRatio(s: Pick<Settings, 'chainring' | 'cog'>): number {
  return s.chainring / s.cog;
}

export function gearFactor(virtualRatio: number, realRatioValue: number): number {
  return virtualRatio / realRatioValue;
}

export function cwOf(cda: number, rho = AIR_DENSITY): number {
  return 0.5 * rho * cda;
}

export function virtualSpeed(k: number, realSpeedMps: number): number {
  return k * realSpeedMps;
}

export interface SimResult {
  params: SimParams;
  /** True if the gradient had to be limited */
  limited: boolean;
  /** The gradient before limiting, percent */
  wantedPct: number;
}

/**
 * Gradient only (FR-24.6): trainers differ in which simulation fields they apply, so the app
 * works out the whole resistance and changes only the gradient. It is k times the force on the
 * road at the virtual speed, expressed for the trainer's assumed mass.
 * @param s base gradient as a fraction
 */
export function simulationParams(opts: {
  settings: Settings;
  table?: readonly number[];
  gear: number;
  /** Bail-out step, 1 to 3; 0 or absent is none */
  bailOut?: number;
  /** The bike of the ride; the normal one where there is no choice */
  bike?: BikeId;
  baseGradient: number;
  realSpeedMps?: number;
  /** Headwind, m/s, negative from behind; 0 off a route */
  headwindMps?: number;
  range: InclinationRange;
}): SimResult {
  const { settings, gear, baseGradient: s, range } = opts;
  const table = opts.table ?? gearTable(settings.gearPreset);
  const rv = table[clampGear(gear) - 1] as number;
  const geared = settings.gearing === 'physical' ? 1 : gearFactor(rv, realRatio(settings));
  const k = geared * bailOutFactor(opts.bailOut ?? 0);
  // always the same figure: a trainer may ignore it, so the bike's own goes into the gradient
  const crr = BIKES.normal.crr;
  const v = k * (opts.realSpeedMps ?? 0);
  const force = k * roadForce(bodyOf(settings.riderMass, opts.bike), s, v, opts.headwindMps ?? 0);
  const slope = force / (settings.trainerMass * G) - crr;

  const slopePct = Math.min(
    range.maxPct,
    Math.max(Math.min(range.minPct, SIM_MIN_PCT), slope * 100),
  );

  return {
    params: { windSpeed: 0, gradientPct: slopePct, crr, cw: 0 },
    limited: slopePct !== slope * 100,
    wantedPct: slope * 100,
  };
}

export function encodeSimulation(p: SimParams): EncodedSim {
  return {
    windSpeed: Math.round(p.windSpeed / 0.001),
    gradient: Math.round(p.gradientPct / 0.01),
    crr: Math.round(p.crr / 0.0001),
    cw: Math.round(p.cw / 0.01),
  };
}
