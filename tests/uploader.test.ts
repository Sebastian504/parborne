import { describe, expect, it, vi } from 'vitest';
import { Refused, type Uploaded } from '../src/account';
import type { LocalRace } from '../src/raceUpload';
import { AUTO_KEY, HEART_KEY, QUIET_KEY, SENT_KEY, Uploader } from '../src/uploader';

function memory(): Storage {
  const map = new Map<string, string>();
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

const item = (id: string, date: number, kind: 'race' | 'short' | 'long' = 'race'): LocalRace => ({
  id,
  name: id,
  upload: { kind, rideId: id, route: 'r', date, seconds: 300, power: [200], heartRate: [140] },
});

/** A server nothing was deleted on */
const noDeletions = () => ({
  deletedUploads: vi.fn(async (): Promise<string[]> => []),
  deleteUpload: vi.fn(async () => undefined),
  deleteAccount: vi.fn(async () => undefined),
});

const races = [
  item('test:short', 10, 'short'),
  item('test:long', 11, 'long'),
  item('old', 20),
  item('new', 30),
  item('later', 40),
];

function setup(email: string | undefined = 'a@example.org') {
  let who: string | undefined = email;
  const sent: string[] = [];
  const accounts = {
    remembered: () => (who === undefined ? undefined : { email: who, name: 'Seb' }),
    uploads: vi.fn(async (): Promise<Uploaded[]> => []),
    upload: vi.fn(async (u: { rideId: string; heartRate?: unknown }) => void sent.push(u.rideId)),
    ...noDeletions(),
  };
  const storage = memory();
  const uploader = new Uploader(accounts, async () => races, storage);
  // waits for the queue
  const settled = () => uploader.sync();
  return { accounts, sent, storage, uploader, settled, become: (e?: string) => (who = e) };
}

describe('uploading rides (FR-30.5)', () => {
  it('sends nothing, and asks nothing, until told to', async () => {
    const { accounts, uploader } = setup();
    await uploader.sync();
    expect(accounts.uploads).not.toHaveBeenCalled();
    expect(accounts.upload).not.toHaveBeenCalled();
  });

  it('sends the calibrations before a race, and no other races', async () => {
    const { sent, uploader } = setup();
    await uploader.sendRide('new');
    expect(sent).toEqual(['test:short', 'test:long', 'new']);
    expect(uploader.status('new')).toEqual({ state: 'sent' });
    expect(uploader.status('old')).toBeUndefined();
  });

  it('sends both efforts of a test ride', async () => {
    const { sent, uploader } = setup();
    await uploader.sendRide('test');
    expect(sent).toEqual(['test:short', 'test:long']);
  });

  it('sends by itself only from when it was turned on', async () => {
    const { sent, uploader, settled } = setup();
    uploader.setAuto(true, 30);
    await settled();
    expect(sent).toEqual(['test:short', 'test:long', 'new', 'later']);
  });

  it('turns on for the rider who did it, not for the next one', async () => {
    const { uploader, become, accounts } = setup();
    uploader.setAuto(true, 100);
    become('b@example.org');
    expect(uploader.autoSince()).toBeUndefined();
    await uploader.sync();
    expect(accounts.upload).not.toHaveBeenCalled();
  });

  it('keeps its keys out of backup files', () => {
    for (const key of [AUTO_KEY, HEART_KEY, QUIET_KEY, SENT_KEY])
      expect(key.startsWith('trainer-app.')).toBe(false);
  });

  it('sends heart rate only with consent', async () => {
    const { accounts, uploader } = setup();
    await uploader.sendRide('test');
    expect(accounts.upload.mock.calls[0]![0].heartRate).toBeUndefined();
    uploader.setHeart(true);
    await uploader.sendRide('new');
    expect(accounts.upload.mock.calls.at(-1)![0].heartRate).toEqual([140]);
  });

  it('does not ask the server again for what it has sent', async () => {
    const { accounts, uploader } = setup();
    await uploader.sendRide('new');
    await uploader.sendRide('new');
    expect(accounts.uploads).toHaveBeenCalledTimes(1);
  });

  it('takes what the server has already as sent', async () => {
    const { accounts, sent, uploader } = setup();
    accounts.uploads.mockResolvedValue([
      { rideId: 'test:short', kind: 'short', route: 'r', date: 1, seconds: 1 },
    ]);
    accounts.upload.mockRejectedValueOnce(new Refused('uploaded already', 409));
    await uploader.sendRide('new');
    expect(sent).toEqual(['new']);
    expect(uploader.status('test:long')).toEqual({ state: 'sent' });
  });

  it('holds a race back when its calibrations did not get there, and tries again', async () => {
    const { accounts, sent, uploader } = setup();
    accounts.upload.mockRejectedValueOnce(new Error('offline'));
    await uploader.sendRide('new');
    expect(sent).toEqual([]);
    expect(uploader.status('new')).toEqual({ state: 'failed', why: 'offline' });
    await uploader.sendRide('new');
    expect(sent).toEqual(['test:short', 'test:long', 'new']);
  });

  it('goes on after one the server refuses', async () => {
    const { accounts, sent, uploader } = setup();
    accounts.upload.mockRejectedValueOnce(new Refused('too many gaps', 422));
    await uploader.sendRide('new');
    expect(sent).toEqual(['test:long', 'new']);
    expect(uploader.status('test:short')).toEqual({ state: 'failed', why: 'too many gaps' });
  });
});

describe('the upload step of the home screen (FR-31.5)', () => {
  it('sends the calibrations and test efforts only, and turns nothing on', async () => {
    const { sent, uploader } = setup();
    await uploader.sendEfforts();
    expect(sent).toEqual(['test:short', 'test:long']);
    expect(uploader.autoSince()).toBeUndefined();
    expect(uploader.serverKinds()).toEqual(new Set(['short', 'long']));
  });

  it('reads what the server has on sign-in', async () => {
    const { accounts, uploader } = setup();
    accounts.uploads.mockResolvedValue([
      { rideId: 'elsewhere', kind: 'long', route: 'r', date: 1, seconds: 900 },
    ]);
    await uploader.refresh();
    expect(uploader.serverKinds()).toEqual(new Set(['long']));
    expect(uploader.status('elsewhere')).toEqual({ state: 'sent' });
    expect(accounts.upload).not.toHaveBeenCalled();
  });
});

describe('automatic upload of other rides (FR-35.7)', () => {
  const ride = (id: string, date: number): LocalRace => ({
    id,
    name: id,
    upload: { kind: 'ride', rideId: id, route: 'ride', date, seconds: 300, power: [200] },
  });
  const all = [ride('before', 5), ride('workout', 25), item('race', 30), ride('free', 40)];

  function rides() {
    const sent: string[] = [];
    const accounts = {
      remembered: () => ({ email: 'a@example.org', name: 'Seb' }),
      uploads: async (): Promise<Uploaded[]> => [],
      upload: async (u: { rideId: string }) => void sent.push(u.rideId),
      ...noDeletions(),
    };
    return { sent, uploader: new Uploader(accounts, async () => all, memory()) };
  }

  it('sends the rides since it was turned on by themselves', async () => {
    const { sent, uploader } = rides();
    uploader.setAuto(true, 20);
    await uploader.sync();
    expect(sent).toEqual(['workout', 'race', 'free']);
  });

  it('sends the rides ridden before a race ahead of it', async () => {
    const { sent, uploader } = rides();
    uploader.setAuto(true, 20);
    await uploader.sendRide('race');
    expect(sent.indexOf('workout')).toBeLessThan(sent.indexOf('race'));
    expect(sent).not.toContain('before');
  });

  it('sends a single ride on a click, and no other', async () => {
    const { sent, uploader } = rides();
    await uploader.sendRide('free');
    expect(sent).toEqual(['free']);
  });
});

describe('deleted uploads (FR-36.2)', () => {
  /** A server that keeps what it is sent, and notes what is deleted */
  function server(storage = memory()) {
    const there = new Set<string>();
    const gone = new Set<string>();
    let id = 'u1';
    let email: string | undefined = 'a@example.org';
    const accounts = {
      remembered: () => (email === undefined ? undefined : { id, email, name: 'Seb' }),
      uploads: async (): Promise<Uploaded[]> =>
        [...there].map((rideId) => ({ rideId, kind: 'race', route: 'r', date: 1, seconds: 1 })),
      deletedUploads: async () => [...gone],
      upload: vi.fn(async (u: { rideId: string }) => {
        there.add(u.rideId);
        gone.delete(u.rideId);
      }),
      deleteUpload: async (rideId: string) => {
        there.delete(rideId);
        gone.add(rideId);
      },
      deleteAccount: async () => {
        there.clear();
        gone.clear();
        email = undefined;
      },
    };
    const browser = (s = memory()) => new Uploader(accounts, async () => races, s);
    return {
      accounts,
      there,
      gone,
      storage,
      browser,
      uploader: browser(storage),
      signUpAgain: () => {
        id = 'u2';
        email = 'a@example.org';
      },
    };
  }

  it('does not come back by itself, here or in another browser', async () => {
    const { there, browser, uploader } = server();
    const other = browser();
    uploader.setAuto(true, 30);
    other.setAuto(true, 30);
    await uploader.sync();
    await other.sync();
    await uploader.remove('new');
    expect(uploader.status('new')).toEqual({ state: 'deleted' });
    await uploader.sync();
    await other.sync();
    // the other browser still has it as sent, until it next asks the server
    await other.refresh();
    await other.sync();
    expect(there.has('new')).toBe(false);
    expect(other.status('new')).toEqual({ state: 'deleted' });
  });

  it('is not sent ahead of a race either', async () => {
    const { there, uploader } = server();
    await uploader.sendRide('test');
    await uploader.remove('test:short');
    await uploader.sendRide('new');
    expect([...there].sort()).toEqual(['new', 'test:long']);
  });

  it('goes up again on a click', async () => {
    const { there, gone, uploader } = server();
    await uploader.sendRide('new');
    await uploader.remove('new');
    await uploader.sendRide('new');
    expect(there.has('new')).toBe(true);
    expect(gone.size).toBe(0);
    expect(uploader.status('new')).toEqual({ state: 'sent' });
  });

  it('takes the deleted kind from the steps of the home screen', async () => {
    const { uploader } = server();
    await uploader.sendRide('new');
    expect(uploader.serverKinds().size).toBeGreaterThan(0);
    for (const id of ['test:short', 'test:long', 'new']) await uploader.remove(id);
    expect(uploader.serverKinds()).toEqual(new Set());
  });

  it('keeps nothing of a deleted account, and starts fresh with the same address', async () => {
    const { accounts, storage, uploader, signUpAgain } = server();
    uploader.setAuto(true, 10);
    uploader.setHeart(true);
    await uploader.sync();
    await uploader.deleteAccount();
    expect(storage.getItem(AUTO_KEY)).toBeNull();
    expect(storage.getItem(HEART_KEY)).toBeNull();
    expect(storage.getItem(SENT_KEY)).toBeNull();
    signUpAgain();
    accounts.upload.mockClear();
    await uploader.sync();
    expect(accounts.upload).not.toHaveBeenCalled();
  });

  it('starts fresh in a browser that did not see the account go', async () => {
    const { accounts, browser, uploader, signUpAgain } = server();
    const other = browser();
    other.setAuto(true, 10);
    await other.sync();
    await uploader.deleteAccount();
    signUpAgain();
    accounts.upload.mockClear();
    await other.refresh();
    await other.sync();
    expect(accounts.upload).not.toHaveBeenCalled();
    expect(other.autoSince()).toBeUndefined();
  });
});
