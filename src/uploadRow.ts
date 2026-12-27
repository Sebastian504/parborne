/**
 * The row of `races` that an accepted upload becomes: written by the upload function, and by the
 * test data for the development project.
 */
import { setupOf } from './bikes';
import { pack, packTrace } from './packed';
import { raisedBy, TEST_ROUTE, type Past, type Upload, type Verdict } from './serverCheck';

export async function uploadRow(
  rider: string,
  u: Upload,
  verdict: Extract<Verdict, { ok: true }>,
  past: readonly Past[],
) {
  // only these are ridden over a course, and keep their seconds
  const onCourse = u.route !== TEST_ROUTE && u.kind !== 'ride';
  const s = verdict.scored;
  const setup = onCourse ? setupOf(u.riderMass!, u.bike) : undefined;
  return {
    rider,
    ride_id: u.rideId,
    kind: u.kind,
    route: u.route,
    course: u.course ?? '',
    ridden_at: new Date(u.date).toISOString(),
    seconds: verdict.seconds,
    claimed_seconds: u.seconds,
    efforts: verdict.efforts,
    par: s?.par,
    score: s?.score,
    share: s?.share,
    equivalent: s?.equivalent,
    cp: s?.cp,
    wprime_kj: s?.wprimeKj,
    par_version: s?.parVersion,
    unofficial: s?.unofficial,
    model: u.model,
    rider_mass: setup?.riderMass,
    bike: setup?.bike,
    // the figures of the server's own list, never those sent (FR-34.8)
    bike_mass: setup?.bikeMass,
    cda: setup?.cda,
    crr: setup?.crr,
    // only a race's seconds are kept: of any other ride just the best efforts
    recording: onCourse ? await pack({ power: u.power, heartRate: u.heartRate }) : null,
    // what another rider's ghost needs, without the power (FR-37.1)
    trace: verdict.trace ? await packTrace(verdict.trace) : null,
    par_times: s ? await pack(s.parTimes) : null,
    raised: raisedBy(past, {
      kind: u.kind,
      date: u.date,
      seconds: verdict.seconds,
      efforts: verdict.efforts,
    }),
  };
}
