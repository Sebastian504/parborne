/**
 * Delete all data in this browser (FR-36.5). The click only leaves a note for this tab and reloads:
 * the next page load deletes before the app starts, so that nothing of the app can write the data
 * back. Other open tabs leave the app first.
 */
import type { TabChannel } from './coachLink';
import { BOARD_DB, MOCK_BOARD_DB } from './boardStore';
import { MOCK_RACE_DB, RACE_DB } from './raceStore';
import { COACH_DB } from './coachSync';
import { MOCK_RIDE_DB, RIDE_DB } from './storage';

export const DATABASES = [
  RIDE_DB,
  MOCK_RIDE_DB,
  RACE_DB,
  MOCK_RACE_DB,
  BOARD_DB,
  MOCK_BOARD_DB,
  COACH_DB,
];
/** In sessionStorage, so that no link can ask for a deletion */
export const WIPE_KEY = 'parborne-wipe';
/** How long other tabs get to answer, and to leave */
const WAIT_MS = 500;

const typeOf = (m: unknown) => (m as { t?: unknown } | null)?.t;

/** A tab running the app says whether it rides, and leaves when another deletes the data */
export function acceptWipe(channel: TabChannel, riding: () => boolean, leave: () => void) {
  return channel.subscribe((m) => {
    if (typeOf(m) === 'riding?' && riding()) channel.post({ t: 'riding' });
    // never during a ride
    else if (typeOf(m) === 'wipe' && !riding()) leave();
  });
}

/** Whether another tab has a ride running or paused */
export function rideElsewhere(channel: TabChannel, waitMs = WAIT_MS): Promise<boolean> {
  return new Promise((resolve) => {
    const off = channel.subscribe((m) => {
      if (typeOf(m) !== 'riding') return;
      clearTimeout(timer);
      off();
      resolve(true);
    });
    const timer = setTimeout(() => {
      off();
      resolve(false);
    }, waitMs);
    channel.post({ t: 'riding?' });
  });
}

export interface WipeDeps {
  channel?: TabChannel;
  factory?: IDBFactory;
  local?: Pick<Storage, 'clear'>;
  /** Another tab still holds the data open */
  blocked?: () => void;
  waitMs?: number;
}

export async function wipe(deps: WipeDeps = {}): Promise<void> {
  const factory = deps.factory ?? indexedDB;
  deps.channel?.post({ t: 'wipe' });
  await new Promise((res) => setTimeout(res, deps.waitMs ?? WAIT_MS));
  for (const name of DATABASES) {
    await new Promise<void>((res, rej) => {
      const gone = factory.deleteDatabase(name);
      gone.onsuccess = () => res();
      gone.onerror = () => rej(gone.error);
      // it goes on by itself once the other tab is closed
      gone.onblocked = () => deps.blocked?.();
    });
  }
  // last: a tab on its way out may still have written here
  (deps.local ?? localStorage).clear();
}
