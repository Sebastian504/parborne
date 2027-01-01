import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ACCOUNT_KEY, Accounts, SESSION_KEY } from '../src/account';
import { buildExport, type ExportParts } from '../src/accountExport';
import { makeBackup } from '../src/backup';
import { MemoryBoardStore } from '../src/boardStore';
import type { TabChannel } from '../src/coachLink';
import { MemoryRaceStore } from '../src/raceStore';
import type { RaceEntry } from '../src/race';
import type { BoardEntry, CalibrationRecord } from '../src/score';
import type { PowerProfile } from '../src/powerProfile';
import { MemoryStore } from '../src/storage';
import type { Ride, Settings } from '../src/types';
import { acceptWipe, DATABASES, rideElsewhere, wipe } from '../src/wipe';

function memory(entries: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

const packed = async (value: unknown) => {
  const stream = new Response(JSON.stringify(value)).body!.pipeThrough(
    new CompressionStream('gzip'),
  );
  return Buffer.from(await new Response(stream).arrayBuffer()).toString('base64');
};

const signIn: ExportParts['signIn'] = {
  account: { id: 'u1', email: 'a@example.org', signedUp: '2026-12-01T10:00:00Z', lastSignIn: null },
  passkeys: [],
  sessions: [],
  log: [],
};

/** A client whose tables hold these rows */
function serverWith(tables: Record<string, unknown[]>, failing?: string) {
  const query = (table: string) => {
    const result = (rows: unknown[]) =>
      table === failing
        ? { data: null, error: { message: 'no' } }
        : { data: rows, error: null as null };
    const q = {
      select: () => q,
      order: () => q,
      eq: () => q,
      range: async (from: number, to: number) => result(tables[table]!.slice(from, to + 1)),
      maybeSingle: async () => ({ data: tables[table]![0] ?? null, error: null }),
    };
    return q;
  };
  const auth = {
    getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }),
    getUser: vi.fn(async (): Promise<{ error: unknown }> => ({ error: null })),
    signOut: vi.fn(async () => ({ error: null })),
  };
  const rpc = vi.fn(async (name: string) => ({
    data: name === 'my_account_data' ? signIn : null,
    error: null,
  }));
  const storage = memory({
    [ACCOUNT_KEY]: '{"email":"a@example.org","name":"Seb"}',
    [SESSION_KEY]: 'x',
  });
  const accounts = new Accounts(
    { url: 'u', key: 'k' },
    async () => ({ auth, rpc, from: query }) as unknown as SupabaseClient,
    storage,
  );
  return { accounts, auth, rpc, storage };
}

describe('account export (FR-36.3)', () => {
  it('holds every upload, past the first page, with recordings that can be read', async () => {
    const recording = { power: [200, null], heartRate: [140, 141] };
    const rows: Record<string, unknown>[] = Array.from({ length: 1001 }, (_, i) => ({
      ride_id: `r${i}`,
      recording: null,
    }));
    rows[0]!.recording = await packed(recording);
    const { accounts } = serverWith({
      races: rows,
      deleted_uploads: [{ ride_id: 'gone' }],
      profiles: [{ display_name: 'Seb', created_at: '2026-12-01T10:00:00Z' }],
    });
    const file = await accounts.exportData();
    expect(file.uploads).toHaveLength(1001);
    expect(file.uploads[0]!.recording).toEqual(recording);
    expect(file.account.displayName).toBe('Seb');
    expect(file.deletedUploads).toEqual(['gone']);
  });

  it('makes no file when a part cannot be read', async () => {
    const tables = { races: [], deleted_uploads: [], profiles: [] };
    for (const failing of ['races', 'deleted_uploads']) {
      await expect(serverWith(tables, failing).accounts.exportData()).rejects.toThrow('no');
    }
    await expect(
      buildExport({
        signIn,
        profile: null,
        uploads: [{ recording: 'bm90IGd6aXA=' }],
        deletedUploads: [],
      }),
    ).rejects.toThrow('recording');
  });
});

describe('account deletion (FR-36.4)', () => {
  it('deletes by the server function, and signs this browser out', async () => {
    const { accounts, rpc, storage } = serverWith({});
    await accounts.deleteAccount();
    expect(rpc).toHaveBeenCalledWith('delete_account');
    expect(storage.length).toBe(0);
  });

  it('says "signed out" in another browser still signed in', async () => {
    const { accounts, auth, storage } = serverWith({});
    auth.getUser.mockResolvedValue({ error: { code: 'user_not_found', message: 'x' } });
    await expect(accounts.uploads()).rejects.toThrow('signed out');
    expect(storage.length).toBe(0);
  });

  it('stays signed in when the server cannot be reached', async () => {
    const { accounts, auth, storage } = serverWith({});
    auth.getUser.mockResolvedValue({
      error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' },
    });
    await expect(accounts.deleteAccount()).rejects.toThrow('cannot be reached');
    expect(storage.length).toBe(2);
  });
});

/** Channels of several tabs: a message goes to all but the sender */
function tabs() {
  const all: ((m: unknown) => void)[][] = [];
  return (): TabChannel => {
    const own: ((m: unknown) => void)[] = [];
    all.push(own);
    return {
      post: (m) =>
        queueMicrotask(() => all.filter((t) => t !== own).forEach((t) => t.forEach((f) => f(m)))),
      subscribe: (fn) => {
        own.push(fn);
        return () => void own.splice(own.indexOf(fn), 1);
      },
    };
  };
}

describe('delete local data (FR-36.5)', () => {
  const open = (name: string) =>
    new Promise<IDBDatabase>((res) => {
      const r = indexedDB.open(name);
      r.onsuccess = () => res(r.result);
    });

  it('removes every database and the storage, with a second tab open', async () => {
    const channel = tabs();
    const held = await Promise.all(DATABASES.map(open));
    const leave = vi.fn(() => held.forEach((db) => db.close()));
    acceptWipe(channel(), () => false, leave);
    const local = memory({ 'trainer-app.settings': '{}', 'parborne-account': '{}' });
    await wipe({ channel: channel(), local, waitMs: 5 });
    expect(leave).toHaveBeenCalled();
    expect(await indexedDB.databases()).toEqual([]);
    expect(local.length).toBe(0);
  });

  it('says so while a tab holds the data', async () => {
    const db = await open(DATABASES[0]!);
    const blocked = vi.fn(() => db.close());
    await wipe({ local: memory(), blocked, waitMs: 0 });
    expect(blocked).toHaveBeenCalled();
    expect(await indexedDB.databases()).toEqual([]);
  });

  it('knows of a ride in another tab, which stays', async () => {
    const channel = tabs();
    const leave = vi.fn();
    acceptWipe(channel(), () => true, leave);
    const mine = channel();
    expect(await rideElsewhere(mine, 5)).toBe(true);
    mine.post({ t: 'wipe' });
    await Promise.resolve();
    expect(leave).not.toHaveBeenCalled();
    expect(await rideElsewhere(tabs()(), 5)).toBe(false);
  });
});

/** Every field, the optional ones too: a new one in the types does not compile until it is here */
type Full<T> = { [K in keyof T]-?: Full<NonNullable<T[K]>> };

const zones = { power: [55], hr: [60], ftp: 200, maxHr: 190 };
const setup = { riderMass: 75, bike: 'normal' as const, bikeMass: 8, cda: 0.3, crr: 0.004 };
const recording = { power: [200], heartRate: [140] };

const ride: Full<Ride> = {
  id: 'r',
  startedAt: 1,
  endedAt: 2,
  status: 'stopped',
  samples: [
    {
      t: 1,
      power: 1,
      cadence: 1,
      heartRate: 1,
      speed: 1,
      distance: 1,
      gear: 1,
      bailOut: 1,
      gradient: 0,
      target: 1,
      neutral: true,
      altitude: 1,
      lat: 1,
      lon: 1,
    },
  ],
  events: [{ t: 1, type: 'start' }],
  workout: {
    resolved: { name: 'w', description: 'd', category: 'test', segments: [] },
    values: {},
    skips: [],
    origin: 'link',
  },
  route: {
    file: {
      format: 'trainer-app-route',
      version: 1,
      name: 'n',
      step: 1,
      elevation: [],
      lat: [],
      lon: [],
      wind: { from: 0, speed: 1 },
    },
    difficulty: 100,
    eased: true,
    skipped: 1,
    gaps: [{ from: 1, to: 2, at: 1, rise: 1 }],
    passes: [{ from: 1, to: 2, seconds: 1, over: 1, t: 1, speed: 1, at: 1, rise: 1 }],
    passing: true,
    race: {
      course: 'c',
      startedAt: 1,
      seconds: 1,
      limit: 1,
      trace: [],
      leftOut: 1,
      trainers: [],
      joules: 1,
      powerS: 1,
      beats: 1,
      heartS: 1,
      skipped: true,
      calibrated: true,
      ghost: 'g',
      setup,
      rank: 1,
    },
  },
  ftpResults: [
    {
      kind: 'cp',
      name: 'n',
      seconds: 1,
      plannedSeconds: 1,
      avg: 1,
      max: 1,
      best60: 1,
      estimate: 1,
      cpWatts: 1,
    },
  ],
  zones,
  ability: { cp: 1, wprimeKj: 1, state: 'entered' },
  standing: { state: 'entered', watts: 1, wprime: 1, peak: 1, last: 1 },
  calibration: {
    kind: 'short',
    course: 'c',
    targetW: 1,
    result: {
      why: 'w',
      seconds: 1,
      watts: 1,
      metres: 1,
      now: 1,
      was: 1,
      measured: true,
      kept: 1,
      problem: 'p',
    },
  },
  scored: {
    course: 'c',
    bestGhost: 'g',
    result: {
      why: 'w',
      seconds: 1,
      par: 1,
      unofficial: 'far',
      place: 1,
      fieldPlace: 1,
      fieldSize: 2,
      effort: { seconds: 1, watts: 1 },
    },
  },
  gearPreset: 'default',
  bike: 'normal',
  omaRatio: 1,
  gearing: 'physical',
  zoneRide: { zone: 2, low: 1, high: 2, table: [1], ownTable: true },
};

const raceEntry: Full<RaceEntry> = {
  id: 'r',
  course: 'c',
  model: 1,
  date: 1,
  seconds: 1,
  power: 1,
  heartRate: 1,
  trainers: [],
  trace: [],
  zone: 2,
  ...setup,
};

const boardEntry: Full<BoardEntry> = {
  id: 'r',
  course: 'c',
  route: 'r',
  name: 'n',
  date: 1,
  seconds: 1,
  par: 1,
  score: 0,
  equivalent: 1,
  share: 1,
  power: 1,
  model: 1,
  parVersion: 1,
  cp: 1,
  wprimeKj: 1,
  unofficial: 'far',
  trace: [],
  recording,
  step: 1,
  length: 1,
  parTimes: [],
  ...setup,
};

const calibration: Full<CalibrationRecord> = {
  id: 'r',
  course: 'c',
  route: 'r',
  date: 1,
  seconds: 1,
  model: 1,
  recording,
  ...setup,
};

const calibrated = { seconds: 1, watts: 1, raises: 'cp' as const, at: 'a', course: 'c' };
const profile: Full<PowerProfile> = {
  ability: {
    cp: 1,
    wprime: 1,
    measured: true,
    source: 'tested',
    date: 'd',
    confirmedAt: 'c',
    lastRideAt: 'l',
    provisional: true,
  },
  calibration: { short: calibrated, long: calibrated, testsAfter: 't' },
  told: 1,
  efforts: [{ id: 'e', seconds: 1, watts: 1, at: 'a', source: 'ride' }],
  log: [{ at: 'a', watts: 1, wprime: 1, cause: 'raised', ride: 'r' }],
  peak: 1,
  last: 1,
};

/** The names in the description: everything set as code */
const described = new Set(
  [...readFileSync('docs/data-format.md', 'utf8').matchAll(/`([^`\n]+)`/g)].map((m) => m[1]!),
);

/** Every field name in `value` that the description does not name */
function unnamed(value: unknown, into = new Set<string>()): string[] {
  if (Array.isArray(value)) value.forEach((v) => unnamed(v, into));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (!described.has(k)) into.add(k);
      unnamed(v, into);
    }
  }
  return [...into];
}

const sql = ['20261226000001_races', '20261227000000_bikes', '20261227000001_rides']
  .concat('20261226000002_test_uploads', '20261228000000_your_data', '20261229000000_rivals')
  .map((name) => readFileSync(`supabase/migrations/${name}.sql`, 'utf8'))
  .join('\n');

describe('format description (FR-36.6)', () => {
  it('names every field of a backup', async () => {
    const stores = {
      store: new MemoryStore(),
      races: new MemoryRaceStore(),
      boards: new MemoryBoardStore(),
      local: memory(),
    };
    await stores.store.addToHistory(ride as Ride);
    await stores.races.add(raceEntry as RaceEntry);
    await stores.boards.add(boardEntry as BoardEntry);
    await stores.boards.keepCalibration(calibration as CalibrationRecord);
    const backup = await makeBackup(stores);
    expect(backup.describedAt).toBe('https://app.parborne.com/data-format.md');
    expect(unnamed({ ...backup, local: {} })).toEqual([]);
    const { DEFAULT_SETTINGS } = await import('../src/types');
    const settings: Settings = { ...DEFAULT_SETTINGS, maxHr: 190 };
    expect(unnamed([settings, profile])).toEqual([]);
  });

  it('names every key the app keeps under its prefix', () => {
    const sources = import.meta.glob('../src/**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    }) as Record<string, string>;
    const keys = Object.values(sources).flatMap((s) =>
      [...s.matchAll(/'(trainer-app\.[a-z-]+)'/g)].map((m) => m[1]!),
    );
    expect(keys.length).toBeGreaterThan(10);
    // the remembered devices are never in a backup
    expect(keys.filter((k) => k !== 'trainer-app.devices' && !described.has(k))).toEqual([]);
  });

  it('names every field of an account export', async () => {
    const file = await buildExport({
      signIn,
      profile: { display_name: 'Seb', created_at: 'c' },
      uploads: [{ recording: await packed(recording) }],
      deletedUploads: ['x'],
    });
    expect(unnamed(file)).toEqual([]);
    // every column of an upload, and every field the database function returns
    const table = sql.slice(sql.indexOf('create table if not exists public.races'));
    const columns = [
      ...table.slice(0, table.indexOf('\n);')).matchAll(/^ {2}([a-z_]+) (?!key)/gm),
      ...sql.matchAll(/add column if not exists (\w+)/g),
    ].map((m) => m[1]!);
    expect(columns.length).toBeGreaterThan(20);
    const fields = [...sql.matchAll(/^\s+'(\w+)', /gm)].map((m) => m[1]!);
    expect(fields.length).toBeGreaterThan(15);
    expect([...columns, ...fields].filter((n) => n !== 'primary' && !described.has(n))).toEqual([]);
  });
});
