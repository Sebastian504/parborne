/**
 * The "Get ready" checklist of the home screen (FR-31.4, FR-31.6): the four steps, their states,
 * and their actions from stored data, and what is kept about showing it.
 */
import { LONG_WAIT_MS } from './abilityRace';
import type { AbilityState, ValueSource } from './ability';
import type { Calibrations } from './powerProfile';
import type { UploadKind } from './serverCheck';
import type { ConnectionStatus, Gearing } from './types';

export type StepState = 'open' | 'half' | 'done';
export type StepId = 'setup' | 'trainer' | 'power' | 'account';
/** What a click on a step does */
export type StepAction = 'setup' | 'connect' | 'race' | 'account' | 'upload';

export interface GetReadyStep {
  id: StepId;
  title: string;
  state: StepState;
  note: string;
  action?: StepAction;
}

/** A calibration race or test effort on this device, as it could be uploaded */
export interface LocalEffort {
  kind: UploadKind;
  sent: boolean;
  /** A test effort, not a race */
  test: boolean;
}

export interface Facts {
  /** The setup dialog was saved or skipped */
  setupDone: boolean;
  gearing: Gearing;
  riderMass: number;
  /** A trainer has connected at least once */
  trainerSeen: boolean;
  trainer: ConnectionStatus;
  ability: AbilityState;
  /** Threshold power now, W */
  watts?: number;
  source?: ValueSource;
  /** The efforts a measurement can use now */
  calibration: Calibrations;
  /** Absent in a build without a server */
  account?: {
    signedIn: boolean;
    /** The kinds of effort the server is known to have */
    onServer: ReadonlySet<UploadKind>;
    /** Absent while they are still being read */
    local?: readonly LocalEffort[];
  };
  now: number;
  /** A fake trainer: the long race can be ridden at once */
  mock?: boolean;
}

const clockTime = (ms: number) =>
  new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

const TYPED: Record<ValueSource, string> = {
  entered: 'typed in',
  tested: 'from a test',
  estimated: 'estimated',
};

function powerStep(f: Facts): GetReadyStep {
  const step = (state: StepState, note: string): GetReadyStep => ({
    id: 'power',
    title: 'Measure your power',
    state,
    note,
    action: 'race',
  });
  if (f.ability === 'measured') return step('done', `${f.watts} W`);
  const { short, long } = f.calibration;
  if (short && long) return step('half', 'Ride the short race again');
  if (short || long) {
    const from = short && !long && !f.mock ? Date.parse(short.at) + LONG_WAIT_MS : 0;
    return step('half', f.now < from ? `1 of 2, next from ${clockTime(from)}` : '1 of 2 done');
  }
  if (f.ability === 'provisional') return step('half', 'Race both again');
  if (f.ability === 'entered') {
    return step('half', `${f.watts} W ${TYPED[f.source ?? 'entered']}. Race twice to get ranked.`);
  }
  return step('open', '3 and 12 minutes, on 2 days');
}

/** The efforts that are on this device only */
export const toUpload = (local: readonly LocalEffort[]) => local.filter((e) => !e.sent);

function accountStep(f: Facts, account: NonNullable<Facts['account']>): GetReadyStep {
  const step = (state: StepState, note: string, action: StepAction = 'account'): GetReadyStep => ({
    id: 'account',
    title: 'Create an account',
    state,
    note,
    action,
  });
  if (!account.signedIn) {
    return step(
      'open',
      f.ability === 'measured' ? 'Sign up to get on the global boards' : 'For global boards',
    );
  }
  const local = account.local ?? [];
  const there = new Set([...account.onServer, ...local.filter((e) => e.sent).map((e) => e.kind)]);
  // the server ranks a rider once it has both
  const ranked = (kinds: ReadonlySet<UploadKind>) => kinds.has('short') && kinds.has('long');
  if (ranked(there)) return step('done', 'Signed in, and your races are uploaded');
  if (!account.local) return step('half', 'Signed in');
  const pending = toUpload(local);
  if (ranked(new Set([...there, ...pending.map((e) => e.kind)]))) {
    const n = pending.length;
    const what = pending.some((e) => e.test) ? 'effort' : 'race';
    return step('half', `Upload your ${n} ${what}${n === 1 ? '' : 's'} to get ranked`, 'upload');
  }
  return step(
    'half',
    f.ability === 'measured' ? 'Race again to get ranked' : 'Race to get ranked',
    'race',
  );
}

export function checklist(f: Facts): GetReadyStep[] {
  const setup: GetReadyStep = {
    id: 'setup',
    title: 'Set up your bike',
    state: f.setupDone ? 'done' : 'open',
    note: `${f.gearing === 'physical' ? 'Physical' : 'Virtual'} gears, ${f.riderMass} kg`,
    action: 'setup',
  };
  const connecting = f.trainer === 'connecting' || f.trainer === 'reconnecting';
  const trainer: GetReadyStep = {
    id: 'trainer',
    title: 'Connect your trainer',
    state: f.trainerSeen ? 'done' : 'open',
    note: f.trainerSeen ? 'Done' : connecting ? `${f.trainer}…` : '',
    ...(!f.trainerSeen && !connecting ? { action: 'connect' as const } : {}),
  };
  return [setup, trainer, powerStep(f), ...(f.account ? [accountStep(f, f.account)] : [])];
}

export const stepsDone = (steps: readonly GetReadyStep[]): number =>
  steps.filter((s) => s.state === 'done').length;

// ---- what is kept (FR-31.6, FR-31.11) ----

/** Under the app's prefix, so a backup takes it along */
export const GET_READY_KEY = 'trainer-app.getready';

export interface GetReady {
  /** The full box, one line that opens into it, or neither */
  show: 'box' | 'line' | 'hidden';
  /** A trainer has connected at least once */
  trainer?: boolean;
  /** The keyboard help was seen before a first race */
  keys?: boolean;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function saveGetReady(state: GetReady, storage: Store = localStorage): void {
  try {
    storage.setItem(GET_READY_KEY, JSON.stringify(state));
  } catch {
    // it lasts for this visit
  }
}

/**
 * What is kept, decided once: a rider who used the app before this version gets one line instead
 * of the box, and has seen the keyboard help.
 */
export function loadGetReady(usedBefore: boolean, storage: Store = localStorage): GetReady {
  try {
    const v = JSON.parse(storage.getItem(GET_READY_KEY) ?? 'null') as GetReady | null;
    if (v && ['box', 'line', 'hidden'].includes(v.show)) return v;
  } catch {
    // as if nothing was kept
  }
  const state: GetReady = usedBefore ? { show: 'line', keys: true } : { show: 'box' };
  saveGetReady(state, storage);
  return state;
}
