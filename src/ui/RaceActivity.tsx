/**
 * The Race activity (FR-28.6): the two calibration races, the warm-up before a race, the
 * coaching during one, and what it gave.
 */
import type { ComponentChildren } from 'preact';
import { useContext, useEffect, useMemo, useState } from 'preact/hooks';
import { powerAt, stateOf, valuesAt } from '../ability';
import {
  coaching,
  LONG_TARGET_SHARE,
  LONG_WAIT_MS,
  RACE_NAME,
  WARMUP_S,
  warmupPhase,
  warmupPrompt,
  warmupSteps,
  type RaceKind,
} from '../abilityRace';
import type { Upcoming } from '../beforeRide';
import { CALIBRATION_COURSES, RACE_COURSES } from '../courses';
import type { Controller } from '../controller';
import { loadRaceView, saveRaceView, type PickerView } from '../overviewMap';
import { courseOf, formatRaceTime } from '../race';
import {
  abilityLabel,
  currentCalibration,
  FROM_TEST,
  nextCalibration,
  type CalibrationEffort,
} from '../powerProfile';
import type { Route } from '../route';
import { bestOf, formatScore } from '../score';
import type { RouteLibrary } from '../routeLibrary';
import type { Ride } from '../types';
import { backdrop } from './backdrop';
import { BoardTable, RaceForm, UNREADABLE_BOARD, useBoards } from './Board';
import { clock, km } from './format';
import { raceLength } from './TimedRace';
import { AccountsContext, GlobalBoard } from './GlobalBoard';
import { RaceMap, type MapCourse } from './RaceMap';
import { MAP_SCREEN, useMedia } from './useMedia';
import { WorkoutGraph } from './WorkoutGraph';

/** The race courses by library id, in the order of the list */
type Courses = Map<string, Route>;

type Loaded = { courses?: Courses; calibration?: Courses; error?: string };

/** The built-in race and calibration courses, and whether any of them cannot be had */
function useCourses(library: RouteLibrary): Loaded {
  const [state, setState] = useState<Loaded>({});
  useEffect(() => {
    let live = true;
    void (async () => {
      const index = await library.builtIns();
      const loaded = await Promise.all(
        RACE_COURSES.map(async (id) => {
          const entry = index.find((b) => b.id === id);
          const route = entry && (await library.loadBuiltIn(entry));
          return route && route.ok ? ([id, route.value] as const) : undefined;
        }),
      );
      const courses: Courses = new Map(loaded.flatMap((c) => (c ? [c] : [])));
      const timed = await Promise.all(
        Object.values(CALIBRATION_COURSES).map(async (entry) => {
          const route = await library.loadBuiltIn(entry);
          return route.ok ? ([entry.id, route.value] as const) : undefined;
        }),
      );
      const calibration: Courses = new Map(timed.flatMap((c) => (c ? [c] : [])));
      if (!live) return;
      setState({
        courses,
        calibration,
        ...(courses.size < RACE_COURSES.length || calibration.size < timed.length
          ? { error: 'Some courses could not be loaded.' }
          : {}),
      });
    })();
    return () => {
      live = false;
    };
  }, [library]);
  return state;
}

/** One course of the list: its facts, your par, your best score, and your efforts (FR-29.2) */
function CourseRow(props: { c: Controller; id: string; route: Route; onRace: () => void }) {
  const { c, route } = props;
  const entries = useBoards(c);
  const par = useMemo(
    () => c.parNow(route)?.par.seconds,
    [route, c.settings, c.profile.profile.ability],
  );
  const same = entries?.filter((e) => e.course === courseOf(route)) ?? [];
  const best = bestOf(same);
  return (
    <section class="course">
      <div class="course-head">
        <div>
          <h3>{route.name}</h3>
          <p class="hint">
            {km(route.length)} km · +{Math.round(route.ascent)} m
            {par !== undefined && ` · par ${formatRaceTime(par).replace(/\.\d$/, '')}`}
          </p>
          <p class="hint">
            {best
              ? `Best ${formatScore(best.seconds, best.par)}${best.unofficial ? ', unofficial' : ''}`
              : 'Not raced yet'}
          </p>
        </div>
        <button onClick={props.onRace} aria-label={`Race ${route.name}`}>
          Race
        </button>
      </div>
      {same.length > 0 && (
        <details>
          <summary>Your efforts</summary>
          <BoardTable c={c} entries={same} />
        </details>
      )}
      <GlobalBoard courseId={props.id} course={courseOf(route)} />
    </section>
  );
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function Done({ effort }: { effort: CalibrationEffort }) {
  return (
    <p>
      Done on {day(effort.at)}: <strong>{effort.watts} W</strong> for{' '}
      {formatRaceTime(effort.seconds)}
      {effort.course === FROM_TEST && ' (your threshold test, no race needed)'}
    </p>
  );
}

export function RacePanel(props: {
  controller: Controller;
  library: RouteLibrary;
  onClose: () => void;
  onSelected: () => void;
  /** A fake trainer: the long race can be ridden at once */
  mock?: boolean;
  /** A race is chosen: `go` loads it, once the rider has seen what to have ready (FR-32.1) */
  onLoad: (ride: Upcoming, go: () => void) => void;
}) {
  const { controller: c } = props;
  const { courses, calibration: timed, error } = useCourses(props.library);
  const boards = useBoards(c);
  const accounts = useContext(AccountsContext);
  const profile = c.profile.profile;
  const now = Date.now();
  const state = stateOf(profile.ability, now);
  const done = currentCalibration(profile, now);
  const values = profile.ability && valuesAt(profile.ability, now);
  // before the very first race, say what this is (FR-28.6)
  const [intro, setIntro] = useState(state !== 'measured' && !done.short && !done.long);

  const select = (kind: RaceKind, route: Route) => {
    const { id, seconds } = CALIBRATION_COURSES[kind];
    let targetW: number | undefined;
    if (kind === 'long' && done.short) {
      targetW = Math.round(done.short.watts * LONG_TARGET_SHARE);
    } else if (values) {
      // P(T) for the time of the race
      targetW = Math.round(powerAt(values, seconds));
    }
    props.onLoad({ kind: 'calibration', route, seconds }, () => {
      c.selectRace({ kind, route, course: id, ...(targetW !== undefined ? { targetW } : {}) });
      props.onSelected();
    });
  };

  const race = (course: string, route: Route) => {
    props.onLoad({ kind: 'scored', route }, () => {
      c.selectRace({ kind: 'scored', route, course });
      props.onSelected();
    });
  };

  const measured = state === 'measured';
  // one race of the two is in: say how far along, not only that nothing is measured yet
  const half = !measured && !done.short !== !done.long;
  const label = !half
    ? abilityLabel(profile, now)
    : c.profile.threshold === undefined
      ? '1 of 2 races measured'
      : `${abilityLabel(profile, now)} · 1 of 2 races measured`;
  const [othersOpen, setOthersOpen] = useState(false);
  const folded = !measured && !othersOpen;
  const longFrom = done.short && !props.mock ? Date.parse(done.short.at) + LONG_WAIT_MS : 0;
  const longWhy =
    !done.short && !measured
      ? 'Ride the short race first.'
      : now < longFrom
        ? `Best on another day. Possible from ${new Date(longFrom).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}.`
        : undefined;
  const pair =
    !measured && done.short && done.long && done.short.watts <= done.long.watts
      ? `Ride the short race again: its ${done.short.watts} W was not higher than the ${done.long.watts} W of the long race, so it was probably not all out.`
      : undefined;

  // desktop and tablet can show the courses on a map (FR-29.2)
  const large = useMedia(MAP_SCREEN);
  const [viewChoice, setViewChoice] = useState<PickerView>(() => loadRaceView());
  const map = large && c.settings.mapBackground && viewChoice === 'map';
  const setView = (v: PickerView) => {
    setViewChoice(v);
    saveRaceView(v);
  };
  const pars = useMemo(
    () => new Map([...(courses ?? [])].map(([id, r]) => [id, c.parNow(r)?.par.seconds])),
    [courses, c.settings, c.profile.profile.ability],
  );
  const mapCourses: MapCourse[] = [...(courses ?? [])].map(([id, route]) => {
    const seconds = pars.get(id);
    return {
      id,
      name: route.name,
      start: [route.lat[0]!, route.lon[0]!],
      ...(seconds ? { time: formatRaceTime(seconds).replace(/\.\d$/, '') } : {}),
      onRace: () => race(id, route),
    };
  });

  // only the race to ride next is the primary action
  const next = nextCalibration(done);

  const calibration = (
    <>
      {(
        [
          ['short', done.short, undefined],
          ['long', done.long, longWhy],
        ] as const
      ).map(([kind, effort, why]) => {
        const route = timed?.get(CALIBRATION_COURSES[kind].id);
        return (
          route && (
            <section class="course" key={kind}>
              <div class="course-head">
                <div>
                  <h3>{RACE_NAME[kind]}</h3>
                  <p class="hint">{raceLength(kind)}, as far as you can</p>
                  {effort ? <Done effort={effort} /> : <p class="hint">Not ridden.</p>}
                  {why && <p class="hint">{why}</p>}
                </div>
                <button
                  class={kind === next ? 'primary' : undefined}
                  disabled={!!why}
                  onClick={() => select(kind, route)}
                >
                  Ride the {kind} race
                </button>
              </div>
            </section>
          )
        );
      })}
    </>
  );

  const courseRow = ([id, route]: [string, Route]) => (
    <CourseRow key={id} c={c} id={id} route={route} onRace={() => race(id, route)} />
  );
  // until the ability is measured the other courses are folded away, so that the races come first
  const others = (content: ComponentChildren) => (
    <>
      <button
        class="course-group"
        aria-expanded={othersOpen}
        onClick={() => setOthersOpen(!othersOpen)}
      >
        <span aria-hidden="true">{othersOpen ? '▾' : '▸'}</span> Other courses
      </button>
      {othersOpen && content}
    </>
  );

  return (
    <div class="overlay" role="dialog" aria-label="Race" {...backdrop(props.onClose)}>
      <div class={`panel wide race-panel${map && !intro && !folded ? ' mapview' : ''}`}>
        <div class="row between">
          <h2>
            Race <span class="badge beta">beta</span>
          </h2>
          {large && !intro && (
            <div class="view-switch" role="group" aria-label="View">
              {!c.settings.mapBackground && (
                <span class="hint">The map needs Map background, in the settings.</span>
              )}
              <button class="chip" aria-pressed={!map} onClick={() => setView('list')}>
                List
              </button>
              <button
                class="chip"
                aria-pressed={map}
                disabled={!c.settings.mapBackground}
                onClick={() => setView('map')}
              >
                Map
              </button>
            </div>
          )}
        </div>
        {intro ? (
          <>
            <p>
              Two efforts measure your <strong>threshold power</strong>, the power your training and
              your ability are based on: as far as you can in <strong>3 minutes</strong>, and on
              another day in <strong>12 minutes</strong>. The road is longer than anyone can ride in
              that time, so you don’t need to reach the end. Pace yourself by the clock. Don’t
              pause.
            </p>
            <p>
              Both are <strong>all-out efforts</strong>. If you have been advised against hard
              exercise, do not ride them.
            </p>
            <div class="row">
              <button onClick={props.onClose}>Back</button>
              <button class="primary" onClick={() => setIntro(false)}>
                Show the races
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              Your ability: <strong>{label}</strong>
            </p>
            <RaceForm c={c} />
            {state === 'provisional' && (
              <p class="warn">
                You had not ridden for a long time. Both races measure you again, and the result
                replaces the old one.
              </p>
            )}
            {map ? (
              <>
                {error && <p class="error">{error}</p>}
                {/* the calibration courses are on no map */}
                {!measured && calibration}
                {!courses && <p class="hint">Loading the courses…</p>}
                {courses &&
                  (measured ? (
                    <RaceMap courses={mapCourses} />
                  ) : (
                    others(<RaceMap courses={mapCourses} />)
                  ))}
              </>
            ) : (
              <>
                <p class="hint">
                  {measured
                    ? 'A race is scored against par, the time you should need. Under par is better.'
                    : 'Ride both calibration races to get a measured threshold power. Until then, scores on the other courses are unofficial.'}
                </p>
                {pair && <p class="warn">{pair}</p>}
                {error && <p class="error">{error}</p>}
                {boards === null && <p class="error">{UNREADABLE_BOARD}</p>}
                {!courses && <p class="hint">Loading the courses…</p>}
                {courses && !measured && calibration}
                {courses &&
                  (measured ? [...courses].map(courseRow) : others([...courses].map(courseRow)))}
                <p class="hint">Each race starts with a 3 minute warm-up.</p>
                {accounts && !accounts.remembered() && (
                  <p class="hint">Sign in under ☰ → Account to see the global boards.</p>
                )}
              </>
            )}
            <div class="row">
              <button onClick={props.onClose}>Back</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** The warm-up before a race, above the ride fields (FR-28.13). Nothing of it is recorded. */
export function Warmup({ c }: { c: Controller }) {
  const left = c.warmupLeft;
  return (
    <div class="coach" role="region" aria-label="Warm-up">
      <strong class="coach-prompt" aria-live="polite">
        Pre-race warm-up:{' '}
        {warmupPrompt(warmupPhase(warmupSteps(c.profile.threshold), WARMUP_S - left))}
      </strong>
      <span class="coach-side">
        <span>
          Warm-up <strong>{clock(left)}</strong>
        </span>
        <button onClick={() => c.selectRoute(undefined)}>Cancel</button>
      </span>
    </div>
  );
}

/** The warm-up as a workout graph, where the workout card stands (FR-28.13) */
export function WarmupCard({ c }: { c: Controller }) {
  const threshold = c.profile.threshold;
  const steps = warmupSteps(threshold);
  const elapsed = WARMUP_S - c.warmupLeft;
  const phase = warmupPhase(steps, elapsed);
  const next = steps[phase.index + 1];
  const about = (watts: number | undefined) => (threshold ? ` · about ${watts} W` : '');
  return (
    <div class="wcard">
      <div class="wname">
        Pre-race warm-up
        <span class="hint"> · {clock(WARMUP_S)}</span>
      </div>
      <WorkoutGraph steps={steps} now={elapsed} />
      <div class="wnow free">
        <div class="wstep">
          <span class="wtitle">{phase.name}</span>
          <span class="hint">{threshold ? `about ${phase.watts} W` : 'by feel'}</span>
        </div>
        <div class="wcount" aria-label="Time left in phase">
          {clock(phase.start + phase.seconds - elapsed)}
        </div>
      </div>
      <div class="wnext">
        {next ? `Next: ${next.name}${about(next.watts)}` : 'Next: ready to race'}
      </div>
      <div class="wnext">A suggestion only: shift as you like.</div>
    </div>
  );
}

/**
 * The prompt of a calibration race, in large type (FR-28.8, FR-38.5), or that it no longer counts
 * (FR-38.3)
 */
export function Coaching({ c, onAgain }: { c: Controller; onAgain: () => void }) {
  const ride = c.recorder.ride;
  const cal = ride?.calibration;
  const race = ride?.route?.race;
  // the ride whose rider chose to ride on without it counting
  const [rodeOn, setRodeOn] = useState<string>();
  if (!ride || !cal || !race || race.seconds !== undefined) return null;
  if (cal.result?.why) {
    if (rodeOn === ride.id) return null;
    return (
      <div class="coach void" role="alert">
        <span>
          <strong class="coach-prompt">This race no longer counts.</strong> {cal.result.why}
        </span>
        <span class="coach-side">
          <button class="primary" onClick={onAgain}>
            Start again
          </button>
          <button onClick={() => setRodeOn(ride.id)}>Ride on</button>
        </span>
      </div>
    );
  }
  if (race.limit === undefined) return null;
  const recent = ride.samples.slice(-10);
  const power10s = recent.length
    ? recent.reduce((a, s) => a + (s.power ?? 0), 0) / recent.length
    : undefined;
  const share = Math.min(1, c.raceSeconds / race.limit);
  const { prompt, target } = coaching(cal.kind, share, cal.targetW, power10s);
  return (
    <div class="coach">
      <strong class="coach-prompt" aria-live="polite">
        {prompt}
      </strong>
      {target !== undefined && (
        <span class="coach-side">
          Target <strong>{target} W</strong>
        </span>
      )}
    </div>
  );
}

/** What a calibration race gave (FR-28 "After the races") */
export function CalibrationResult({
  ride,
  notesOnly,
}: {
  ride: Ride;
  /** Leaves out the figures, for a result that shows them itself */
  notesOnly?: boolean;
}) {
  const cal = ride.calibration;
  const res = cal?.result;
  if (!cal || !res) return null;
  if (res.why) {
    return (
      <p class="race-outcome warn" role="status">
        This race does not count. {res.why} You can ride it again at once.
      </p>
    );
  }
  const mass = ride.route?.race?.setup?.riderMass;
  return (
    <div class="race-outcome" role="status">
      {!notesOnly && (
        <p>
          {RACE_NAME[cal.kind]}: average <strong>{res.watts} W</strong>.
        </p>
      )}
      {res.kept !== undefined && <p>Your earlier {res.kept} W is stronger and stands.</p>}
      {!notesOnly && res.metres !== undefined && <p>{km(res.metres)} km ridden.</p>}
      {res.problem ? (
        <p class="warn">{res.problem}</p>
      ) : res.now !== undefined ? (
        !notesOnly && (
          <p class="big">
            Threshold power <strong>{res.now} W</strong>
            {mass ? ` · ${(res.now / mass).toFixed(2)} W/kg` : ''}
            {!res.measured && res.was !== undefined && res.now > res.was && ` (was ${res.was} W)`}
          </p>
        )
      ) : (
        <p>
          {cal.kind === 'short'
            ? 'The long race, best on another day, adds your threshold power.'
            : 'The short race is still needed for your threshold power.'}
        </p>
      )}
    </div>
  );
}

/** Who else is on the road, or why nobody is (FR-37 "Who gets rivals") */
function Rivals({ c, hasPar }: { c: Controller; hasPar: boolean }) {
  const field = c.fieldState;
  let text: string | undefined;
  if (!c.fieldSource?.signedIn()) {
    text = 'Sign in under ☰ → Account to race against other riders.';
  } else if (!hasPar) {
    text = 'Ride the calibration races to race against other riders.';
  } else if (field?.status === 'loading') {
    text = 'Loading the other riders…';
  } else if (field?.status === 'failed') {
    text = 'The other riders could not be loaded.';
  } else if (field) {
    text =
      field.riders === 0
        ? 'No other rider has raced this course yet.'
        : `${field.riders} other ${field.riders === 1 ? 'rider' : 'riders'} on this course.`;
  }
  return text ? (
    <span class="hint" role="status">
      {text}
    </span>
  ) : null;
}

/** What the ready screen says before a race against par (FR-29 "Par known before the start") */
export function ScoredReady({ c }: { c: Controller }) {
  const route = c.route!;
  const entries = useBoards(c);
  const now = useMemo(
    () => c.parNow(route),
    [route, c.settings.riderMass, c.profile.profile.ability],
  );
  const local = bestOf(entries?.filter((e) => e.course === courseOf(route)) ?? []);
  const uploaded = c.uploadedBest;
  // the better of your best in this browser and your best upload (FR-37.5)
  const best =
    uploaded && (!local || uploaded.score < local.score)
      ? { seconds: uploaded.seconds, par: uploaded.seconds / (1 + uploaded.score) }
      : local;
  return (
    <>
      <span>
        Have a drink and switch on the fan. Start pedalling as soon as you press Start: the clock
        runs on through pauses.
      </span>
      {now ? (
        <span class="par-line">
          Par <strong>{formatRaceTime(now.par.seconds).replace(/\.\d$/, '')}</strong> at{' '}
          {Math.round(now.par.power)} W
          {now.state !== 'measured' && ' · your score will be unofficial'}
        </span>
      ) : (
        <span class="hint">Without a threshold power there is no par: only your time counts.</span>
      )}
      {best && <span class="best-time">Your best {formatScore(best.seconds, best.par)}</span>}
      {best && c.settings.ghost && (
        <label class="check">
          <input
            type="checkbox"
            role="switch"
            checked={c.settings.yourGhost}
            onChange={(e) =>
              c.updateSettings({ ...c.settings, yourGhost: e.currentTarget.checked })
            }
          />
          Ride your best effort too
        </label>
      )}
      <Rivals c={c} hasPar={!!now} />
    </>
  );
}
