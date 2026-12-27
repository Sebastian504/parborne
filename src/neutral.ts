/**
 * Neutralized descents (FR-33): the stretches of a route that do not count and pass in a short,
 * fixed time. They belong to the road, not to the rider. Pure and free of browser APIs, so that the
 * server can run it.
 */
import { bodyOf } from './bikes.ts';
import { roadForce, type Body } from './physics.ts';
import { headwindAt, type Route } from './route.ts';

/**
 * The rider that finds the zones: 75 kg on the normal bike. These are constants of the feature, so
 * that a rider's setup or bike does not move the zones.
 */
export const REFERENCE_BODY: Body = bodyOf(75, 'normal');
/** Where the reference rider would hold more than this, coasting, the road is neutralized, m/s */
export const NEUTRAL_SPEED_MPS = 40 / 3.6;
/** Stretches no further apart than this are one, m */
export const JOIN_GAP_M = 100;
/** Only a stretch at least this long counts, m */
export const MIN_ZONE_M = 500;
export const MAX_ZONE_S = 90;
/** How far before a zone the rider is warned, m */
export const WARN_M = 200;
/**
 * A rider found further into a zone than this did not ride in: a skip put them there, and only the
 * rest is passed over, m
 */
const MAX_OVERSHOOT_M = 75;

export interface Zone {
  /** Route metres */
  from: number;
  to: number;
  /** The fixed time it passes in, whole seconds */
  seconds: number;
}

export const zoneSeconds = (metres: number): number =>
  Math.min(MAX_ZONE_S, Math.round(20 + (10 * metres) / 1000));

interface Stretch {
  from: number;
  to: number;
}

/** Stretches in order of their start, those no more than `JOIN_GAP_M` apart made into one */
function join(list: readonly Stretch[]): Stretch[] {
  const out: Stretch[] = [];
  for (const s of list) {
    const last = out.at(-1);
    if (last && s.from - last.to <= JOIN_GAP_M) last.to = Math.max(last.to, s.to);
    else out.push({ ...s });
  }
  return out;
}

/** Where the steps of the road that are marked lie */
const stretches = (marked: readonly boolean[], step: number): Stretch[] =>
  join(marked.flatMap((m, i) => (m ? [{ from: i * step, to: (i + 1) * step }] : [])));

const cache = new WeakMap<Route, Zone[]>();

/** The neutral zones of a route, in order (FR-33.1). The difficulty does not move them. */
export function neutralZones(r: Route): Zone[] {
  let out = cache.get(r);
  if (out) return out;
  const fast: boolean[] = [];
  const down: boolean[] = [];
  r.gradient.forEach((g, i) => {
    const wind = headwindAt(r, (i + 0.5) * r.step);
    // the force rises with the speed: still pushed at 40 km/h means a higher speed in the end
    fast.push(roadForce(REFERENCE_BODY, g / 100, NEUTRAL_SPEED_MPS, wind) < 0);
    down.push(g < 0);
  });
  // a zone takes the whole descent it is part of, however shallow its other stretches are
  const descents = stretches(down, r.step);
  const whole = stretches(fast, r.step)
    .filter((z) => z.to - z.from >= MIN_ZONE_M)
    .map((z) => {
      const over = descents.filter((d) => d.from < z.to && d.to > z.from);
      return {
        from: Math.min(z.from, ...over.map((d) => d.from)),
        to: Math.max(z.to, ...over.map((d) => d.to)),
      };
    });
  // two zones on the same descent are one
  out = join(whole).map((z) => ({ ...z, seconds: zoneSeconds(z.to - z.from) }));
  cache.set(r, out);
  return out;
}

/** The zone a rider at `x` is in */
export const zoneAt = (zones: readonly Zone[], x: number): Zone | undefined =>
  zones.find((z) => x >= z.from && x < z.to);

/**
 * Where the road jumps from for a rider found at `x` in a zone: its start, so that what they rode
 * beyond it is kept on the far side. The app and the server's check both ride it like this.
 */
export const jumpFrom = (z: Zone, x: number): number => (x - z.from > MAX_OVERSHOOT_M ? x : z.from);

/** Where the race ends: at the end of the route, or at the start of a zone that reaches it */
export function finishOf(r: Route): number {
  const last = neutralZones(r).at(-1);
  return last && last.to >= r.length ? last.from : r.length;
}
