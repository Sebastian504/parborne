import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { testsOf } from '../src/raceUpload';
import { HISTORY_LIMIT, IdbStore, MemoryStore, type RideStore } from '../src/storage';
import type { Ride, Sample } from '../src/types';

const T0 = Date.UTC(2026, 11, 1, 10);
const SECONDS = 180;

const ride = (i: number, extra: Partial<Ride> = {}): Ride => ({
  id: `r${i}`,
  startedAt: T0 + i * 3_600_000,
  status: 'stopped',
  samples: [],
  events: [],
  ...extra,
});

const testRide = ride(0, {
  samples: Array.from(
    { length: SECONDS + 1 },
    (_, s) => ({ t: T0 + s * 1000, power: 300, distance: 0, gear: 12, gradient: 0 }) as Sample,
  ),
  ftpResults: [{ kind: 'cp', name: 'Effort', seconds: SECONDS, cpWatts: 300 } as never],
});

const stores: [string, () => RideStore][] = [
  ['memory', () => new MemoryStore()],
  ['IndexedDB', () => new IdbStore(new IDBFactory())],
];

describe.each(stores)('testing rides in the %s history (FR-31.13)', (_, make) => {
  it('keeps a threshold test ride past the limit, so that it can still be uploaded', async () => {
    const store = make();
    await store.addToHistory(testRide);
    await store.addToHistory(ride(1, { calibration: { kind: 'short', course: 'c' } }));
    for (let i = 2; i < HISTORY_LIMIT + 2; i++) await store.addToHistory(ride(i));
    const history = await store.listHistory();
    // the two testing rides do not count towards the limit
    expect(history).toHaveLength(HISTORY_LIMIT + 2);
    const effort = {
      id: 'e',
      seconds: SECONDS,
      watts: 300,
      at: new Date(T0 + SECONDS * 1000).toISOString(),
      source: 'ride' as const,
    };
    expect(testsOf([effort], history)).toHaveLength(1);
    await store.addToHistory(ride(HISTORY_LIMIT + 2));
    const later = await store.listHistory();
    expect(later).toHaveLength(HISTORY_LIMIT + 2);
    expect(later.some((r) => r.id === 'r2')).toBe(false);
  });
});
