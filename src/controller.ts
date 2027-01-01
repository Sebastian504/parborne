import { powerAt, stateOf, valuesAt } from './ability';
import { occasionOf, type Occasion } from './progress';
import { localRaces, testsOf, withRides, type LocalRace } from './raceUpload';
import { rideName } from './rideName';
import {
  brokenEffort,
  MIN_SHORT_S,
  voided,
  raceEffort,
  WARMUP_S,
  whyNotCalibrated,
  type RaceKind,
  calibrationRecordOf,
  recordingOf,
} from './abilityRace';
import { CALIBRATION_COURSES } from './courses';
import { makeBackup, restoreBackup, type Backup } from './backup';
import type { Outlook, Upcoming, ZonePlan } from './beforeRide';
import { BIKES, bodyOf, LEGACY_BIKE, setupOf, type BikeId } from './bikes';
import { omaRatio } from './omafiets';
import { MemoryBoardStore, type BoardStore } from './boardStore';
import {
  onYourPar,
  readField,
  standingAt,
  type FieldRide,
  type FieldRow,
  type Rival,
  type Standing,
} from './field';
import {
  equivalentPower,
  PAR_VERSION,
  parOf,
  positionAt as parPositionAt,
  timeAt,
  type Par,
  type Timeline,
} from './par';
import { finishOf, jumpFrom, neutralZones, WARN_M, zoneAt } from './neutral';
import { SPEED_MODEL_VERSION } from './physics';
import {
  bestOf,
  placeOf,
  scoreOf,
  shareOf,
  unofficialOf,
  type BoardEntry,
  type CalibrationRecord,
} from './score';
import type { ShifterLink, StrapLink, TrainerLink } from './ble/link';
import type { DeviceKind, RememberedDevices } from './rememberedDevices';
import {
  clampGear,
  gearTable,
  BAIL_OUT_STEPS,
  encodeSimulation,
  simulationParams,
  GEAR_COUNT,
  type EncodedSim,
  type GearPreset,
  type InclinationRange,
} from './gearing';
import {
  DEFAULT_TRAINER_MASS,
  effectiveRange,
  TrainerProfiles,
  UNNAMED_TRAINER,
  type TrainerProfile,
} from './trainerProfile';
import { TrainerTest, type TestKind } from './trainerTest';
import { ControlError } from './ble/ftms';
import { explainConnectError, isChooserCancelled } from './ble/errors';
import { Calibration, summarise, toCsv } from './calibration';
import { buildDiagnostics, type DiagnosticsSnapshot } from './diagnostics';
import { HistoryBuffer } from './history';
import { MassCheck, massWayOff, WINDOW_S } from './massCheck';
import {
  advanceRace,
  courseOf,
  entryOf,
  ghostGap,
  ghostPosition,
  newRace,
  sinceStart,
  rankEntries,
  rankOf,
  ruledOut,
  whyNotCounted,
  type RaceEntry,
} from './race';
import { MemoryRaceStore, type RaceStore } from './raceStore';
import { Recorder } from './recorder';
import { saveSettings } from './settings';
import { RideState, Stat } from './state';
import type { RideStore } from './storage';
import type {
  ConnectionStatus,
  NeutralPass,
  Ride,
  RideAbility,
  RideCalibration,
  RideScored,
  RideRoute,
  RideWorkout,
  RideZoneRide,
  Sample,
  Settings,
} from './types';
import {
  baseGradient,
  nextSectionStart,
  clampDifficulty,
  coordsAt,
  elevationAt,
  headwindAt,
  DIFFICULTY_STEP,
  routeFromFile,
  toRouteFile,
  type Route,
} from './route';
import { loadDifficulty, loadEffort, saveDifficulty, type RouteLibrary } from './routeLibrary';
import { makeEstimator, routeFacts, timeParams } from './routeFacts';
import {
  averagePower,
  checkEffort,
  isoDate,
  ProfileStore,
  rampEstimate,
  thresholdOfferFromRide,
  type CpEffort,
} from './powerProfile';
import type { WorkoutLibrary } from './workoutLibrary';
import {
  expandWorkout,
  positionAt,
  targetAt,
  totalSeconds,
  type ParamValues,
  type Position,
  type ResolvedWorkout,
  type Step,
} from './workout';
import type { RideZones } from './zones';
import {
  lowestRealGear,
  planningPower,
  startGear,
  zoneDifficulty,
  zoneGearTable,
  zoneState,
  zoneTarget,
  type ZoneState,
} from './zoneRide';
import { keepScreenOn } from './wakelock';

export const MIN_SEND_INTERVAL_MS = 250; // at most 4 commands per second
export const KEEPALIVE_MS = 5000;
export const BACKOFF_S = [1, 2, 4, 8];
export const BACKOFF_LONG_S = 10;
export const GRADIENT_MIN = -0.05;
export const GRADIENT_MAX = 0.15;
export const GRADIENT_STEP = 0.005;

export interface ControllerOptions {
  settings: Settings;
  store: RideStore;
  /** Called from a click handler (Web Bluetooth needs a user gesture) */
  createTrainer: () => Promise<TrainerLink>;
  createStrap: () => Promise<StrapLink>;
  /** Optional handlebar buttons; without it the Shifter button is not offered */
  createShifter?: () => Promise<ShifterLink>;
  /** The devices to connect again at the next start */
  remembered?: RememberedDevices;
  /** Hands a finished ride to the rider as a .fit file */
  download?: (ride: Ride, settings: Settings) => void;
  /** The rider's power profile: FTP, CP, W′, and the CP series (FR-13.8) */
  profile?: ProfileStore;
  /** What is known about each trainer (FR-26) */
  trainers?: TrainerProfiles;
  /** Where the last-ridden time of a workout is kept (FR-13.17) */
  library?: Pick<WorkoutLibrary, 'markRidden'>;
  /** Remembers when a route was last ridden (FR-15.10) */
  routes?: Pick<RouteLibrary, 'markRidden'>;
  /** The times of the courses (FR-25.4) */
  races?: RaceStore;
  boards?: BoardStore;
  /** Where the field of the ride is kept; the browser's own storage without one */
  fieldStorage?: Storage;
  /** Mock mode: Skip records the data the skipped step or stretch would have produced */
  fillSkips?: boolean;
  /** Called after Stop with the finished ride, e.g. to write it to the coach folder */
  onRideSaved?: (ride: Ride) => void | Promise<void>;
  /** Called (after a short delay) when connections or errors change: the text of the session log */
  onDiagnostics?: (text: string, startedAt: Date) => void | Promise<void>;
}

type Device = DeviceKind | 'shifter';
type Link = TrainerLink | StrapLink | ShifterLink;
export type ErrorSlot = Device | 'command' | 'other';

/** A workout chosen for the next ride, or running now (FR-10.3) */
export interface ActiveWorkout {
  /** Library id, when picked from the library */
  id?: string;
  resolved: ResolvedWorkout;
  values: ParamValues;
  steps: Step[];
  /** A custom workout from a coach link, not in the library (FR-16.6) */
  origin?: 'link';
}

/** A calibration race chosen: warming up, then waiting for Start (FR-28.13) */
export interface PendingRace {
  /** A calibration race (FR-28), or a race against par (FR-29) */
  kind: RaceKind | 'scored';
  /** Library id of the course */
  course: string;
  targetW?: number;
  /** Unix ms; absent once the warm-up is over */
  warmupEnds?: number;
}

/** Result card of a test step: an FTP effort, a ramp, or a CP effort (FR-10.13, FR-13.12) */
export interface FtpResult {
  kind: 'ftp' | 'ramp' | 'cp';
  name: string;
  seconds: number;
  plannedSeconds: number;
  avg?: number;
  max?: number;
  /** Ramp: the best average over 60 s */
  best60?: number;
  /** FTP effort: 95 % of the average, only for the full length. Ramp: 75 % of the best minute. */
  estimate?: number;
  /** CP effort: what was stored, or why not */
  cp?: { effort?: CpEffort; problem?: string; sameDay: boolean };
}

/** A full screen before the result of a ride (FR-35.2) */
export type Celebration = Exclude<Occasion, { kind: 'sprint' }> & {
  rideId: string;
  /** Unix ms of the Start */
  date: number;
  /** The ability the ride started with, for par as it was */
  before?: { cp: number; wprime: number };
  /** The race that was far under par raised this (FR-29.4) */
  far: boolean;
};

/**
 * Glue between the UI, the gearing model, the trainer and the recorder.
 * The only module that sends commands to the trainer.
 */
/**
 * Soft start of ERG. A trainer in ERG sets the resistance that makes the target power at the
 * current cadence, so at 0 rpm it is very hard to get going. Until the rider pedals at
 * SOFT_MIN_RPM, the power sent is held at SOFT_START_W. Then it rises by SOFT_RAMP_W_PER_S up to
 * the target. It starts again after SOFT_HOLD_S below that cadence, and after a pause.
 */
export const SOFT_START_W = 40;
export const SOFT_MIN_RPM = 35;
export const SOFT_HOLD_S = 2;
export const SOFT_RAMP_W_PER_S = 10;
/** Harder and Easier change the target of an ERG step by this much, for that step only */
export const NUDGE_W = 5;
export const MIN_TARGET_W = 20;

/** A calibration race or a scored one: ridden at 100 %, without changing the preference */
const isRace = (ride: Ride | undefined): boolean => !!(ride?.calibration || ride?.scored);

/** Metres of the route that are not in the ride's distance: skipped, or neutralized */
const roadNotRidden = (rr: RideRoute | undefined): number =>
  (rr?.passes ?? []).reduce((a, p) => a + (p.to - p.from), rr?.skipped ?? 0);

/** Where the other riders' rides of a course come from (FR-37.2) */
export interface FieldSource {
  signedIn(): boolean;
  field(courseId: string, course: string): Promise<FieldRow[]>;
}

/**
 * The field of the ride that is on, kept so that a reload keeps it. Not under the app's own prefix:
 * others' data is in no backup, history, or coach folder.
 */
export const FIELD_KEY = 'parborne-field';

/** The field of the race chosen or ridden */
interface Field {
  /** Fingerprint of the course */
  course: string;
  status: 'loading' | 'ready' | 'failed';
  /** As the server sent it */
  rows: FieldRow[];
  rides: FieldRide[];
}

export interface GhostNow {
  position: number;
  /** The rider's race time less the ghost's at the same place: negative is ahead */
  gap: number;
}

/** The ghosts of a scored race and your place (FR-37.4) */
export interface RaceNow {
  /** Each absent when switched off or not there */
  par?: GhostNow;
  best?: GhostNow;
  /** The riders next ahead and behind; `null` when there is none, absent while all are level */
  ahead?: (GhostNow & { name: string }) | null;
  behind?: (GhostNow & { name: string }) | null;
  /** The riders ahead of the next one, closest first: ghosts only, without a gap shown */
  further?: (GhostNow & { name: string })[];
  /** Your place among the riders of the field and you */
  place?: number;
  of?: number;
  /** Absent for a rider who gets no rivals */
  field?: Field['status'];
}

export class Controller {
  readonly state: RideState;
  readonly recorder: Recorder;
  /** Rolling per-second history behind the tile graphs (FR-9) */
  readonly graphHistory = new HistoryBuffer();
  settings: Settings;

  trainer?: TrainerLink;
  strap?: StrapLink;
  shifter?: ShifterLink;
  status: Record<Device, ConnectionStatus> = {
    trainer: 'disconnected',
    strap: 'disconnected',
    shifter: 'disconnected',
  };
  limited = false;
  /** The resistance does not fit the set mass; a new `id` for every warning */
  massWarning?: { id: number; text: string };
  private massCheck = new MassCheck();
  private massWarnedAt = -Infinity;
  calibration?: Calibration;
  readonly trainers: TrainerProfiles;
  /** Bluetooth name of the trainer whose profile is applied */
  trainerName?: string;
  trainerTest?: TrainerTest;
  /** Gradient the next calibration ride uses, as a fraction */
  calibrationGradient = 0;
  /** Errors by source, so one cannot hide or clear another */
  errors: Partial<Record<ErrorSlot, string>> = {};
  get errorList(): string[] {
    return Object.values(this.errors).filter((m): m is string => !!m);
  }
  /** Errors with their source, so the UI can dismiss one */
  get errorEntries(): [ErrorSlot, string][] {
    return (Object.entries(this.errors) as [ErrorSlot, string | undefined][]).filter(
      (e): e is [ErrorSlot, string] => !!e[1],
    );
  }
  /** The rider has seen it; it comes back only if the problem happens again */
  dismissError(slot: ErrorSlot): void {
    this.errors[slot] = undefined;
    this.emit();
  }
  get error(): string | undefined {
    return this.errorList[0];
  }
  lastSim?: EncodedSim;
  /** A ride interrupted by a reload, waiting for the rider's decision */
  recovered?: Ride;
  /** The store has been asked for an interrupted ride, so `recovered` is final */
  recoveryChecked = false;
  /** Workout for the next ride, or the one being ridden */
  workout?: ActiveWorkout;
  /** Where the workout is; undefined without a workout (FR-10.4) */
  position?: Position;
  workoutComplete = false;
  /** Route for the next ride, or the one being ridden (FR-11.4) */
  route?: Route;
  /** Library id of the route, when picked from the library */
  routeId?: string;
  /** Percent, 10 to 100 (FR-11.7) */
  difficulty = loadDifficulty();
  /** The zone chosen for the route ride that waits for Start (FR-39.1) */
  zone?: number;
  /** The summit is reached: the ride goes on as a free ride (FR-11.5) */
  routeComplete = false;
  /** Shows the "route complete" message */
  routeMessage = false;
  /** The times of the courses (FR-25) */
  readonly races: RaceStore;
  /** Grows with every change of the times, so that tables read them again */
  racesRev = 0;
  /** The fastest time of the course as it was at Start */
  private ghost?: RaceEntry;
  /**
   * The time since Start at the last second, which the ghost and the gap are shown for. The ghost
   * rides on after the rider's finish.
   */
  raceSeconds = 0;
  private raceSaving: Promise<void> = Promise.resolve();
  readonly boards: BoardStore;
  /** Raised when a board changes, so the views read it again */
  boardRev = 0;
  /** The par ride of the scored race that is on (FR-29.1) */
  private par?: Par;
  /** Your best score on the course in this browser, converted to today's par (FR-29.6) */
  private localBest?: { score: number; line: Timeline };
  /** Other riders' rides, when signed in (FR-37.2) */
  fieldSource?: FieldSource;
  private field?: Field;
  /** The field's ghosts on your par, once the ride and the field are both there */
  private rivals?: { rivals: Rival[]; best?: { score: number; line: Timeline } };
  private standing?: Standing;
  ftpResult?: FtpResult;
  /** A threshold power the last ride suggests, waiting for the rider's answer (FR-13.11) */
  thresholdOffer?: number;
  /** The calibration race that is next (FR-28.6) */
  race?: PendingRace;
  private warmupTimer?: ReturnType<typeof setTimeout>;
  /** The threshold power that the ride just stopped raised (FR-28.3) */
  rise?: { rideId: string; was: number; now: number };
  /** What the ride just stopped is celebrated for, shown before its result (FR-35.2) */
  celebration?: Celebration;
  /** The W′ that the ride just stopped raised (FR-35.2) */
  sprint?: { rideId: string; was: number; now: number };
  /** The ride just stopped, shown in the post-ride dialog once any result is decided (FR-18.8) */
  postRide?: Ride;
  readonly profile: ProfileStore;
  /** Shown when ERG steps run as gear-and-gradient steps (FR-10.8) */
  notice?: string;
  readonly commandLog: string[] = [];
  readonly reconnectLog: string[] = [];
  /** The result of every test run in this app session, for the debug drawer */
  readonly testLog: string[] = [];
  /** Everything notable in this app session, for the coach folder's logs/ */
  readonly sessionLog: string[] = [];
  readonly sessionStart = new Date();
  private diagTimer?: ReturnType<typeof setTimeout>;

  private ergRejected = false;
  /** Ease ERG in from a standstill (tests of other things switch it off) */
  softStart = true;
  private softCeiling = SOFT_START_W;
  private slowSeconds = Infinity;
  private softAt = 0;
  /** The rider's change of the target, for one step of the workout */
  private nudge = { index: -1, watts: 0 };
  /** The last target sent in ERG, so a ramp sends only when the whole watts change */
  private lastErgTarget?: number;
  private listeners = new Set<() => void>();
  private dirty = false;
  private inFlight = false;
  private lastSendCause = '';
  private limitRecordedAt = -Infinity;
  private limitRecorded = false;
  private lastSentAt = 0;
  private sendTimer: ReturnType<typeof setTimeout> | undefined;
  private keepAlive: ReturnType<typeof setInterval>;
  private historyTimer: ReturnType<typeof setInterval>;
  private userDisconnected: Record<Device, boolean> = {
    trainer: true,
    strap: true,
    shifter: true,
  };
  private attempting: Record<Device, boolean> = {
    trainer: false,
    strap: false,
    shifter: false,
  };
  /** Counts the rider's connects and disconnects, so a restore still under way stands back */
  private touched: Record<Device, number> = { trainer: 0, strap: 0, shifter: 0 };
  private retry: Partial<Record<Device, ReturnType<typeof setTimeout>>> = {};
  private unsubs: Partial<Record<Device, (() => void)[]>> = {};

  constructor(private opts: ControllerOptions) {
    this.settings = opts.settings;
    this.profile = opts.profile ?? new ProfileStore(memoryStorage());
    this.profile.subscribe(() => this.emit());
    this.state = new RideState(this.settings);
    this.trainers =
      opts.trainers ?? new TrainerProfiles(memoryStorage(), opts.settings.trainerMass);
    this.races = opts.races ?? new MemoryRaceStore();
    this.boards = opts.boards ?? new MemoryBoardStore();
    this.recorder = new Recorder(this.state, opts.store, () => this.settings);
    this.recorder.getTarget = () => this.currentTarget;
    this.recorder.getZones = () => this.currentZones;
    this.recorder.getPosition = () => {
      const r = this.route;
      const d = this.routePosition;
      return r && { altitude: elevationAt(r, d), ...coordsAt(r, d) };
    };
    this.recorder.onSecond = (now, step) => this.followRace(now, step);
    this.recorder.onSample = (now) => this.enterZone(now);
    this.recorder.onChange = () => {
      this.syncRoute();
      this.syncWorkout();
      this.emit();
    };
    this.keepAlive = setInterval(() => {
      // in simulation the gradient follows the speed, so it is sent again every second (FR-24.6)
      if (!this.ergActive || Date.now() - this.lastSentAt >= KEEPALIVE_MS) this.requestSend();
    }, 1000);
    this.historyTimer = setInterval(() => {
      this.sampleHistory();
      this.checkMass();
    }, 1000);
    this.raceSaving = this.keepRecordings();
    void opts.store
      .loadInProgress()
      .then((r) => {
        if (r && r.status !== 'stopped') this.recovered = r;
      })
      .catch(() => undefined)
      .finally(() => {
        this.recoveryChecked = true;
        this.emit();
      });
  }

  /** Whether this browser can offer the optional handlebar shifter */
  get hasShifter(): boolean {
    return !!this.opts.createShifter;
  }

  /** The shifter button: for riders who say they have one, and while one is connected */
  get showShifter(): boolean {
    return (
      this.hasShifter && (this.settings.parborneShifters || this.status.shifter !== 'disconnected')
    );
  }

  dispose(): void {
    clearInterval(this.keepAlive);
    clearInterval(this.historyTimer);
    clearTimeout(this.sendTimer);
    this.trainerTest?.cancel();
    keepScreenOn(false);
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** The zones from the settings and the FTP as they are now */
  get currentZones(): RideZones {
    // the anchor of the power zones keeps its old name in stored rides
    const ftp = this.profile.threshold;
    const { maxHr, zones } = this.settings;
    return {
      ...(ftp ? { ftp } : {}),
      ...(maxHr ? { maxHr } : {}),
      power: [...zones.power],
      hr: [...zones.hr],
    };
  }

  /** The zones that count now: those of the ride that is on, else the current ones (FR-22.9) */
  get zones(): RideZones {
    const s = this.recorder.status;
    const on = s === 'running' || s === 'paused';
    return (on && this.recorder.ride?.zones) || this.currentZones;
  }

  // ---- shifting and gradient (FR-3, FR-4) ----

  /**
   * +1 harder, -1 easier. Below gear 1, or below the bike's own gear, come the bail-out steps
   * (FR-32.5).
   */
  shift(delta: 1 | -1): void {
    if (this.calibration?.running || this.trainerTest?.running) return;
    if (this.ergActive) return this.nudgeTarget(delta);
    if (!(delta < 0 ? this.canShiftEasier : this.canShiftHarder)) return;
    const state = this.state;
    // with physical gears the rider shifts the bike: these are the bail-out steps only
    const physical = this.settings.gearing === 'physical';
    if (delta > 0 && state.bailOut) state.bailOut--;
    else if (delta < 0 && (physical || state.gear === 1)) state.bailOut++;
    else state.gear = clampGear(state.gear + delta);
    this.requestSend();
    this.emit();
  }

  get canShiftEasier(): boolean {
    // the omafiets has one gear, and no bail-out gears (FR-34.6)
    return !this.state.oneGear && this.state.bailOut < BAIL_OUT_STEPS;
  }

  get canShiftHarder(): boolean {
    if (this.state.oneGear) return false;
    if (this.state.bailOut) return true;
    return this.settings.gearing !== 'physical' && this.state.gear < GEAR_COUNT;
  }

  /** A preset for the chosen ride only; the setting stays (FR-32.4) */
  useGearPreset(preset: GearPreset): void {
    this.state.preset = preset;
    this.requestSend();
    this.emit();
  }

  /** The bike for the chosen route or scored race, until Stop or another choice (FR-34.2) */
  useBike(bike: BikeId): void {
    if (this.recorder.status === 'running' || this.recorder.status === 'paused') return;
    this.state.bike = bike;
    if (this.state.oneGear && this.route) this.setOneGear(this.route, this.race?.kind === 'scored');
    this.applyZone();
    this.requestSend();
    this.emit();
  }

  /** The omafiets' one gear for this course, at the power expected on it (FR-34.6) */
  private setOneGear(route: Route, scored: boolean): void {
    const o = this.rideOutlook({ kind: scored ? 'scored' : 'route', route });
    this.state.omaRatio = omaRatio(route, o.difficulty!, o.power, this.settings.riderMass);
    this.state.gear = 1;
    this.state.bailOut = 0;
  }

  // ---- zone rides (FR-39) ----

  /** Ride the chosen route in a zone, or, without one, as fast as you can (FR-39.1) */
  useZone(zone: number | undefined): void {
    if (this.recorder.status === 'running' || this.recorder.status === 'paused') return;
    if (zone === undefined) this.dropZone();
    else if (this.route && !this.race && !this.state.oneGear) {
      this.zone = zone;
      this.applyZone();
    }
    this.requestSend();
    this.emit();
  }

  /** How a zone ride on this route would be set up; nothing without a threshold power */
  zonePlan(route: Route, zone: number, bike: BikeId): ZonePlan | undefined {
    const threshold = this.profile.threshold;
    if (!threshold) return undefined;
    const s = this.settings;
    const target = zoneTarget(zone, threshold, s.zones.power);
    const power = planningPower(zone, threshold, s.zones.power);
    const body = bodyOf(s.riderMass, bike);
    if (s.gearing === 'physical') {
      const lowest = lowestRealGear(s.bikeChainrings, s.bikeCassette);
      const ratio = lowest.chainring / lowest.cog;
      const { difficulty, enough } = zoneDifficulty(route, power, body, ratio);
      return { target, power, difficulty, physical: { lowest, enough } };
    }
    const difficulty = this.storedDifficulty;
    const base = gearTable(s.gearPreset);
    const table = zoneGearTable(route, difficulty, power, body, base);
    const virtual = { table, ownTable: table !== base, gear: startGear(table, power, body) };
    return { target, power, difficulty, virtual };
  }

  /** The chosen zone ride before Start: its plan and expected time */
  get readyZone(): Outlook | undefined {
    const { route, zone } = this;
    if (!route || zone === undefined) return undefined;
    return this.rideOutlook({ kind: 'route', route }, { zone, bike: this.state.bike });
  }

  /** The zone to hold in the ride that is on, and where the 3 s average is (FR-39.6) */
  get zoneNow(): { target: RideZoneRide; state?: ZoneState } | undefined {
    const ride = this.recorder.ride;
    if (!this.routeRunning || this.routeComplete || !ride?.zoneRide) return undefined;
    const { power, power3s } = this.state.snapshot();
    const known = power !== undefined && power3s !== undefined;
    const target = ride.zoneRide;
    return { target, ...(known ? { state: zoneState(power3s, target) } : {}) };
  }

  /** The gearing or difficulty of the chosen zone, before Start */
  private applyZone(): void {
    const { route, zone } = this;
    if (!route || zone === undefined) return;
    if (this.recorder.status === 'running' || this.recorder.status === 'paused') return;
    const plan = this.zonePlan(route, zone, this.state.bike);
    this.state.zoneTable = plan?.virtual?.table;
    if (!plan) return;
    if (plan.virtual) this.state.gear = plan.virtual.gear;
    this.difficulty = plan.difficulty;
  }

  private dropZone(): void {
    this.state.zoneTable = undefined;
    if (this.zone === undefined) return;
    this.zone = undefined;
    this.difficulty = loadDifficulty();
  }

  /** The difficulty in force is this ride's alone, and is not kept for later ones */
  private get ownDifficulty(): boolean {
    const ride = this.recorder.ride;
    if (this.routeRunning) {
      return isRace(ride) || (!!ride?.zoneRide && ride.gearing === 'physical');
    }
    return this.zone !== undefined && this.settings.gearing === 'physical';
  }

  /** The rider's own difficulty, whatever a zone ride has set */
  private get storedDifficulty(): number {
    return this.zone !== undefined && this.settings.gearing === 'physical'
      ? loadDifficulty()
      : this.difficulty;
  }

  /** What is known about a ride before it is loaded, for the reminders and the warning (FR-32) */
  rideOutlook(u: Upcoming, choice?: { zone: number; bike: BikeId }): Outlook {
    if (u.kind === 'workout') {
      return { name: u.resolved.name, seconds: totalSeconds(expandWorkout(u.resolved)) };
    }
    const { route } = u;
    const name = route.name;
    // races are ridden at 100 %
    if (u.kind === 'scored') {
      const now = this.parNow(route);
      const { seconds, power } = now?.par ?? {};
      return { name, route, difficulty: 100, seconds, power, choose: true };
    }
    if (u.kind === 'calibration') {
      const a = this.profile.profile.ability;
      if (!a) return { name, route, difficulty: 100, seconds: u.seconds };
      const power = powerAt(valuesAt(a, Date.now()), u.seconds);
      return { name, route, difficulty: 100, seconds: u.seconds, power };
    }
    const zone = choice && this.zonePlan(route, choice.zone, choice.bike);
    // once chosen, the difficulty in force: the rider may have changed it
    const difficulty = !zone
      ? this.storedDifficulty
      : this.zone === undefined
        ? zone.difficulty
        : this.difficulty;
    const own = timeParams(this.settings, this.profile.threshold, loadEffort(), difficulty);
    const p = own && zone ? { ...own, power: zone.power } : own;
    const seconds = p && makeEstimator(p)(routeFacts(route)).seconds;
    return {
      name,
      route,
      difficulty,
      seconds,
      power: p?.power,
      choose: true,
      ...(zone ? { zone } : {}),
    };
  }

  changeGradient(steps: number): void {
    // the warm-up is a flat road
    if (this.calibration?.running || this.ergActive || this.warmingUp) return;
    if (this.routeActive) {
      this.changeDifficulty(steps);
      return;
    }
    const g = Math.round((this.state.gradient + steps * GRADIENT_STEP) / GRADIENT_STEP);
    this.state.gradient = Math.min(GRADIENT_MAX, Math.max(GRADIENT_MIN, g * GRADIENT_STEP));
    this.requestSend();
    this.emit();
  }

  // ---- calibration ride (PRD test plan 3) ----

  /** Steps through gears 1 to 24 at the chosen gradient. Shifting is locked until it ends. */
  startCalibration(): void {
    if (this.settings.gearing === 'physical') return; // it steps through virtual gears
    if (this.status.trainer !== 'connected') {
      this.setError('other', 'Connect the trainer before starting a calibration ride.');
      this.emit();
      return;
    }
    if (this.calibration?.running || this.trainerTest?.running) return;
    const { gear, gradient: was, bailOut, bike } = this.state;
    const saved = { gear, gradient: was, bailOut };
    const state = this.state;
    state.bailOut = 0;
    state.bike = 'normal';
    const table = (gear: number) => {
      const was = state.gear;
      state.gear = gear;
      const out = { ratio: state.ratio, k: state.k };
      state.gear = was;
      return out;
    };
    const gradient = this.calibrationGradient;
    let logged = false;
    const cal = new Calibration({
      gradient,
      settings: () => this.settings,
      range: () => this.range,
      setGear: (g) => {
        state.gear = g;
        state.gradient = gradient;
        this.requestSend();
      },
      read: () => {
        const l = state.snapshot();
        return { power: l.power, cadence: l.cadence, realSpeed: state.realSpeed() };
      },
      ratio: (g) => table(g).ratio,
      k: (g) => table(g).k,
      limited: () => this.limited,
      onChange: () => {
        if (!cal.running && this.calibration === cal) {
          // the last step reports twice
          if (!logged) this.logCalibration(cal);
          logged = true;
          state.gear = saved.gear;
          state.gradient = saved.gradient;
          state.bailOut = saved.bailOut;
          state.bike = bike;
          this.requestSend();
        }
        this.emit();
      },
    });
    this.calibration = cal;
    cal.start();
  }

  /** `detail` is shown in the drawer only, not in the session log */
  private logTest(line: string, detail?: string): void {
    this.testLog.push(`${time()} ${line}${detail ? `\n${detail.trimEnd()}` : ''}`);
    if (this.testLog.length > 20) this.testLog.shift();
    this.record(line);
  }

  private logCalibration(cal: Calibration): void {
    const sum = summarise(cal.results);
    const median = sum.medianVsPredicted;
    this.logTest(
      `Calibration ride ${cal.status}: ${sum.steps} steps, ${sum.inRange} of ${sum.withDelta} in range` +
        (median === undefined ? '' : `, median measured/model ${median.toFixed(2)}`),
      cal.results.length ? toCsv(cal.results, this.settings, cal.gradient) : undefined,
    );
  }

  // ---- trainer profiles (FR-26) ----

  /** The profile applied to the trainer, if one is known */
  get trainerProfile(): TrainerProfile | undefined {
    return this.trainerName === undefined ? undefined : this.trainers.get(this.trainerName);
  }

  /** The gradients the trainer is asked for: the reported range, or what was measured */
  get range(): InclinationRange {
    return effectiveRange(
      this.trainer?.inclinationRange ?? { minPct: -10, maxPct: 20 },
      this.trainerProfile,
    );
  }

  /** On connect and reconnect, before the first command (FR-26.3) */
  private applyTrainer(): void {
    const name = this.trainer?.deviceName ?? UNNAMED_TRAINER;
    const { profile } = this.trainers.connect(name, this.trainer?.deviceInfo);
    this.trainerName = name;
    this.useMass(profile.trainerMass);
    const max = profile.maxGradient;
    this.record(
      `trainer profile "${name}": mass ${profile.trainerMass} kg` +
        (max ? `, highest gradient ${max.atLeast ? 'at least ' : ''}${max.pct} %` : ''),
    );
  }

  /** The trainer mass in force is part of the settings the physics reads */
  private useMass(trainerMass: number): void {
    if (trainerMass === this.settings.trainerMass) return;
    this.settings = { ...this.settings, trainerMass };
    this.state.settings = this.settings;
    saveSettings(this.settings);
  }

  /** A trainer mass typed in by the rider */
  setTrainerMass(kg: number): void {
    if (this.trainerName === undefined || !(kg > 0)) return;
    this.trainers.update(this.trainerName, { trainerMass: kg });
    this.useMass(kg);
    this.requestSend();
    this.emit();
  }

  deleteTrainerProfile(): void {
    if (this.trainerName === undefined) return;
    this.trainers.delete(this.trainerName);
    this.useMass(DEFAULT_TRAINER_MASS);
    this.requestSend();
    this.emit();
  }

  /** With a trainer connected and no ride on. Returns false when it cannot start. */
  startTrainerTest(kind: TestKind): boolean {
    const t = this.trainer;
    const s = this.recorder.status;
    if (!t || this.status.trainer !== 'connected' || this.trainerName === undefined) return false;
    if (s === 'running' || s === 'paused') return false;
    if (this.calibration?.running || this.trainerTest?.running) return false;
    let was = false;
    const test: TrainerTest = new TrainerTest(kind, {
      trainerMass: this.settings.trainerMass,
      name: this.trainerName,
      reportedMaxPct: t.inclinationRange.maxPct,
      send: (gradientPct) => {
        const enc = encodeSimulation({
          windSpeed: 0,
          gradientPct,
          crr: BIKES.normal.crr,
          cw: 0,
        });
        this.lastSim = enc;
        this.log(`trainer test → ${JSON.stringify(enc)}`, false);
        return t.setSimulation(enc);
      },
      read: () => ({ power: this.state.snapshot().power, speed: this.state.realSpeed() }),
      onChange: () => {
        if (was !== test.running) {
          was = test.running;
          keepScreenOn(was);
          if (was) this.record(`trainer test ${kind} started`);
          else {
            this.logTest(describeTest(test));
            // the app's own gradient again
            this.requestSend();
          }
        }
        this.emit();
      },
    });
    this.trainerTest = test;
    this.state.bailOut = 0;
    this.limited = false;
    test.start();
    return true;
  }

  /** Keep what the test measured in the profile of the tested trainer */
  saveTrainerTest(): void {
    const test = this.trainerTest;
    if (!test?.hasResult) return;
    const profile = this.trainers.update(test.name, {
      testedAt: Date.now(),
      ...(test.mass?.ok ? { trainerMass: test.mass.mass } : {}),
      ...(test.maxGradient ? { maxGradient: test.maxGradient } : {}),
    });
    if (test.name === this.trainerName) this.useMass(profile.trainerMass);
    this.logTest(`Trainer test saved to the profile of ${test.name}`);
    this.trainerTest = undefined;
    this.requestSend();
    this.emit();
  }

  /** Leave the test; nothing changes */
  closeTrainerTest(): void {
    this.trainerTest?.cancel();
    this.trainerTest = undefined;
    this.emit();
  }

  updateSettings(s: Settings): void {
    // The mode changes the physics, so it waits for the end of the ride
    if (this.recorder.status === 'running' || this.recorder.status === 'paused') {
      s = { ...s, gearing: this.settings.gearing };
    }
    // the trainer mass belongs to the trainer's profile: a copy of the settings made before the
    // trainer connected must not overwrite it
    s = { ...s, trainerMass: this.settings.trainerMass };
    if (s.gearing !== this.settings.gearing) this.state.bailOut = 0;
    // a new choice of gear table replaces the one made for this ride
    if (s.gearPreset !== this.settings.gearPreset) {
      this.state.preset = undefined;
      delete this.recorder.ride?.gearPreset;
    }
    this.settings = s;
    this.state.settings = s;
    saveSettings(s);
    this.applyZone();
    this.requestSend();
    this.emit();
  }

  // ---- climbs (FR-11) ----

  /** A route steers the gradient: the keys change the difficulty instead (FR-11.7) */
  get routeActive(): boolean {
    return !!this.route && !this.routeComplete;
  }

  private get routeRunning(): boolean {
    const s = this.recorder.status;
    return !!this.route && !!this.recorder.ride?.route && (s === 'running' || s === 'paused');
  }

  /** Select or clear the route for the next ride. Not possible during a ride (FR-11.4). */
  selectRoute(route?: Route, id?: string): void {
    if (this.recorder.status === 'running' || this.recorder.status === 'paused') return;
    this.dropRace();
    this.field = undefined;
    this.state.preset = undefined;
    this.state.bike = 'normal';
    this.dropZone();
    if (this.workout) {
      this.clearWorkout();
      this.requestSend();
    }
    this.route = route;
    this.routeId = route ? id : undefined;
    this.routeComplete = false;
    this.routeMessage = false;
    this.emit();
  }

  changeDifficulty(steps: number): void {
    const v = clampDifficulty(this.difficulty + steps * DIFFICULTY_STEP);
    if (v === this.difficulty) return;
    this.difficulty = v;
    // a calibration race starts at 100 % and leaves the rider's preference alone, as does the
    // difficulty of a zone ride with physical gears (FR-39.4)
    if (!this.ownDifficulty) saveDifficulty(v);
    const ride = this.recorder.ride;
    if (ride?.route && this.routeRunning) {
      ride.route.difficulty = v;
      if (v < 100) ride.route.eased = true;
      this.recorder.save();
    }
    this.emit(); // the gradient follows at the next second
  }

  dismissRouteMessage(): void {
    this.routeMessage = false;
    this.emit();
  }

  /** The wind against the rider where they are on the route, m/s; 0 off a route (FR-24) */
  get headwind(): number {
    const r = this.route;
    if (!r || !this.routeRunning || this.routeComplete || this.calibration?.running) return 0;
    if (this.recorder.ride?.route?.passing) return 0;
    return headwindAt(r, this.routePosition);
  }

  /**
   * Where the rider is on the route: the ridden distance, plus what a skip jumped over and the road
   * of the neutral zones. In a zone it is already beyond it; `shownPosition` runs through it.
   */
  get routePosition(): number {
    return this.state.distance + roadNotRidden(this.recorder.ride?.route);
  }

  /** The neutral zone being passed, and the seconds of it gone */
  private get passing(): { pass: NeutralPass; elapsed: number } | undefined {
    const rr = this.recorder.ride?.route;
    const pass = this.routeRunning && rr?.passing ? rr.passes?.at(-1) : undefined;
    if (!pass) return undefined;
    const elapsed = Math.min(pass.seconds, Math.max(0, (Date.now() - pass.t) / 1000));
    return { pass, elapsed };
  }

  /**
   * Where the marker is shown (FR-33.2). Through a neutral zone it runs, or with `still`, for
   * reduced motion, it stays at the entry and jumps at the end.
   */
  shownPosition(still = false): number {
    const p = this.passing;
    if (!p) return this.routePosition;
    const { from, to, seconds } = p.pass;
    return still ? from : from + (to - from) * (p.elapsed / seconds);
  }

  /** The neutral zone the rider is in, with its countdown, or the one 200 m ahead (FR-33.2) */
  get neutralNow(): { left: number } | { ahead: number } | undefined {
    const p = this.passing;
    if (p) return { left: Math.ceil(p.pass.seconds - p.elapsed) };
    const r = this.route;
    if (!r || !this.routeRunning || this.routeComplete) return undefined;
    const d = this.routePosition;
    const next = neutralZones(r).find((z) => z.from > d);
    return next && next.from - d <= WARN_M ? { ahead: next.from - d } : undefined;
  }

  /** After a ridden second: has the rider run into a neutral zone? (FR-33.2) */
  private enterZone(now: number): void {
    const r = this.route;
    const ride = this.recorder.ride;
    const rr = ride?.route;
    if (!r || !ride || !rr || this.routeComplete || rr.passing) return;
    const x = this.routePosition;
    const zone = zoneAt(neutralZones(r), x);
    if (!zone || rr.passes?.some((p) => p.to === zone.to)) return;
    const from = jumpFrom(zone, x);
    (rr.passes ??= []).push({
      from,
      to: zone.to,
      over: x - from,
      seconds: zone.seconds,
      t: now,
      speed: this.state.modelSpeed,
      at: ride.samples.length,
      rise: elevationAt(r, zone.to) - elevationAt(r, from),
    });
    rr.passing = true;
    this.recorder.save();
  }

  /** A gradient change lies ahead: skip does something */
  get canSkipRoute(): boolean {
    const r = this.route;
    return (
      !!r &&
      this.routeRunning &&
      !this.routeComplete &&
      !this.recorder.ride?.route?.passing &&
      nextSectionStart(r, this.routePosition) !== undefined
    );
  }

  /** Jump to the next gradient change. Nothing is recorded for the gap: the ride's distance stays continuous. */
  private skipRoute(): void {
    const r = this.route;
    const rr = this.recorder.ride?.route;
    if (!r || !rr || !this.routeRunning || this.routeComplete || rr.passing) return;
    const here = this.routePosition;
    const to = nextSectionStart(r, here);
    if (to === undefined) return;
    if (this.opts.fillSkips && this.recorder.ride?.samples.length) {
      const ride = this.recorder.ride;
      if (rr.race) rr.race.skipped = true;
      const last = ride.samples.at(-1) as Sample;
      const v = Math.max(last.speed ?? 0, 3);
      const n = Math.ceil((to - here) / v);
      this.recorder.inject(
        Array.from({ length: n }, (_, i) => {
          const d = here + v * (i + 1);
          return {
            ...last,
            t: last.t + 1000 * (i + 1),
            speed: v,
            distance: last.distance + v * (i + 1),
            gradient: baseGradient(r, Math.min(d, r.length - 1), this.difficulty),
            altitude: elevationAt(r, d),
            ...coordsAt(r, d),
          };
        }),
      );
      this.syncRoute();
      this.emit();
      return;
    }
    rr.skipped = (rr.skipped ?? 0) + (to - here);
    (rr.gaps ??= []).push({
      from: here,
      to,
      at: this.recorder.ride!.samples.length,
      rise: elevationAt(r, to) - elevationAt(r, here),
    });
    this.recorder.save();
    if (this.recorder.status === 'running') this.syncRoute();
    this.emit();
  }

  /** Once per second: the base gradient from the profile at the ride's distance (FR-11.6). */
  private syncRoute(): void {
    const r = this.route;
    if (!r || !this.routeRunning || this.recorder.status !== 'running') return;
    if (this.routeComplete) return;
    const d = this.routePosition;
    let g: number;
    if (this.recorder.ride?.route?.passing) {
      g = 0; // a flat road while a neutral zone passes
    } else if (d >= r.length) {
      this.routeComplete = true;
      this.routeMessage = true;
      g = 0;
    } else {
      g = baseGradient(r, d, this.difficulty);
    }
    if (g !== this.state.gradient) {
      this.state.gradient = g;
      this.requestSend();
    }
  }

  // ---- route races (FR-25) ----

  /** The clock, the trace, and the finish, once a second */
  private followRace(now: number, step?: { from: number; seconds: number }): void {
    const ride = this.recorder.ride;
    const r = this.route;
    const rr = ride?.route;
    const race = rr?.race;
    if (!ride || !r || !race) return;
    const name = this.status.trainer === 'connected' ? this.trainer?.deviceName : undefined;
    if (name && race.seconds === undefined && !race.trainers.includes(name)) {
      race.trainers.push(name);
    }
    if (this.calibration?.running && race.seconds === undefined) race.calibrated = true;
    let finished = false;
    if (step) {
      const live = this.state.snapshot();
      finished = advanceRace(race, {
        now,
        from: step.from + roadNotRidden(rr),
        to: this.routePosition,
        seconds: step.seconds,
        length: finishOf(r),
        power: live.power,
        heartRate: live.heartRate,
      });
    }
    // the clock stands still while a neutral zone passes
    const pass = rr.passing ? rr.passes?.at(-1) : undefined;
    const inZone = pass ? Math.min(pass.seconds, Math.max(0, (now - pass.t) / 1000)) : 0;
    this.raceSeconds = sinceStart(race, now) - (race.seconds === undefined ? inZone : 0);
    this.placeRivals();
    if (!finished) return this.watchCalibration(ride);
    race.setup = setupOf(this.settings.riderMass, this.state.bike);
    if (race.limit !== undefined) this.coolDown();
    // a race by time has no time to put in a table
    else if (!ruledOut(rr)) this.saveTime(ride, entryOf(race, ride));
    // after this tick, so that the sample of the finish is in
    if (ride.calibration) queueMicrotask(() => this.judgeRace(ride));
    if (ride.scored) queueMicrotask(() => this.judgeScore(ride));
  }

  /** The time of a calibration race is up: a flat road, and its result (FR-38.4) */
  private coolDown(): void {
    this.routeComplete = true;
    this.routeMessage = true;
    this.state.gradient = 0;
    this.requestSend();
    // the finish is kept at once, so that a reload cannot ride it again
    queueMicrotask(() => this.recorder.save());
  }

  /** A calibration race that can no longer count says so at once (FR-38.3) */
  private watchCalibration(ride: Ride): void {
    const cal = ride.calibration;
    if (!cal || cal.result || ride.route?.race?.seconds !== undefined) return;
    const why = voided(ride);
    if (!why) return;
    cal.result = { why };
    this.record(`calibration race (${cal.kind}): ${JSON.stringify(cal.result)}`);
    this.recorder.save();
    this.emit();
  }

  /** The calibration race chosen or ridden; undefined for any other ride */
  get calibrationRace(): RaceKind | undefined {
    if (this.race) return this.race.kind === 'scored' ? undefined : this.race.kind;
    return this.routeRunning ? this.recorder.ride?.calibration?.kind : undefined;
  }

  /** Stop the race that is on, and choose it again (FR-38.3) */
  async restartRace(): Promise<void> {
    const cal = this.recorder.ride?.calibration;
    const route = this.route;
    if (!cal || !route) return;
    const { kind, course, targetW } = cal;
    await this.stop();
    this.closePostRide();
    this.selectRace({ kind, route, course, ...(targetW !== undefined ? { targetW } : {}) });
  }

  // ---- scored races (FR-29) ----

  /** The par ride for the ability the ride started with, on the normal bike (FR-34.3) */
  private parFor(ride: Ride, route: Route): Par | undefined {
    const a = ride.ability;
    if (!a) return undefined;
    const body = bodyOf(ride.route?.race?.setup?.riderMass ?? this.settings.riderMass);
    return parOf(route, { cp: a.cp, wprime: a.wprimeKj }, body);
  }

  /** Par on a course for an ability, on the normal bike */
  parOn(route: Route, ability: { cp: number; wprime: number }): Par {
    return parOf(route, ability, bodyOf(this.settings.riderMass));
  }

  /** Par on a course as a Start now would set it, and the ability it is for */
  parNow(route: Route): { par: Par; state: RideAbility['state'] } | undefined {
    const a = this.rideAbility(Date.now());
    if (!a) return undefined;
    const body = bodyOf(this.settings.riderMass);
    const par = parOf(route, { cp: a.cp, wprime: a.wprimeKj }, body);
    return { par, state: a.state };
  }

  /** The score of a finished race, its place on the board, and the effort it was (FR-29.3) */
  private judgeScore(ride: Ride): void {
    const scored = ride.scored;
    const rr = ride.route;
    const route = this.route;
    if (!scored || scored.result || !rr?.race) return;
    const why = whyNotCounted(rr);
    if (why || !route) {
      scored.result = { why: why ?? 'The route of the ride is not known.' };
      return this.scoreSettled(ride);
    }
    const { setup, trace, course } = rr.race;
    const seconds = rr.race.seconds!;
    const effort = raceEffort(ride);
    const result: NonNullable<RideScored['result']> = { seconds };
    scored.result = result;
    // with a neutral zone in it, a race is not one effort of its own length (FR-33.4)
    const whole = !neutralZones(route).length;
    if (effort && whole && !brokenEffort(ride) && seconds >= MIN_SHORT_S) result.effort = effort;
    const par = this.parFor(ride, route);
    const a = ride.ability;
    if (!par || !a || !setup) return this.scoreSettled(ride);
    result.par = par.seconds;
    // of the bike ridden, or a well-chosen bike would look like a stronger rider (FR-34.5)
    const equivalent = equivalentPower(route, seconds, bodyOf(setup.riderMass, setup.bike));
    const share = shareOf(equivalent, { cp: a.cp, wprime: a.wprimeKj }, seconds);
    const unofficial = unofficialOf(a.state, share);
    if (unofficial) result.unofficial = unofficial;
    // stronger than thought: the power the model gives for this time raises, not only the average
    if (unofficial === 'far' && result.effort) {
      result.effort = {
        ...result.effort,
        watts: Math.max(result.effort.watts, Math.round(equivalent)),
      };
    }
    const entry: BoardEntry = {
      id: ride.id,
      course,
      route: scored.course,
      name: route.name,
      date: ride.startedAt,
      seconds,
      par: par.seconds,
      score: scoreOf(seconds, par.seconds),
      equivalent: Math.round(equivalent),
      share,
      ...(effort ? { power: effort.watts } : {}),
      model: SPEED_MODEL_VERSION,
      parVersion: PAR_VERSION,
      cp: a.cp,
      wprimeKj: a.wprimeKj,
      ...(unofficial ? { unofficial } : {}),
      ...setup,
      trace: [...trace],
      recording: recordingOf(ride)!,
      step: par.step,
      length: par.length,
      parTimes: par.times,
    };
    this.noteFieldPlace(ride);
    const earlier = this.raceSaving;
    this.raceSaving = (async () => {
      await earlier;
      try {
        const same = (await this.boards.all()).filter((e) => e.course === course);
        result.place = placeOf(same, entry);
        await this.boards.add(entry);
      } catch (e) {
        this.setError('other', `The race could not be saved to your efforts: ${message(e)}`);
      }
      this.boardRev++;
      this.scoreSettled(ride);
    })();
  }

  private scoreSettled(ride: Ride): void {
    this.record(`race: ${JSON.stringify(ride.scored?.result)}`);
    if (this.recorder.ride === ride && this.recorder.status !== 'stopped') this.recorder.save();
    this.emit();
  }

  /** Par, your best score on the course, and the field: at Start and after a reload */
  private async loadGhosts(ride: Ride): Promise<void> {
    const scored = ride.scored;
    const race = ride.route?.race;
    const route = this.route;
    if (!scored || !race || !route) return this.loadGhost(ride);
    const par = this.parFor(ride, route);
    this.par = par;
    this.emit();
    if (!par) return;
    if (this.field) this.joinField();
    else this.restoreField(ride, scored.course, race.course);
    try {
      const same = (await this.boards.all()).filter((e) => e.course === race.course);
      if (this.recorder.ride !== ride) return;
      const entry = scored.bestGhost
        ? same.find((e) => e.id === scored.bestGhost)
        : bestOf(same.filter((e) => e.date < ride.startedAt));
      if (!entry) return;
      scored.bestGhost = entry.id;
      const line = onYourPar(entry, par, finishOf(route));
      if (line) this.localBest = { score: entry.score, line };
      this.emit();
    } catch (e) {
      this.log(`your best ghost could not be loaded: ${message(e)}`);
    }
  }

  // ---- rival ghosts (FR-37) ----

  private get fieldStore(): Storage {
    return this.opts.fieldStorage ?? localStorage;
  }

  /** Fetch the field of a course. Nothing waits for it: it joins when it arrives. */
  private loadField(courseId: string, course: string): void {
    const source = this.fieldSource;
    if (!source?.signedIn()) return;
    const field: Field = { course, status: 'loading', rows: [], rides: [] };
    this.field = field;
    void source.field(courseId, course).then(
      (rows) => this.takeField(field, rows),
      (e: unknown) => {
        if (this.field !== field) return;
        field.status = 'failed';
        this.log(`the other riders could not be loaded: ${message(e)}`);
        this.emit();
      },
    );
  }

  private async takeField(field: Field, rows: FieldRow[]): Promise<void> {
    const rides = await readField(rows);
    // another race was chosen, or the ride has ended
    if (this.field !== field) return;
    Object.assign(field, { status: 'ready', rows, rides });
    this.joinField();
    this.emit();
  }

  /** After a reload: the field the ride had, or one fetched now if none had arrived */
  private restoreField(ride: Ride, courseId: string, course: string): void {
    let kept: { ride: string; rows: FieldRow[] } | undefined;
    try {
      kept = JSON.parse(this.fieldStore.getItem(FIELD_KEY) ?? 'null') ?? undefined;
    } catch {
      // unreadable: fetch it again
    }
    if (kept?.ride !== ride.id) return this.loadField(courseId, course);
    const field: Field = { course, status: 'loading', rows: [], rides: [] };
    this.field = field;
    void this.takeField(field, kept.rows);
  }

  /** The field and the ride are both there: place their ghosts on your par, and keep it */
  private joinField(): void {
    const ride = this.recorder.ride;
    const route = this.route;
    const par = this.par;
    const field = this.field;
    const status = this.recorder.status;
    if (status !== 'running' && status !== 'paused') return;
    if (!ride?.scored || !route || !par || field?.status !== 'ready') return;
    if (field.course !== ride.route?.race?.course) return;
    const finish = finishOf(route);
    const rivals: Rival[] = [];
    let best: { score: number; line: Timeline } | undefined;
    for (const r of field.rides) {
      const line = onYourPar(r, par, finish);
      if (!line) continue;
      if (r.mine) best = { score: r.score, line };
      else rivals.push({ name: r.name, line });
    }
    this.rivals = { rivals, ...(best ? { best } : {}) };
    try {
      this.fieldStore.setItem(FIELD_KEY, JSON.stringify({ ride: ride.id, rows: field.rows }));
    } catch (e) {
      this.log(`the other riders could not be kept for a reload: ${message(e)}`);
    }
    this.placeRivals();
    this.noteFieldPlace(ride);
  }

  /** Who is next ahead and behind, and your place; once a second */
  private placeRivals(): void {
    const route = this.route;
    const race = this.recorder.ride?.route?.race;
    if (!this.rivals || !route || !race) return;
    const done = race.seconds;
    const x = done === undefined ? Math.min(this.routePosition, route.length) : finishOf(route);
    this.standing = standingAt(
      this.rivals.rivals,
      done ?? this.raceSeconds,
      x,
      done === undefined ? this.standing : undefined,
    );
  }

  /** The place among the riders of the field goes with the result of a race that counts */
  private noteFieldPlace(ride: Ride): void {
    const result = ride.scored?.result;
    if (!result || result.why || result.par === undefined) return;
    if (!this.rivals || !this.standing || this.recorder.ride !== ride) return;
    result.fieldPlace = this.standing.place;
    result.fieldSize = this.standing.of;
  }

  /** The field leaves with the ride */
  private dropField(): void {
    this.field = undefined;
    this.rivals = undefined;
    this.standing = undefined;
    this.fieldStore.removeItem(FIELD_KEY);
  }

  /** What the ready screen says about the other riders */
  get fieldState(): { status: Field['status']; riders: number } | undefined {
    const f = this.field;
    return f && { status: f.status, riders: f.rides.filter((r) => !r.mine).length };
  }

  /** The score of your best upload of the chosen course, once the field is there */
  get uploadedBest(): { seconds: number; score: number } | undefined {
    return this.field?.rides.find((r) => r.mine);
  }

  /** The ghosts of the scored race that is on, and your place */
  get raceNow(): RaceNow | undefined {
    const r = this.route;
    const rr = this.routeRunning ? this.recorder.ride?.route : undefined;
    if (!r || !rr?.race || !this.recorder.ride?.scored) return undefined;
    if (!this.par || !this.settings.ghost || ruledOut(rr)) return undefined;
    const t = this.raceSeconds;
    const time = rr.race.seconds ?? t;
    const here = Math.min(this.routePosition, finishOf(r));
    const against = (line: Timeline): GhostNow => ({
      position: parPositionAt(line, t),
      gap: time - timeAt(line, here),
    });
    const s = this.settings;
    const now: RaceNow = {};
    if (s.parGhost) now.par = against(this.par);
    // the better of the best in this browser and the best upload
    const [best] = [this.localBest, this.rivals?.best]
      .filter((b) => b !== undefined)
      .sort((a, b) => a.score - b.score);
    if (s.yourGhost && best) now.best = against(best.line);
    if (this.field) now.field = this.field.status;
    const standing = this.standing;
    if (!standing || !this.rivals) return now;
    now.place = standing.place;
    now.of = standing.of;
    const rival = (name: string | undefined) => {
      const found = this.rivals!.rivals.find((v) => v.name === name);
      return found ? { name: found.name, ...against(found.line) } : null;
    };
    if (s.aheadGhost) {
      now.ahead = rival(standing.next);
      now.further = standing.then.flatMap((name) => rival(name) ?? []);
    }
    if (s.behindGhost) now.behind = rival(standing.last);
    return now;
  }

  async deleteRace(id: string): Promise<void> {
    try {
      await this.boards.delete(id);
    } catch (e) {
      this.setError('other', `The race could not be deleted: ${message(e)}`);
    }
    this.boardRev++;
    this.emit();
  }

  // ---- calibration races (FR-28) ----

  get warmingUp(): boolean {
    return this.race?.warmupEnds !== undefined;
  }

  /** Seconds of warm-up left */
  get warmupLeft(): number {
    const end = this.race?.warmupEnds;
    return end === undefined ? 0 : Math.max(0, Math.ceil((end - Date.now()) / 1000));
  }

  /** Choose a calibration race: it opens with a warm-up on a flat road (FR-28.13) */
  selectRace(race: PendingRace & { route: Route }): void {
    if (this.recorder.status === 'running' || this.recorder.status === 'paused') return;
    const { route, ...pending } = race;
    this.selectRoute(route, pending.course);
    this.state.reset();
    this.race = { ...pending, warmupEnds: Date.now() + WARMUP_S * 1000 };
    this.warmupTimer = setTimeout(() => this.endWarmup(), WARMUP_S * 1000);
    keepScreenOn(true);
    this.requestSend();
    // fetched now, so that it is there before Start
    if (race.kind === 'scored' && this.parNow(route)) this.loadField(race.course, courseOf(route));
    this.emit();
  }

  /** At the end of the warm-up, or on skipping it: ready, and only Start begins the race */
  endWarmup(): void {
    clearTimeout(this.warmupTimer);
    if (!this.race) return;
    delete this.race.warmupEnds;
    this.emit();
  }

  private dropRace(): void {
    clearTimeout(this.warmupTimer);
    if (!this.race) return;
    this.race = undefined;
    keepScreenOn(false);
  }

  /** Does the race count, and what follows from it; said once, at the finish or at Stop */
  private judgeRace(ride: Ride): void {
    const cal = ride.calibration;
    if (!cal || cal.result) return;
    const why = whyNotCalibrated(ride);
    const effort = raceEffort(ride);
    const metres = effort && ride.route?.race?.trace.at(-1);
    const result: NonNullable<RideCalibration['result']> = {
      ...effort,
      ...(metres !== undefined ? { metres } : {}),
      ...(why ? { why } : {}),
    };
    if (!why && effort) {
      Object.assign(
        result,
        this.profile.addCalibration(
          cal.kind,
          { ...effort, at: new Date(ride.startedAt).toISOString(), course: cal.course },
          rideName(ride),
        ),
      );
      // a race is a ride: its efforts raise the ability at once, so the result is the final one
      this.profile.recordRide(
        ride.samples.map((s) => s.power),
        ride.startedAt,
        [],
        rideName(ride),
      );
      if (result.now !== undefined) result.now = this.profile.threshold;
    }
    cal.result = result;
    const record = calibrationRecordOf(ride);
    if (record) this.keepCalibration(record);
    this.record(`calibration race (${cal.kind}): ${JSON.stringify(result)}`);
    if (this.recorder.ride === ride && this.recorder.status !== 'stopped') this.recorder.save();
    this.emit();
  }

  private keepCalibration(record: CalibrationRecord): void {
    const earlier = this.raceSaving;
    this.raceSaving = (async () => {
      await earlier;
      try {
        await this.boards.keepCalibration(record);
      } catch (e) {
        this.log(`the race recording could not be kept: ${message(e)}`);
      }
    })();
  }

  /** The ability as the ride starts with it (FR-28.10) */
  private rideAbility(now: number): RideAbility | undefined {
    const a = this.profile.profile.ability;
    const state = stateOf(a, now);
    if (!a || state === 'none') return undefined;
    const v = valuesAt(a, now);
    return { cp: Math.round(v.cp), wprimeKj: Math.round(v.wprime * 10) / 10, state };
  }

  /** Put a finished time in the table. A failure is reported and never disturbs the ride. */
  private saveTime(ride: Ride, entry: RaceEntry): void {
    // the finish is kept at once, so that a reload cannot ride it again
    queueMicrotask(() => this.recorder.save());
    this.raceSaving = (async () => {
      try {
        const rank = rankOf(await this.races.list(entry.course), entry);
        await this.races.add(entry);
        if (ride.route?.race) ride.route.race.rank = rank;
        if (this.recorder.ride === ride && this.recorder.status !== 'stopped') this.recorder.save();
      } catch (e) {
        this.setError('other', `The route time could not be saved: ${message(e)}`);
      }
      this.racesRev++;
      this.emit();
    })();
  }

  /** Read the ghost of the ride that is on: at Start the fastest time, after a reload the same one */
  private async loadGhost(ride: Ride): Promise<void> {
    const race = ride.route?.race;
    // a race by time has no times to ride against, and a zone ride is not against the clock
    if (!race || ride.calibration || ride.zoneRide) return;
    const resumed = race.ghost;
    try {
      const { ranked } = rankEntries(await this.races.list(race.course));
      if (this.recorder.ride !== ride) return;
      this.ghost = resumed
        ? ranked.find((e) => e.id === resumed)
        : // never the ride's own time, and not one added after its start
          ranked.find((e) => e.date < ride.startedAt);
      if (this.ghost) race.ghost = this.ghost.id;
      this.emit();
    } catch (e) {
      this.log(`ghost could not be loaded: ${message(e)}`);
    }
  }

  /** Why the ghost of this ride left, when it did */
  get ghostLeft(): string | undefined {
    const rr = this.routeRunning ? this.recorder.ride?.route : undefined;
    return this.settings.ghost && (this.ghost || this.par) && rr ? ruledOut(rr) : undefined;
  }

  /** The ghost of a route ride that is on: your fastest time (FR-25.6) */
  get ghostNow(): GhostNow | undefined {
    const r = this.route;
    const rr = this.routeRunning ? this.recorder.ride?.route : undefined;
    const ghost = this.ghost;
    if (!r || !ghost || !rr?.race || this.recorder.ride?.scored) return undefined;
    if (!this.settings.ghost || ruledOut(rr)) return undefined;
    const t = this.raceSeconds;
    const time = rr.race.seconds ?? t;
    const here = Math.min(this.routePosition, r.length);
    return {
      position: ghostPosition(ghost, t, r.length),
      gap: ghostGap(ghost, time, here, r.length),
    };
  }

  async deleteTime(id: string): Promise<void> {
    try {
      await this.races.delete(id);
    } catch (e) {
      this.setError('other', `The time could not be deleted: ${message(e)}`);
    }
    this.racesRev++;
    this.emit();
  }

  // ---- structured workouts (FR-10) ----

  get workoutRunning(): boolean {
    const s = this.recorder.status;
    return !!this.workout && !!this.recorder.ride?.workout && (s === 'running' || s === 'paused');
  }

  get currentStep(): Step | undefined {
    const pos = this.position;
    return this.workoutRunning && pos && !pos.complete ? this.workout?.steps[pos.index] : undefined;
  }

  /** The target power of the current step as the workout plans it */
  private get plannedTarget(): number | undefined {
    const step = this.currentStep;
    const pos = this.position;
    if (!step || !pos) return undefined;
    return targetAt(step, this.recorder.timerSeconds - (pos.starts[pos.index] ?? 0));
  }

  /** The rider may change the target of this ERG step. Tests and efforts are ridden as planned. */
  get canNudge(): boolean {
    const s = this.currentStep;
    return this.ergActive && !!s && !s.ftpEstimate && !s.cpEffort;
  }

  /** The rider's change of the current step's target, watts */
  get nudgeWatts(): number {
    return this.canNudge && this.nudge.index === this.position?.index ? this.nudge.watts : 0;
  }

  /** Target power of the current step, with the rider's change; shown and recorded (FR-10.10) */
  get currentTarget(): number | undefined {
    const t = this.plannedTarget;
    return t === undefined || !this.nudgeWatts ? t : Math.max(MIN_TARGET_W, t + this.nudgeWatts);
  }

  /** What the trainer is asked to hold: the target, eased in from a standstill */
  get ergTarget(): number | undefined {
    const t = this.currentTarget;
    if (t === undefined) return undefined;
    return Math.round(this.softStart ? Math.min(t, this.softCeiling) : t);
  }

  /** The soft start is still holding the power below the target */
  get softStarting(): boolean {
    const t = this.currentTarget;
    return this.ergActive && t !== undefined && this.softCeiling < t;
  }

  /** Follow the rider's cadence for the soft start of ERG */
  private updateSoft(): void {
    const now = Date.now();
    const gap = (now - this.softAt) / 1000;
    this.softAt = now;
    if (gap > 3) {
      // a pause, or the first look: start again
      this.softCeiling = SOFT_START_W;
      this.slowSeconds = Infinity;
    }
    const dt = Math.min(2, gap);
    const cadence = this.state.snapshot(now).cadence;
    if (cadence !== undefined && cadence >= SOFT_MIN_RPM) {
      this.slowSeconds = 0;
      this.softCeiling += SOFT_RAMP_W_PER_S * dt;
    } else {
      this.slowSeconds += dt;
      if (this.slowSeconds >= SOFT_HOLD_S) this.softCeiling = SOFT_START_W;
    }
  }

  /** Harder (+1) or easier (-1) target power in an ERG step */
  nudgeTarget(delta: 1 | -1): void {
    const pos = this.position;
    if (!this.canNudge || !pos) return;
    const planned = this.plannedTarget ?? 0;
    const was = this.nudgeWatts;
    const next = Math.max(MIN_TARGET_W - planned, was + delta * NUDGE_W);
    if (next === was) return;
    this.nudge = { index: pos.index, watts: next };
    this.requestSend();
    this.emit();
  }

  /** Can the trainer hold a target power? False once it has refused or does not support it. */
  get ergAvailable(): boolean {
    return !this.ergRejected && this.trainer?.supportsTargetPower !== false;
  }

  /** The trainer is holding a target power: shift and gradient keys do nothing (FR-10.6) */
  get ergActive(): boolean {
    const s = this.currentStep;
    return !!s && s.control === 'erg' && this.ergAvailable;
  }

  /** Select or clear the workout for the next ride. Not possible during a ride (FR-10.3). */
  selectWorkout(
    resolved?: ResolvedWorkout,
    values: ParamValues = {},
    id?: string,
    origin?: 'link',
  ): void {
    if (this.recorder.status === 'running' || this.recorder.status === 'paused') return;
    this.dropRace();
    this.state.preset = undefined;
    this.state.bike = 'normal';
    this.dropZone();
    this.route = undefined;
    this.routeId = undefined;
    this.routeComplete = false;
    this.routeMessage = false;
    this.workout = resolved && {
      ...(id ? { id } : {}),
      ...(origin ? { origin } : {}),
      resolved,
      values,
      steps: expandWorkout(resolved),
    };
    this.position = this.workout && positionAt(this.workout.steps, 0, []);
    this.workoutComplete = false;
    this.ftpResult = undefined;
    this.emit();
  }

  /** Ends the current step and starts the next at once (FR-10.5). */
  skip(): void {
    if (this.warmingUp) return this.endWarmup();
    if (this.routeRunning) return this.skipRoute();
    const ride = this.recorder.ride;
    const step = this.currentStep;
    if (!step || !ride?.workout) return;
    const pos = this.position;
    const left = pos ? (pos.starts[pos.index] ?? 0) + step.seconds - this.recorder.timerSeconds : 0;
    if (this.opts.fillSkips && pos && left > 0) {
      const last = ride.samples.at(-1);
      const live = this.state.snapshot();
      const base = {
        power: last?.power ?? live.power ?? 150,
        cadence: last?.cadence ?? live.cadence ?? 90,
        heartRate: last?.heartRate ?? live.heartRate,
        speed: last?.speed ?? live.speed ?? 6,
        gear: this.state.gear,
      };
      const t0 = last?.t ?? Math.round(Date.now() / 1000) * 1000;
      const start = pos.starts[pos.index] ?? 0;
      const filled: Sample[] = [];
      for (let i = 0; i < left; i++) {
        const target = targetAt(step, this.recorder.timerSeconds + i - start);
        filled.push({
          ...base,
          ...(target !== undefined ? { power: target, target } : {}),
          t: t0 + 1000 * (i + 1),
          distance: this.state.distance + base.speed * (i + 1),
          gradient: step.gradient !== undefined ? step.gradient / 100 : this.state.gradient,
        });
      }
      this.recorder.inject(filled);
      this.syncWorkout();
      this.emit();
      return;
    }
    ride.workout.skips.push(this.recorder.timerSeconds);
    this.recorder.save();
    this.syncWorkout();
    this.emit();
  }

  /** "Keep my current value" or "Close": nothing is stored */
  dismissFtpResult(): void {
    this.ftpResult = undefined;
    this.emit();
  }

  /** "Set as my threshold power" (FR-13.12); not offered for a measured one (FR-28) */
  acceptFtpResult(): void {
    const r = this.ftpResult;
    // a test effort stores itself and offers nothing here
    if (r?.estimate !== undefined) {
      this.profile.enter(r.estimate, 'tested');
    }
    this.ftpResult = undefined;
    this.emit();
  }

  acceptThresholdOffer(): void {
    if (this.thresholdOffer !== undefined) this.profile.enter(this.thresholdOffer, 'estimated');
    this.thresholdOffer = undefined;
    this.emit();
  }

  dismissThresholdOffer(): void {
    this.thresholdOffer = undefined;
    this.emit();
  }

  dismissWorkoutComplete(): void {
    this.workoutComplete = false;
    this.emit();
  }

  /** Follow the ride timer: on a step change, send the new control command (FR-10.4). */
  private syncWorkout(): void {
    const w = this.workout;
    const rw = this.recorder.ride?.workout;
    if (!w || !rw || !this.workoutRunning) return;
    const prev = this.position;
    this.updateSoft();
    const pos = positionAt(w.steps, this.recorder.timerSeconds, rw.skips);
    this.position = pos;
    // no bail-out gears in ERG
    if (this.ergActive) this.state.bailOut = 0;
    const from = prev && !prev.complete ? prev.index : pos.index;
    if (prev && prev.index === pos.index) {
      // A ramp or the soft start moves the target: send again when the whole watts changed (FR-13.5)
      if (this.ergActive && this.ergTarget !== this.lastErgTarget) this.requestSend();
      return;
    }

    // Steps that ended since the last look: FTP result card (FR-10.13)
    for (let i = from; i < Math.min(pos.index, w.steps.length); i++) {
      const step = w.steps[i] as Step;
      if (step.ftpEstimate || step.cpEffort) {
        this.ftpResult = this.measureStep(step, pos.starts[i]!, pos.starts[i + 1]!);
        this.logTest(describeEffort(this.ftpResult));
        const ride = this.recorder.ride;
        if (ride) {
          const { cp, ...stored } = this.ftpResult;
          (ride.ftpResults ??= []).push({
            ...stored,
            ...(cp?.effort ? { cpWatts: cp.effort.watts } : {}),
          });
        }
      }
    }
    if (pos.complete) {
      this.workoutComplete = true;
    } else {
      const step = w.steps[pos.index] as Step;
      if (step.control === 'sim' || !this.ergAvailable) {
        if (step.gradient !== undefined) {
          const g = Math.min(GRADIENT_MAX, Math.max(GRADIENT_MIN, step.gradient / 100));
          this.state.gradient = Math.round(g / GRADIENT_STEP) * GRADIENT_STEP;
        }
      }
    }
    // Entering a step sends its command; through the queue, so at most 4 per second
    this.requestSend();
  }

  private measureStep(step: Step, from: number, to: number): FtpResult {
    const readings = (this.recorder.ride?.samples.slice(from, to) ?? []).map((s) => s.power);
    const power = new Stat();
    readings.forEach((p) => power.add(p));
    const seconds = to - from;
    const full = seconds >= step.seconds;
    const base = {
      name: step.name,
      seconds,
      plannedSeconds: step.seconds,
      avg: power.avg,
      max: power.max,
    };
    if (step.cpEffort) {
      const problem = checkEffort(readings, step.seconds, seconds);
      const today = isoDate(Date.now());
      const sameDay = this.profile.profile.efforts.some((e) => isoDate(e.at) === today);
      const avg = averagePower(readings);
      let effort: CpEffort | undefined;
      if (!problem && avg !== undefined) {
        effort = this.profile.addEffort({
          seconds: step.seconds,
          watts: Math.round(avg),
          at: new Date().toISOString(),
          source: 'ride',
        });
      }
      return { kind: 'cp', ...base, cp: { effort, problem, sameDay } };
    }
    if (step.kind === 'ramp') {
      const r = rampEstimate(readings, seconds);
      return { kind: 'ramp', ...base, best60: r.best60, estimate: r.estimate };
    }
    return {
      kind: 'ftp',
      ...base,
      estimate: full && power.avg !== undefined ? Math.round(power.avg * 0.95) : undefined,
    };
  }

  /** Average and maximum power of the current step so far, for max-effort steps (FR-10.9) */
  stepStats(): { avg?: number; max?: number } {
    const pos = this.position;
    const from = pos?.starts[pos.index];
    if (!this.currentStep || from === undefined) return {};
    const power = new Stat();
    for (const s of this.recorder.ride?.samples.slice(from) ?? []) power.add(s.power);
    return { avg: power.avg, max: power.max };
  }

  private clearWorkout(): void {
    this.workout = undefined;
    this.position = undefined;
    this.workoutComplete = false;
    this.notice = undefined;
    this.ergRejected = false;
  }

  // ---- history graphs (FR-9) ----

  /**
   * Once per second. Records a point from the same snapshot the tiles use while a device is
   * connected, independent of recording. A pause records nothing, so it shows as a gap.
   */
  private sampleHistory(now = Date.now()): void {
    const connected = this.status.trainer === 'connected' || this.status.strap === 'connected';
    const live =
      connected && this.recorder.status !== 'paused' ? this.state.snapshot(now) : undefined;
    this.graphHistory.tick(now, live);
  }

  /** Once per second: does the last minute of climbing fit the mass in the settings? */
  private checkMass(): void {
    const r = this.recorder;
    const live = this.state.snapshot();
    const speed = this.state.gearSpeed();
    // In ERG the power is the trainer's choice and says nothing about the road
    if (
      r.status !== 'running' ||
      r.autoPaused ||
      this.ergActive ||
      this.calibration?.running ||
      r.ride?.route?.passing ||
      live.power === undefined ||
      // the gear speed, never the modelled one: see MassSample
      speed === undefined
    ) {
      this.massCheck.reset();
      return;
    }
    this.massCheck.add({
      power: live.power,
      speed,
      gradient: live.gradient,
      headwind: this.headwind,
    });
    const bike = BIKES[this.state.bike];
    const estimate = this.massCheck.estimate(bike);
    const set = this.settings.riderMass + bike.massKg;
    const now = Date.now();
    if (estimate === undefined || !massWayOff(estimate, set)) return;
    if (now - this.massWarnedAt < MASS_WARN_EVERY_MS) return;
    this.massWarnedAt = now;
    const kg = Math.max(0, Math.round(estimate));
    const text = `Resistance looks wrong: your last ${WINDOW_S} s fit a rider and bike of ${kg} kg, but your weight and the bike make ${set} kg.${this.routeRunning ? ' Your route time is not affected.' : ''}`;
    this.massWarning = { id: now, text };
    this.record(text);
    this.emit();
  }

  // ---- recording (FR-6) ----

  toggleRecording(): void {
    if (this.trainerTest?.running) return;
    const r = this.recorder;
    if (r.status === 'running') r.pause();
    else if (r.status === 'paused') r.resume();
    else if (!this.warmingUp) {
      const gear = this.state.gear;
      this.state.reset();
      this.softCeiling = SOFT_START_W;
      this.slowSeconds = Infinity;
      this.softAt = Date.now();
      this.nudge = { index: -1, watts: 0 };
      this.recovered = undefined;
      this.ergRejected = false;
      this.notice = undefined;
      this.ftpResult = undefined;
      this.workoutComplete = false;
      this.thresholdOffer = undefined;
      this.postRide = undefined;
      this.rise = undefined;
      this.celebration = undefined;
      this.sprint = undefined;
      const now = Date.now();
      const race = this.race;
      // the gear found in the warm-up stays for the race
      if (race) {
        this.state.gear = gear;
        this.difficulty = 100;
      }
      this.dropRace();
      // the gear is set at Start and stays (FR-34.6)
      if (this.state.oneGear && this.route) this.setOneGear(this.route, race?.kind === 'scored');
      const w = this.workout;
      if (w?.id) this.opts.library?.markRidden(w.id);
      if (this.route && this.routeId) this.opts.routes?.markRidden(this.routeId);
      const rideWorkout: RideWorkout | undefined = w && {
        resolved: w.resolved,
        values: w.values,
        skips: [],
        ...(w.origin ? { origin: w.origin } : {}),
      };
      this.position = undefined;
      this.routeComplete = false;
      this.routeMessage = false;
      let zoneRide: RideZoneRide | undefined;
      const plan =
        this.route && this.zone !== undefined
          ? this.zonePlan(this.route, this.zone, this.state.bike)
          : undefined;
      // set up with what is known now; a difficulty changed by the rider since stays
      this.state.zoneTable = plan?.virtual?.table;
      if (plan) {
        const v = plan.virtual;
        if (v) this.state.gear = v.gear;
        zoneRide = {
          ...plan.target,
          ...(v ? { table: [...v.table] } : {}),
          ...(v?.ownTable ? { ownTable: true as const } : {}),
        };
      }
      const rideRoute: RideRoute | undefined = this.route && {
        file: toRouteFile(this.route),
        difficulty: this.difficulty,
        ...(this.difficulty < 100 ? { eased: true } : {}),
        race: newRace(
          courseOf(this.route),
          now,
          race && race.kind !== 'scored' ? CALIBRATION_COURSES[race.kind].seconds : undefined,
        ),
      };
      const extra: Pick<
        Ride,
        | 'ability'
        | 'standing'
        | 'calibration'
        | 'scored'
        | 'gearPreset'
        | 'bike'
        | 'omaRatio'
        | 'zoneRide'
      > = {
        bike: this.state.bike,
        zoneRide,
        ...(this.state.oneGear ? { omaRatio: this.state.omaRatio } : {}),
        ability: this.rideAbility(now),
        standing: this.profile.standing(now),
        gearPreset: this.state.preset,
        ...(race?.kind === 'scored' && { scored: { course: race.course } }),
        ...(race &&
          race.kind !== 'scored' && {
            calibration: {
              kind: race.kind,
              course: race.course,
              ...(race.targetW !== undefined ? { targetW: race.targetW } : {}),
            },
          }),
      };
      this.ghost = undefined;
      this.par = undefined;
      this.localBest = undefined;
      this.rivals = undefined;
      this.standing = undefined;
      this.fieldStore.removeItem(FIELD_KEY);
      this.raceSeconds = 0;
      if (rideRoute) this.state.startModel(() => this.headwind);
      r.start(now, rideWorkout, rideRoute, extra);
      this.zone = undefined;
      if (r.ride) void this.loadGhosts(r.ride);
      keepScreenOn(true);
      this.requestSend();
    }
    this.emit();
  }

  /** Caller has already asked for confirmation. */
  async stop(): Promise<Ride | undefined> {
    await this.raceSaving; // the rank goes into the ride that is saved now
    // a race that did not get to the end says so; the result is saved with the ride
    const on = this.recorder.status === 'running' || this.recorder.status === 'paused';
    if (on && this.recorder.ride?.calibration) this.judgeRace(this.recorder.ride);
    if (on && this.recorder.ride?.scored) {
      this.judgeScore(this.recorder.ride);
      await this.raceSaving;
    }
    // test efforts of this ride may complete a measurement; still "riding" for the UI
    if (on) this.profile.measureFromTests();
    const ride = await this.recorder.stop();
    this.state.endModel();
    this.state.bailOut = 0;
    this.state.preset = undefined;
    this.state.bike = 'normal';
    keepScreenOn(false);
    if (this.workout) {
      this.clearWorkout();
      this.requestSend(); // leave target-power mode
    }
    this.route = undefined;
    this.routeComplete = false;
    this.routeMessage = false;
    this.dropField();
    this.dropZone();
    if (isRace(ride) || ride?.zoneRide) this.difficulty = loadDifficulty();
    if (ride) {
      this.raiseAbility(ride);
      this.celebrate(ride);
      this.postRide = ride;
      void Promise.resolve(this.opts.onRideSaved?.(ride)).catch(() => undefined);
    }
    this.emit();
    return ride;
  }

  /**
   * After every ride: its efforts raise the ability (FR-28.3). With none set yet, the best 20 min
   * suggest one (FR-13.11).
   */
  private raiseAbility(ride: Ride): void {
    const power = ride.samples.map((s) => s.power);
    const was = this.profile.threshold;
    // a race in one piece is an effort of its own length (FR-29.4)
    const effort = ride.scored?.result?.effort;
    this.profile.recordRide(
      power,
      ride.startedAt,
      effort ? [{ ...effort, raises: effort.seconds < 300 ? 'wprime' : 'cp' }] : [],
      rideName(ride),
    );
    const now = this.profile.threshold;
    if (was !== undefined && now !== undefined && now > was) {
      this.rise = { rideId: ride.id, was, now };
    }
    if (now === undefined && !ride.ftpResults?.some((f) => f.kind !== 'cp')) {
      this.thresholdOffer = thresholdOfferFromRide(power);
    }
  }

  /** What the ride changed, from where the rider stood at Start to where they stand now */
  private celebrate(ride: Ride): void {
    if (!ride.standing) return;
    const after = this.profile.standing();
    const occasion = occasionOf(ride.standing, after);
    if (!occasion) return;
    // for the card of the ride, whether it grew alone or along with the threshold power
    const grown =
      occasion.kind === 'sprint' ? occasion : 'sprint' in occasion ? occasion.sprint : undefined;
    if (grown) this.sprint = { rideId: ride.id, was: grown.was, now: grown.now };
    if (occasion.kind === 'sprint') return;
    const a = ride.ability;
    this.celebration = {
      ...occasion,
      rideId: ride.id,
      date: ride.startedAt,
      ...(a && { before: { cp: a.cp, wprime: a.wprimeKj } }),
      far: ride.scored?.result?.unofficial === 'far' && after.state === 'measured',
    };
  }

  /** **Continue**: on to the result of the ride */
  closeCelebration(): void {
    this.celebration = undefined;
    this.emit();
  }

  closePostRide(): void {
    this.postRide = undefined;
    this.emit();
  }

  /** Build the .fit file for a ride and download it (FR-7). */
  exportRide(ride: Ride): void {
    try {
      this.opts.download?.(ride, this.settings);
    } catch (e) {
      this.setError('other', `Export failed: ${message(e)}`);
      this.emit();
    }
  }

  /** Everything of the rider in this browser, as it is once any race being saved is in */
  async makeBackup(): Promise<Backup> {
    await this.raceSaving;
    return makeBackup({ store: this.opts.store, races: this.races, boards: this.boards });
  }

  /** The app has to be reloaded afterwards */
  async restoreBackup(backup: Backup, options?: { replace?: boolean }): Promise<void> {
    await this.raceSaving;
    const stores = { store: this.opts.store, races: this.races, boards: this.boards };
    await restoreBackup(backup, stores, options);
    this.racesRev++;
    this.boardRev++;
  }

  history(): Promise<Ride[]> {
    return this.opts.store.listHistory();
  }

  /**
   * From the history only: the coach folder, race times, and the profile stay (FR-27.5). The
   * recording of a calibration race goes with its ride, as nothing else shows it.
   */
  async deleteRide(id: string): Promise<void> {
    await this.opts.store.deleteFromHistory(id);
    await this.boards.deleteCalibration(id).catch((e: unknown) => this.log(message(e)));
    // there may be one upload fewer
    this.boardRev++;
    this.emit();
  }

  /** The races, test efforts, and other rides that can be uploaded to the server (FR-30.5) */
  async localRaces(): Promise<LocalRace[]> {
    await this.raceSaving;
    const history = await this.history();
    const tests = testsOf(this.profile.profile.efforts, history);
    const races = localRaces(await this.boards.all(), await this.boards.calibrations(), tests);
    return withRides(races, history);
  }

  /** Adds the recordings of races from before they were kept, while their rides are still there */
  private async keepRecordings(): Promise<void> {
    try {
      const rides = await this.opts.store.listHistory();
      for (const entry of await this.boards.all()) {
        if (entry.recording) continue;
        const ride = rides.find((r) => r.id === entry.id);
        const recording = ride && recordingOf(ride);
        if (recording) await this.boards.add({ ...entry, recording });
      }
      const kept = new Set((await this.boards.calibrations()).map((r) => r.id));
      for (const ride of rides) {
        const record = !kept.has(ride.id) && calibrationRecordOf(ride);
        if (record) await this.boards.keepCalibration(record);
      }
    } catch (e) {
      this.log(`earlier race recordings could not be kept: ${message(e)}`);
    }
  }

  resumeRecovered(): void {
    if (!this.recovered) return;
    const rw = this.recovered.workout;
    if (rw) {
      // Rebuilt from the saved resolved workout; the parameters are not asked again (FR-10.12)
      this.workout = {
        resolved: rw.resolved,
        values: rw.values,
        steps: expandWorkout(rw.resolved),
        ...(rw.origin ? { origin: rw.origin } : {}),
      };
      this.position = undefined;
    }
    const rr = this.recovered.route;
    if (rr) {
      // The route and difficulty come from the saved ride; the position follows from the distance (FR-11.11)
      const parsed = routeFromFile(rr.file);
      if (parsed.ok) {
        this.route = parsed.value.route;
        this.routeId = undefined;
        this.difficulty = clampDifficulty(rr.difficulty);
        const zonedReal = !!this.recovered.zoneRide && this.recovered.gearing === 'physical';
        if (!isRace(this.recovered) && !zonedReal) saveDifficulty(this.difficulty);
        const last = (this.recovered.samples.at(-1)?.distance ?? 0) + roadNotRidden(rr);
        const timeUp = rr.race?.limit !== undefined && rr.race.seconds !== undefined;
        this.routeComplete = timeUp || (!rr.passing && last >= this.route.length);
        this.routeMessage = false;
        this.state.startModel(() => this.headwind);
        this.state.bike = this.recovered.bike ?? LEGACY_BIKE;
        this.state.omaRatio = this.recovered.omaRatio ?? this.state.omaRatio;
        this.ghost = undefined;
        this.par = undefined;
        this.localBest = undefined;
        this.field = undefined;
        this.rivals = undefined;
        this.standing = undefined;
        const race = rr.race;
        this.raceSeconds = race ? sinceStart(race, Date.now()) : 0;
      } else {
        this.setError('other', `Route of the ride could not be restored: ${parsed.error}`);
      }
    }
    this.state.preset = this.recovered.gearPreset;
    this.state.zoneTable = this.recovered.zoneRide?.table;
    this.recorder.resumeRecovered(this.recovered);
    void this.loadGhosts(this.recovered);
    this.graphHistory.seed(this.recovered.samples, Date.now());
    this.recovered = undefined;
    keepScreenOn(true);
    this.requestSend();
    this.emit();
  }

  async discardRecovered(): Promise<void> {
    this.recovered = undefined;
    this.dropField();
    await this.opts.store.clearInProgress();
    this.emit();
  }

  // ---- devices (FR-1) ----

  async connect(device: Device): Promise<void> {
    this.touched[device]++;
    await this.open(device);
  }

  /** Connects the devices of last time, without a chooser. Anything that fails stays quiet. */
  async restoreDevices(): Promise<void> {
    await Promise.all(
      (['trainer', 'strap'] as const).map((d) =>
        this.restore(d).catch((e) => this.log(`${d} restore failed: ${message(e)}`)),
      ),
    );
  }

  private async restore(device: DeviceKind): Promise<void> {
    const id = this.opts.remembered?.get(device);
    if (!id) return;
    const create = {
      trainer: this.opts.createTrainer,
      strap: this.opts.createStrap,
    }[device];
    const before = this.touched[device];
    const link = await create();
    if (!(await link.restore?.(id)) || this.touched[device] !== before) return;
    await this.open(device, link);
  }

  private async open(device: Device, restored?: TrainerLink | StrapLink): Promise<void> {
    this.errors[device] = undefined;
    if (device === 'trainer') this.errors.command = undefined;
    this.userDisconnected[device] = false;
    this.setStatus(device, 'connecting');
    this.attempting[device] = true;
    try {
      if (device === 'trainer') {
        this.trainer = (restored as TrainerLink) ?? (await this.opts.createTrainer());
        this.watch(device, this.trainer);
        this.unsubs.trainer?.push(this.trainer.onData((d) => this.state.updateBike(d)));
        const off = this.trainer.onLog?.((line) => this.log(line));
        if (off) this.unsubs.trainer?.push(off);
        await this.trainer.connect();
      } else if (device === 'shifter') {
        if (!this.opts.createShifter) throw new Error('No shifter support');
        this.shifter = await this.opts.createShifter();
        this.watch(device, this.shifter);
        this.unsubs.shifter?.push(this.shifter.onShift((d) => this.shift(d)));
        await this.shifter.connect();
      } else {
        this.strap = (restored as StrapLink) ?? (await this.opts.createStrap());
        this.watch(device, this.strap);
        const off = this.strap.onLog?.((line) => this.log(`strap: ${line}`));
        if (off) this.unsubs.strap?.push(off);
        this.unsubs.strap?.push(this.strap.onData((b) => this.state.updateHeartRate(b)));
        await this.strap.connect();
      }
      if (device !== 'shifter') {
        const id = (device === 'trainer' ? this.trainer : this.strap)?.deviceId;
        if (id) this.opts.remembered?.set(device, id);
      }
    } catch (e) {
      this.userDisconnected[device] = true;
      clearTimeout(this.retry[device]);
      this.setStatus(device, 'disconnected');
      if (restored) {
        // the rider did not ask, so a device that is switched off is no error
        this.log(`${device} restore failed: ${message(e)}`);
      } else if (isChooserCancelled(e)) {
        // Closing the device chooser is not an error; keep it out of the UI.
        console.info(`${device}: device chooser cancelled`);
      } else {
        this.setError(device, explainConnectError(e, device, this.link(device)?.deviceName));
        this.log(`${device} connect failed: ${message(e)}`);
      }
      this.emit();
    } finally {
      this.attempting[device] = false;
    }
  }

  disconnect(device: Device): void {
    this.touched[device]++;
    // a device the rider disconnects is not connected again at the next start
    if (device !== 'shifter') this.opts.remembered?.set(device, undefined);
    this.userDisconnected[device] = true;
    this.errors[device] = undefined;
    clearTimeout(this.retry[device]);
    this.link(device)?.disconnect();
    this.setStatus(device, 'disconnected');
  }

  private link(device: Device): Link | undefined {
    return device === 'trainer' ? this.trainer : device === 'strap' ? this.strap : this.shifter;
  }

  private watch(device: Device, link: TrainerLink | StrapLink | ShifterLink): void {
    this.unsubs[device]?.forEach((u) => u());
    this.unsubs[device] = [
      link.onStatus((s) => {
        if (s === 'connected') {
          if (device === 'trainer') this.applyTrainer();
          this.setStatus(device, 'connected');
          // FR-1.5: take control again and resend the current settings
          if (device === 'trainer') this.requestSend(true);
          return;
        }
        // the test cannot go on without the trainer
        if (device === 'trainer' && this.trainerTest?.running) this.trainerTest.cancel();
        if (s === 'disconnected' && !this.userDisconnected[device] && !this.attempting[device]) {
          // the shifter waits for the rider's click: a port reopened by itself could stay silent
          if (device === 'shifter') this.setStatus(device, 'disconnected');
          else this.scheduleReconnect(device, 0);
        }
      }),
    ];
  }

  private scheduleReconnect(device: Device, attempt: number): void {
    this.setStatus(device, 'reconnecting');
    const delay = attempt < BACKOFF_S.length ? (BACKOFF_S[attempt] as number) : BACKOFF_LONG_S;
    this.reconnect(`${device}: retry ${attempt + 1} in ${delay} s`);
    this.retry[device] = setTimeout(async () => {
      if (this.userDisconnected[device]) return;
      this.attempting[device] = true;
      try {
        await this.link(device)?.connect();
        this.reconnect(`${device}: reconnected`);
        this.errors[device] = undefined;
      } catch (e) {
        this.reconnect(`${device}: failed (${message(e)})`);
        if (attempt >= 1) {
          // From the second failure on, tell the rider instead of only showing "reconnecting"
          const link = this.link(device);
          this.errors[device] =
            `Still trying to reconnect (attempt ${attempt + 1}). ${explainConnectError(e, device, link?.deviceName)}`;
        }
        this.scheduleReconnect(device, attempt + 1);
      } finally {
        this.attempting[device] = false;
      }
    }, delay * 1000);
    this.emit();
  }

  private setStatus(device: Device, s: ConnectionStatus): void {
    if (this.status[device] !== s) this.record(`${device} ${s}`);
    this.status[device] = s;
    this.emit();
  }

  // ---- trainer commands (FR-2.3 to FR-2.5) ----

  /** Mark settings as changed; sends now if allowed, otherwise merges into one later send. */
  private requestSend(force = false): void {
    this.dirty = true;
    if (force) this.lastSentAt = 0;
    void this.pump();
  }

  private async pump(): Promise<void> {
    const t = this.trainer;
    if (this.inFlight || !this.dirty || !t || this.status.trainer !== 'connected') return;
    // the test ride sets the gradient itself
    if (this.trainerTest?.running) return;
    const wait = this.lastSentAt + MIN_SEND_INTERVAL_MS - Date.now();
    if (wait > 0) {
      this.sendTimer ??= setTimeout(() => {
        this.sendTimer = undefined;
        void this.pump();
      }, wait);
      return;
    }
    this.dirty = false;
    this.inFlight = true;
    this.lastSentAt = Date.now();
    const target = this.ergActive ? this.ergTarget : undefined;
    if (target !== undefined && t.setTargetPower) {
      this.lastErgTarget = target;
      await this.sendTarget(t, target);
      return;
    }
    const { params, limited, wantedPct } = simulationParams({
      settings: this.settings,
      gear: this.state.gear,
      table: this.state.table,
      bike: this.state.bike,
      bailOut: this.state.bailOut,
      baseGradient: this.state.gradient,
      realSpeedMps: this.state.realSpeed(),
      headwindMps: this.headwind,
      range: this.range,
    });
    const enc = encodeSimulation(params);
    // at the edge of the range it may come and go with every command: record once a minute
    if (limited !== this.limitRecorded && Date.now() - this.limitRecordedAt >= 60_000) {
      this.limitRecorded = limited;
      this.limitRecordedAt = Date.now();
      const range = this.range;
      this.record(
        limited
          ? `resistance limited: wanted ${wantedPct.toFixed(1)} %, sent ${params.gradientPct.toFixed(1)} % (trainer range ${range.minPct} to ${range.maxPct} %)`
          : 'resistance no longer limited',
      );
    }
    this.limited = limited;
    this.lastSim = enc;
    // the command changes every second with the speed: the session log gets it on a change of
    // gear, gradient, or settings only
    const gear = this.state.bailOut ? `B${this.state.bailOut}` : this.state.gear;
    const cause = JSON.stringify([gear, this.state.gradient, this.settings]);
    this.log(`gear ${gear} → ${JSON.stringify(enc)}`, cause !== this.lastSendCause);
    this.lastSendCause = cause;
    try {
      await t.setSimulation(enc);
    } catch (e) {
      this.log(`FAILED: ${message(e)}`);
      this.setError('command', `Trainer command failed: ${message(e)}`);
    } finally {
      this.inFlight = false;
      this.emit();
      void this.pump();
    }
  }

  /** ERG: Set Target Power, limited to the trainer's range (FR-10.6, FR-10.8). */
  private async sendTarget(t: TrainerLink, watts: number): Promise<void> {
    const range = t.powerRange;
    const w =
      range && range.max > range.min ? Math.min(range.max, Math.max(range.min, watts)) : watts;
    this.log(`target ${w} W`);
    try {
      await t.setTargetPower?.(w);
    } catch (e) {
      if (e instanceof ControlError) {
        // The trainer refuses: ride the ERG steps as gear-and-gradient steps from here on
        this.log(`target power rejected: ${message(e)}`);
        this.ergRejected = true;
        this.notice =
          this.settings.gearing === 'physical'
            ? 'The trainer did not accept a target power. ERG steps now run as gradient steps: shift on your bike to reach the target shown.'
            : 'The trainer did not accept a target power. ERG steps now run as gear-and-gradient steps: shift to reach the target shown.';
        this.dirty = true;
      } else {
        this.log(`FAILED: ${message(e)}`);
        this.setError('command', `Trainer command failed: ${message(e)}`);
      }
    } finally {
      this.inFlight = false;
      this.emit();
      void this.pump();
    }
  }

  private log(line: string, keep = true): void {
    this.commandLog.push(`${time()} ${line}`);
    if (this.commandLog.length > 50) this.commandLog.shift();
    if (keep) this.record(line, false);
  }

  private reconnect(line: string): void {
    this.reconnectLog.push(`${time()} ${line}`);
    this.record(line);
  }

  /** Something notable that is not an error, for the session log in the coach folder */
  logEvent(line: string): void {
    this.record(line);
  }

  private setError(slot: ErrorSlot, text: string): void {
    this.errors[slot] = text;
    this.record(`ERROR [${slot}] ${text}`);
  }

  /** Add to the session log; connection events and errors also queue a write to the coach folder */
  private record(line: string, notable = true): void {
    this.sessionLog.push(`${new Date().toISOString()} ${line}`);
    if (this.sessionLog.length > 1000) this.sessionLog.shift();
    if (!notable || !this.opts.onDiagnostics) return;
    clearTimeout(this.diagTimer);
    this.diagTimer = setTimeout(() => this.flushDiagnostics(), 1000);
  }

  /** Write the session log now, e.g. when a ride ends */
  flushDiagnostics(): void {
    clearTimeout(this.diagTimer);
    const snapshot: DiagnosticsSnapshot = {
      startedAt: this.sessionStart,
      userAgent: typeof navigator === 'undefined' ? 'unknown' : navigator.userAgent,
      status: this.status,
      deviceNames: { trainer: this.trainer?.deviceName, strap: this.strap?.deviceName },
      errors: this.errors,
      lines: this.sessionLog,
    };
    void Promise.resolve(
      this.opts.onDiagnostics?.(buildDiagnostics(snapshot), this.sessionStart),
    ).catch(() => undefined);
  }

  private emit(): void {
    this.listeners.forEach((cb) => cb());
  }
}

/** A wrong resistance stays wrong: remind, do not nag */
const MASS_WARN_EVERY_MS = 5 * 60_000;

const time = () => new Date().toLocaleTimeString();

function describeTest(test: TrainerTest): string {
  const name = test.kind === 'mass' ? 'Trainer mass test' : 'Highest gradient test';
  const head = `${name} (${test.name}):`;
  if (test.phase === 'cancelled') return `${head} stopped, no result`;
  const mass = test.mass;
  if (mass) {
    return mass.ok
      ? `${head} ${mass.mass} kg, R² ${mass.r2.toFixed(3)}`
      : `${head} refused. ${mass.reason}`;
  }
  const max = test.maxGradient;
  return max ? `${head} ${max.atLeast ? 'at least ' : ''}${max.pct} %` : `${head} no result`;
}

function describeEffort(r: FtpResult): string {
  const name = { ftp: '20 min effort', ramp: 'Ramp test', cp: 'Test effort' }[r.kind];
  const watts = (v: number | undefined) => (v === undefined ? '–' : `${Math.round(v)} W`);
  return (
    `${name} “${r.name}”: ${r.seconds} of ${r.plannedSeconds} s, average ${watts(r.avg)}, maximum ${watts(r.max)}` +
    (r.best60 === undefined ? '' : `, best minute ${watts(r.best60)}`) +
    (r.estimate === undefined ? '' : `, estimated threshold power ${watts(r.estimate)}`) +
    (r.cp?.problem ? `. Not stored: ${r.cp.problem}` : '')
  );
}
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Stands in for localStorage when the caller brings no profile (tests) */
function memoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}
