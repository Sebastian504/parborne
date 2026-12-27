/**
 * The bikes (FR-34.1): one list for the app and the server, which takes mass, CdA, and crr from
 * here and never from an upload. Pure and free of browser APIs.
 */
import type { Body } from './physics.ts';

export const BIKES = {
  normal: {
    name: 'Normal',
    massKg: 8,
    cda: 0.32,
    crr: 0.004,
    text: 'A good all-round road bike. Nothing special, and nothing wrong.',
  },
  tt: {
    name: 'TT',
    massKg: 10,
    cda: 0.28,
    crr: 0.004,
    text: 'Slips through the air well, but is heavy.',
  },
  climb: {
    name: 'Hill-climb',
    massKg: 6,
    cda: 0.42,
    crr: 0.004,
    text: 'Very light, and catches the wind.',
  },
  omafiets: {
    name: 'Omafiets',
    massKg: 19,
    cda: 0.55,
    crr: 0.008,
    text: 'Grandma’s bike: heavy, upright, soft tyres, and one gear. A joke, mostly.',
  },
  /** The bike settings as they were by default. Not for choosing: it stands for earlier rides. */
  'old-standard': {
    name: 'Old standard',
    massKg: 10,
    cda: 0.32,
    crr: 0.004,
    text: 'The bike of rides from before bike types.',
  },
} as const;

export type BikeId = keyof typeof BIKES;
/** The bikes the rider chooses from */
export const BIKE_CHOICES = ['normal', 'tt', 'climb', 'omafiets'] as const;
export const LEGACY_BIKE = 'old-standard';

export const isBikeId = (v: unknown): v is BikeId =>
  typeof v === 'string' && Object.hasOwn(BIKES, v);

/** A time from before bike types names none: it was ridden on the old standard */
export const bikeName = (id: unknown): string => BIKES[isBikeId(id) ? id : LEGACY_BIKE].name;

/** The numbers of the speed model for this rider on this bike */
export function bodyOf(riderMass: number, bike: BikeId = 'normal'): Body {
  const b = BIKES[bike];
  return { massKg: riderMass + b.massKg, cda: b.cda, crr: b.crr };
}

/** What is kept with a time or a score of the setup it was ridden with */
export function setupOf(riderMass: number, bike: BikeId = 'normal') {
  const { massKg: bikeMass, cda, crr } = BIKES[bike];
  return { riderMass, bike, bikeMass, cda, crr };
}
