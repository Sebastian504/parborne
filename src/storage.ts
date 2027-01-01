import type { Ride } from './types';

export const RIDE_DB = 'trainer-app';
/** `?mock` on the live app keeps its rides apart */
export const MOCK_RIDE_DB = 'trainer-app-mock';
const IN_PROGRESS = 'in-progress';
const HISTORY = 'history';
export const HISTORY_LIMIT = 30;

/**
 * A ride the limit never removes (FR-31.13): its calibration race or counted threshold test effort
 * may still have to be uploaded.
 */
export const isTestingRide = (ride: Ride): boolean =>
  !!ride.calibration || !!ride.ftpResults?.some((f) => f.kind === 'cp' && f.cpWatts !== undefined);

/** Of rides ordered newest first, those past the limit; testing rides do not count towards it */
export const overLimit = (rides: readonly Ride[]): Ride[] =>
  rides.filter((r) => !isTestingRide(r)).slice(HISTORY_LIMIT);

export interface RideStore {
  saveInProgress(ride: Ride): Promise<void>;
  loadInProgress(): Promise<Ride | undefined>;
  clearInProgress(): Promise<void>;
  /** Adds a finished ride and trims to the newest HISTORY_LIMIT (FR-27.4, FR-31.13). */
  addToHistory(ride: Ride): Promise<void>;
  listHistory(): Promise<Ride[]>;
  deleteFromHistory(id: string): Promise<void>;
}

export class MemoryStore implements RideStore {
  inProgress: Ride | undefined;
  history: Ride[] = [];
  async saveInProgress(ride: Ride) {
    this.inProgress = structuredClone(ride);
  }
  async loadInProgress() {
    return this.inProgress && structuredClone(this.inProgress);
  }
  async clearInProgress() {
    this.inProgress = undefined;
  }
  async addToHistory(ride: Ride) {
    this.history = [structuredClone(ride), ...this.history];
    const gone = new Set(overLimit(this.history));
    this.history = this.history.filter((r) => !gone.has(r));
  }
  async listHistory() {
    return structuredClone(this.history);
  }
  async deleteFromHistory(id: string) {
    this.history = this.history.filter((r) => r.id !== id);
  }
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export class IdbStore implements RideStore {
  private db: Promise<IDBDatabase>;

  constructor(factory: IDBFactory = indexedDB, name = RIDE_DB) {
    this.db = new Promise((res, rej) => {
      const open = factory.open(name, 1);
      open.onupgradeneeded = () => {
        open.result.createObjectStore(IN_PROGRESS);
        open.result.createObjectStore(HISTORY, { keyPath: 'id' });
      };
      open.onsuccess = () => res(open.result);
      open.onerror = () => rej(open.error);
    });
  }

  private async store(name: string, mode: IDBTransactionMode) {
    return (await this.db).transaction(name, mode).objectStore(name);
  }

  async saveInProgress(ride: Ride) {
    await req((await this.store(IN_PROGRESS, 'readwrite')).put(ride, 'current'));
  }
  async loadInProgress() {
    return (await req((await this.store(IN_PROGRESS, 'readonly')).get('current'))) as
      Ride | undefined;
  }
  async clearInProgress() {
    await req((await this.store(IN_PROGRESS, 'readwrite')).delete('current'));
  }
  async addToHistory(ride: Ride) {
    // ask the browser not to discard the data when space runs short (FR-27.6); not waited for
    void globalThis.navigator?.storage?.persist?.().catch(() => undefined);
    await req((await this.store(HISTORY, 'readwrite')).put(ride));
    const all = await this.listHistory();
    const store = await this.store(HISTORY, 'readwrite');
    for (const old of overLimit(all)) await req(store.delete(old.id));
  }
  async deleteFromHistory(id: string) {
    await req((await this.store(HISTORY, 'readwrite')).delete(id));
  }
  /** Newest first */
  async listHistory() {
    const all = (await req((await this.store(HISTORY, 'readonly')).getAll())) as Ride[];
    return all.sort((a, b) => b.startedAt - a.startedAt);
  }
}
