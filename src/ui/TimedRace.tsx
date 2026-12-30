/**
 * A calibration race while it is chosen and ridden (FR-38.4): the time left, the time gone in its
 * pacing phases, the distance, and the course: its profile and the road around the rider. No figure
 * says what is left to ride, as the rider is not meant to finish.
 */
import { phaseAt, PHASES, RACE_NAME, type RaceKind } from '../abilityRace';
import type { Controller } from '../controller';
import { CALIBRATION_COURSES } from '../courses';
import { clock, km } from './format';
import { RouteMap, RouteProfile } from './RouteViews';

/** "3 minutes" or "12 minutes" */
export const raceLength = (kind: RaceKind): string =>
  `${CALIBRATION_COURSES[kind].seconds / 60} minutes`;

export function TimedCard({ c, kind }: { c: Controller; kind: RaceKind }) {
  const { seconds } = CALIBRATION_COURSES[kind];
  // the last ride stays in the recorder after Stop, so check that one is on
  const status = c.recorder.status;
  const race =
    !c.race && (status === 'running' || status === 'paused')
      ? c.recorder.ride?.route?.race
      : undefined;
  const gone = race ? Math.min(seconds, race.seconds ?? c.raceSeconds) : 0;
  const left = Math.round(seconds - gone);
  const metres = race ? (race.seconds === undefined ? c.routePosition : race.trace.at(-1)!) : 0;
  const share = gone / seconds;
  /** Where the rider is on the road; absent before Start */
  const at = race && c.route ? Math.min(c.shownPosition(), c.route.length) : undefined;
  const phases = PHASES[kind];
  const phase = phaseAt(kind, share);
  return (
    <div class="wcard timed">
      <div class="wname">
        {RACE_NAME[kind]}
        <span class="hint"> · {raceLength(kind)}</span>
      </div>
      <div class="glabel">{left > 0 ? 'Time left' : 'Time is up: cool down'}</div>
      {/* not announced: a count down every second would drown everything else */}
      <div class="tleft">{clock(left)}</div>
      <div
        class="tbar"
        role="img"
        aria-label={left > 0 ? `Phase ${phase + 1} of ${phases.length}` : 'All phases done'}
      >
        {phases.map((p, i) => (
          <span key={p.until} style={{ flexGrow: p.until - (phases[i - 1]?.until ?? 0) }} />
        ))}
        <i class="tdone" style={{ width: `${share * 100}%` }} />
      </div>
      <div class="wnext">
        {left > 0 && `Phase ${phase + 1} of ${phases.length} · `}
        <strong>{km(metres)} km</strong> ridden
      </div>
      {c.route && (
        <>
          <div class="pwrap">
            <RouteProfile route={c.route} at={at} />
          </div>
          <div class="mapbox">
            <RouteMap route={c.route} at={at} tiles={c.settings.mapBackground} follow />
          </div>
        </>
      )}
    </div>
  );
}
