/**
 * The FIT file of a ride with neutral zones (FR-33.6). An activity file cannot hold a stretch that
 * passed in a few seconds: it would show as a gap in the track or an impossible speed. So the file
 * is built as if the rider had coasted each zone. Pure.
 */
import { REFERENCE_BODY } from './neutral';
import { ride as move } from './physics';
import { coordsAt, elevationAt, gradientAt, headwindAt, routeFromFile, type Route } from './route';
import type { NeutralPass, Ride, Sample } from './types';

/** Coasting never gets slower than this, so that a slow start or a flat stretch ends, m/s */
const MIN_COAST_MPS = 2;

/** The position after every second of coasting from `from` to `to`, and the speed there */
function coast(r: Route, from: number, to: number, speed: number) {
  const out: { x: number; speed: number }[] = [];
  let x = from;
  let v = speed;
  while (x < to - 1e-6) {
    const m = move(REFERENCE_BODY, v, 0, gradientAt(r, x) / 100, headwindAt(r, x), 1);
    v = Math.max(MIN_COAST_MPS, m.speed);
    x = Math.min(to, x + Math.max(MIN_COAST_MPS, m.distance));
    out.push({ x, speed: v });
  }
  return out;
}

/**
 * The ride as the file tells it: in place of each zone's samples, samples down the road without
 * power or heart rate. That takes longer than the zone did, so everything before a zone moves
 * earlier by the difference, and the ride still ends when it ended. A ride without zones is
 * returned as it is.
 */
export function fillZones(ride: Ride): Ride {
  const rr = ride.route;
  if (!rr?.passes?.length) return ride;
  const parsed = routeFromFile(rr.file);
  if (!parsed.ok) return ride;
  const route = parsed.value.route;

  let samples: Sample[] = [];
  /** Of each pass: the recorded time of the last sample before it, and how much longer it got */
  const shifts: { entry: number; end: number; ms: number }[] = [];
  const gaps = (rr.gaps ?? []).map((g) => ({ ...g }));
  /** The road of the zones before, which the recorded distance does not have */
  let added = 0;
  let next = 0;
  const copyTo = (end: number) => {
    for (; next < end; next++) {
      const s = ride.samples[next]!;
      samples.push({ ...s, distance: s.distance + added });
    }
  };

  for (const pass of rr.passes as NeutralPass[]) {
    copyTo(pass.at);
    let last = pass.at;
    while (ride.samples[last]?.neutral) last++;
    const entry = ride.samples[pass.at - 1];
    if (!entry) continue;
    const end = ride.samples[last - 1]!.t;
    // where the rider was at the entry: a little past the start of the zone
    const start = pass.from + pass.over;
    const road = coast(route, start, start + (pass.to - pass.from), pass.speed);
    // a skip before this zone moves along with the samples put in
    const longer = road.length - (last - pass.at);
    for (const g of gaps) if (g.at >= last) g.at += longer;
    const spent = Math.round((end - entry.t) / 1000);
    const ms = (road.length - spent) * 1000;
    samples = samples.map((s) => ({ ...s, t: s.t - ms }));
    shifts.push({ entry: entry.t, end, ms });
    const before = samples.at(-1)!;
    road.forEach(({ x, speed }, i) => {
      samples.push({
        t: end - (road.length - 1 - i) * 1000,
        power: 0,
        cadence: 0,
        speed,
        distance: before.distance + (x - start),
        gear: entry.gear,
        gradient: gradientAt(route, x) / 100,
        altitude: elevationAt(route, x),
        ...coordsAt(route, x),
      });
    });
    added += pass.to - pass.from;
    next = last;
  }
  copyTo(ride.samples.length);

  // a pause inside a zone is coasted through
  const events = ride.events
    .filter((e) => !shifts.some((s) => e.t > s.entry + 500 && e.t < s.end - 500))
    .map((e) => ({
      ...e,
      t: e.t - shifts.reduce((a, s) => a + (e.t <= s.entry + 500 ? s.ms : 0), 0),
    }));
  const filled = { ...rr, gaps };
  delete filled.passes;
  delete filled.passing;
  return {
    ...ride,
    startedAt: events[0]?.t ?? ride.startedAt,
    samples,
    events,
    route: filled,
  };
}
