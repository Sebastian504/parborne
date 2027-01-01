import type { Standing } from './progress';
import type { BikeId } from './bikes';
import type { FieldSize } from './fieldLayout';
import { defaultFields, type FieldPref } from './fields';
import type { BikeCassette, Chainrings, GearPreset } from './gearing';
import type { RouteFile } from './route';
import type { ParamValues, ResolvedWorkout } from './workout';
import { DEFAULT_ZONES, type RideZones, type ZoneBounds } from './zones';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

/** Fields are undefined when the device sent no value (never invented). */
export interface BikeData {
  speedMps?: number;
  cadenceRpm?: number;
  powerW?: number;
}

export interface Sample {
  /** Unix ms, wall clock */
  t: number;
  power?: number;
  cadence?: number;
  heartRate?: number;
  /** Virtual speed, m/s */
  speed?: number;
  /** Virtual distance, m */
  distance: number;
  gear: number;
  /** Bail-out step, 1 to 3, while one was engaged (FR-32.7) */
  bailOut?: number;
  gradient: number;
  /** Target power in effect, if the workout step had one (FR-10.10) */
  target?: number;
  /** Recorded in a neutral zone: it adds no distance and counts in no average (FR-33.6) */
  neutral?: true;
  /** Route: altitude (m) and position at the ride's distance (FR-11.9) */
  altitude?: number;
  lat?: number;
  lon?: number;
}

/** Virtual gears shifted by the app, or the bike's own gears (physical-gears PRD) */
export type Gearing = 'virtual' | 'physical';

export const HISTORY_WINDOWS_MIN = [1, 3, 5, 10] as const;
export type HistoryWindowMin = (typeof HISTORY_WINDOWS_MIN)[number];

export interface Settings {
  gearing: Gearing;
  chainring: number;
  cog: number;
  riderMass: number;
  trainerMass: number;
  gearPreset: GearPreset;
  autoPause: boolean;
  /** Ghosts at all: your fastest time on a route (FR-25.6), or those of a scored race */
  ghost: boolean;
  /** The ghosts of a scored race, each by itself (FR-37.4) */
  aheadGhost: boolean;
  behindGhost: boolean;
  yourGhost: boolean;
  parGhost: boolean;
  /** Map tiles behind a route (FR-20.6) */
  mapBackground: boolean;
  /** Window of the tile history graphs in minutes (FR-9.3) */
  historyWindowMin: HistoryWindowMin;
  /** The ride fields, in the rider's order (FR-21.7) */
  fields: FieldPref[];
  fieldSize: FieldSize;
  /** Fan, water, towel, food, and power before a ride (FR-32.2) */
  reminders: boolean;
  /** The rider has built the handlebar shifter (FR-12): only then is its button shown */
  parborneShifters: boolean;
  /** Leave out fields that have nothing to show (FR-21.13) */
  hideEmptyFields: boolean;
  /** Entered by the rider; without it there are no heart rate zones (FR-22.2) */
  maxHr?: number;
  zones: ZoneBounds;
  /** The next target on the home screen (FR-35.4) */
  nextTarget: boolean;
  /** The zone of the last zone ride, preselected for the next (FR-39.1) */
  rideZone: number;
  /** The gears of a bike with physical gears (FR-39.5) */
  bikeChainrings: Chainrings;
  bikeCassette: BikeCassette;
}

export const DEFAULT_SETTINGS: Settings = {
  gearing: 'virtual',
  chainring: 34,
  cog: 14,
  riderMass: 75,
  trainerMass: 75,
  gearPreset: 'default',
  autoPause: true,
  reminders: true,
  parborneShifters: false,
  ghost: true,
  aheadGhost: true,
  behindGhost: true,
  yourGhost: true,
  parGhost: true,
  mapBackground: true,
  historyWindowMin: 5,
  fields: defaultFields(),
  fieldSize: 'medium',
  hideEmptyFields: true,
  zones: DEFAULT_ZONES,
  nextTarget: true,
  rideZone: 2,
  bikeChainrings: '50/34',
  bikeCassette: '11-28',
};

export interface TimerEvent {
  /** Unix ms */
  t: number;
  type: 'start' | 'stop';
}

/** A workout ridden: enough to rebuild the position, laps and results (FR-10.10). */
export interface RideWorkout {
  resolved: ResolvedWorkout;
  values: ParamValues;
  /** Timer seconds at which the rider skipped a step */
  skips: number[];
  /** `link`: a custom workout that came in a coach link and is not in the library (FR-16.6) */
  origin?: 'link';
}

/** A route ridden, kept with the ride so it can be recovered and exported alone (FR-11.9) */
export interface RideRoute {
  file: RouteFile;
  /** Percent, in force now */
  difficulty: number;
  /** The difficulty was below 100 % at some time in the ride, even if it was set back */
  eased?: boolean;
  /**
   * Metres of the route skipped with the skip key. The route position is the ridden distance
   * plus this, so the recorded distance has no jump (FR-11).
   */
  skipped?: number;
  /** The skipped stretches */
  gaps?: RouteGap[];
  /** The neutral zones run into (FR-33), in order; their road counts towards the route position */
  passes?: NeutralPass[];
  /** The last of `passes` is still being passed */
  passing?: boolean;
  /** Absent in rides from before route races */
  race?: RaceProgress;
}

/** The race against the clock on a route ride (FR-25), kept with the ride so a reload keeps it */
export interface RaceProgress {
  /** Fingerprint of the route */
  course: string;
  /** Unix ms of the Start, where the race clock begins */
  startedAt: number;
  /** The race time, once the end of the route is crossed */
  seconds?: number;
  /** A race by time (FR-38): the race time it ends at, s. Absent for a race to the finish. */
  limit?: number;
  /** Route position in whole metres for every second of race time */
  trace: number[];
  /** Seconds of neutral zones left out of the race time, up to the finish */
  leftOut?: number;
  /** Bluetooth names of the trainers used */
  trainers: string[];
  /** Power times time and time with power while moving, for the average */
  joules: number;
  powerS: number;
  beats: number;
  heartS: number;
  /** Mock mode: a stretch was filled in instead of ridden */
  skipped?: boolean;
  /** A calibration ride set the gradient during it */
  calibrated?: boolean;
  /** The entry raced as the ghost: the fastest at Start */
  ghost?: string;
  /** The rider, bike, and road values at the finish */
  setup?: { riderMass: number; bike?: BikeId; bikeMass: number; cda: number; crr: number };
  /** The rank at the finish, counting this ride */
  rank?: number;
}

/** A neutral zone run into (FR-33.2) */
export interface NeutralPass {
  /** Route metres: the road from here to `to` adds no distance to the ride */
  from: number;
  to: number;
  /** The fixed time it passes in */
  seconds: number;
  /** How far past `from` the rider was at the last sample before it, m */
  over: number;
  /** Unix ms of the entry, on the wall clock */
  t: number;
  /** The speed it was entered with, which the rider leaves it with, m/s */
  speed: number;
  /** Number of samples recorded before it: the altitude drops between this one and the next */
  at: number;
  /** Altitude at `to` less altitude at `from`, metres. It does not count as descended. */
  rise: number;
}

/** A stretch of a route jumped over with the skip key */
export interface RouteGap {
  /** Route metres */
  from: number;
  to: number;
  /** Number of samples recorded before the skip: the altitude jumps between this and the one before */
  at: number;
  /** Altitude at `to` less altitude at `from`, metres. It does not count as climbed. */
  rise: number;
}

/** Result of a max-effort step that asked for an FTP estimate (FR-10.13), kept with the ride */
export interface RideFtpResult {
  /** Absent in rides from before ramp and CP tests: an FTP effort */
  kind?: 'ftp' | 'ramp' | 'cp';
  name: string;
  seconds: number;
  plannedSeconds: number;
  avg?: number;
  max?: number;
  /** Ramp: the best average over 60 s */
  best60?: number;
  /** FTP effort: 95 % of the average, only for the full length. Ramp: 75 % of the best minute. */
  estimate?: number;
  /** CP effort: the average power that was stored in the series */
  cpWatts?: number;
}

export interface Ride {
  id: string;
  startedAt: number;
  samples: Sample[];
  events: TimerEvent[];
  /** 'stopped' once finished; anything else means it was interrupted */
  status: 'running' | 'paused' | 'stopped';
  endedAt?: number;
  workout?: RideWorkout;
  route?: RideRoute;
  ftpResults?: RideFtpResult[];
  /** The zones in force at Start (FR-22.9); rides from before have none */
  zones?: RideZones;
  /** The ability the ride was started with, which par needs later (FR-28.10) */
  ability?: RideAbility;
  /** Where the rider stood at Start, to tell what the ride changed (FR-35.2) */
  standing?: Standing;
  /** Set for a calibration race (FR-28.6) */
  calibration?: RideCalibration;
  /** Set for a scored race (FR-29) */
  scored?: RideScored;
  /** The gear preset of this ride only, chosen for an easier gearing (FR-32.4) */
  gearPreset?: GearPreset;
  /** The bike ridden (FR-34.9); absent in rides from before bike types */
  bike?: BikeId;
  /** The ratio of the omafiets' one gear, set at Start (FR-34.6) */
  omaRatio?: number;
  /** Only set for physical gears; absent means virtual gears */
  gearing?: 'physical';
  /** Set for a zone ride (FR-39.8) */
  zoneRide?: RideZoneRide;
}

/** A power zone to hold, in watts */
export interface ZoneTarget {
  /** 1 to 5 */
  zone: number;
  /** The first watt of the zone; absent for Z1 */
  low?: number;
  /** The last */
  high: number;
}

export interface RideZoneRide extends ZoneTarget {
  /** Virtual gears: the gear table of the ride */
  table?: number[];
  /** The table was made for this ride, in place of the rider's */
  ownTable?: true;
}

export interface RideAbility {
  /** Critical power, W */
  cp: number;
  wprimeKj: number;
  state: 'entered' | 'measured' | 'provisional';
}

export interface RideScored {
  /** Library id of the course */
  course: string;
  /** The board entry raced as your best ghost */
  bestGhost?: string;
  /** Set at the finish, or at Stop for a race that did not get there */
  result?: {
    /** Why the ride does not count at all; absent when it does */
    why?: string;
    seconds?: number;
    /** Par time, s; absent without a threshold power */
    par?: number;
    /** Your place among the other riders' ghosts and you (FR-37.3), and how many */
    fieldPlace?: number;
    fieldSize?: number;
    /** Why the score does not rank */
    unofficial?: 'entered' | 'provisional' | 'far';
    /** The place on the board it has, or would have had */
    place?: number;
    /** An effort of the race's own length, which raises the ability at Stop (FR-29.4) */
    effort?: { seconds: number; watts: number };
  };
}

export interface RideCalibration {
  kind: 'short' | 'long';
  /** Library id of the course */
  course: string;
  /** The coaching target, W, when there is something to base it on (FR-28.8) */
  targetW?: number;
  /** Set at the finish, or at Stop for a race that did not get there */
  result?: {
    /** Why the race does not count; absent when it does */
    why?: string;
    seconds?: number;
    /** Average over the race time, zeros included */
    watts?: number;
    /** Distance covered in the race time, m */
    metres?: number;
    /** Threshold power after it, and before */
    now?: number;
    was?: number;
    measured?: boolean;
    /** An earlier, stronger effort of this race stands */
    kept?: number;
    /** Why the two races give no measurement */
    problem?: string;
  };
}
