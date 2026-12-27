/**
 * Which rides go to the server, and when (FR-30.5): on a click, or by itself once the rider has
 * turned that on. Its keys are not under the app's own prefix, so no backup file holds them and
 * restoring one never turns publishing on.
 */
import { Refused, type Accounts, type Uploaded } from './account';
import { withoutHeartRate, type LocalRace } from './raceUpload';
import type { UploadKind } from './serverCheck';

export const AUTO_KEY = 'parborne-account.auto';
export const HEART_KEY = 'parborne-account.heart';
export const QUIET_KEY = 'parborne-account.quiet';
export const SENT_KEY = 'parborne-account.sent';
export const KINDS_KEY = 'parborne-account.kinds';
export const DELETED_KEY = 'parborne-account.deleted';
/** Which account the lists above are of: a new one with the same address starts fresh */
export const IDS_KEY = 'parborne-account.ids';

export type UploadStatus =
  | { state: 'sending' | 'sent' }
  /** Deleted from the server: it goes up again only by a click (FR-36.2) */
  | { state: 'deleted' }
  | { state: 'failed'; why: string };

/** The uploads of one ride: the race, or the one or two test efforts in it */
export const ofRide = (races: readonly LocalRace[], rideId: string): LocalRace[] =>
  races.filter((r) => r.id === rideId || r.id.startsWith(`${rideId}:`));

const isCalibration = (r: LocalRace) => r.upload.kind === 'short' || r.upload.kind === 'long';

export class Uploader {
  private listeners = new Set<() => void>();
  /** This visit's uploads under way, and failures */
  private now = new Map<string, UploadStatus>();
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private accounts: Pick<
      Accounts,
      'remembered' | 'uploads' | 'upload' | 'deletedUploads' | 'deleteUpload' | 'deleteAccount'
    >,
    private races: () => Promise<LocalRace[]>,
    private storage: Storage = localStorage,
  ) {}

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  private read<T>(key: string): T | undefined {
    try {
      return (JSON.parse(this.storage.getItem(key) ?? 'null') as T) ?? undefined;
    } catch {
      return undefined;
    }
  }

  /** Automatic upload was turned on in this browser, whether or not that rider is signed in */
  autoWanted(): boolean {
    return !!this.read(AUTO_KEY);
  }

  /** From when rides go up by themselves, for the rider signed in now; undefined when off */
  autoSince(): number | undefined {
    const auto = this.read<{ email: string; since: number }>(AUTO_KEY);
    const email = this.accounts.remembered()?.email;
    return auto && auto.email === email ? auto.since : undefined;
  }

  /** `since` takes in the ride the rider turned it on from; older rides never go by themselves */
  setAuto(on: boolean, since = Date.now()): void {
    const email = this.accounts.remembered()?.email;
    if (on && email !== undefined) {
      this.storage.setItem(AUTO_KEY, JSON.stringify({ email, since }));
      void this.sync();
    } else this.storage.removeItem(AUTO_KEY);
    this.emit();
  }

  heart(): boolean {
    return this.storage.getItem(HEART_KEY) === '1';
  }

  setHeart(on: boolean): void {
    this.storage.setItem(HEART_KEY, on ? '1' : '0');
    this.emit();
  }

  /** "Don't show again" for the note that a race is on no board */
  quiet(): boolean {
    return this.storage.getItem(QUIET_KEY) === '1';
  }

  setQuiet(): void {
    this.storage.setItem(QUIET_KEY, '1');
    this.emit();
  }

  /** A list kept for each address */
  private list<T extends string = string>(key: string): T[] {
    const email = this.accounts.remembered()?.email ?? '';
    return this.read<Record<string, T[]>>(key)?.[email] ?? [];
  }

  private keep(key: string, values: readonly string[]): void {
    const email = this.accounts.remembered()?.email;
    if (email === undefined) return;
    const all = this.read<Record<string, string[]>>(key) ?? {};
    all[email] = [...values];
    this.storage.setItem(key, JSON.stringify(all));
  }

  private drop(key: string, email: string): void {
    const all = this.read<Record<string, unknown>>(key);
    if (!all || !(email in all)) return;
    delete all[email];
    if (Object.keys(all).length) this.storage.setItem(key, JSON.stringify(all));
    else this.storage.removeItem(key);
  }

  private sent(): Set<string> {
    return new Set(this.list(SENT_KEY));
  }

  private deleted(): Set<string> {
    return new Set(this.list(DELETED_KEY));
  }

  private markSent(ids: readonly string[]): void {
    if (this.accounts.remembered() === undefined || !ids.length) return;
    this.keep(SENT_KEY, [...new Set([...this.list(SENT_KEY), ...ids])].slice(-500));
    if (this.list(DELETED_KEY).some((id) => ids.includes(id))) {
      this.keep(
        DELETED_KEY,
        this.list(DELETED_KEY).filter((id) => !ids.includes(id)),
      );
    }
    ids.forEach((id) => this.now.delete(id));
  }

  /** The kinds of upload the server is known to have of this rider, without asking it */
  serverKinds(): Set<UploadKind> {
    return new Set(this.list<UploadKind>(KINDS_KEY));
  }

  private markKinds(kinds: readonly UploadKind[]): void {
    this.keep(KINDS_KEY, [...new Set([...this.list(KINDS_KEY), ...kinds])]);
  }

  /** Takes over what the server has, and what was deleted there */
  private async fetch(): Promise<Uploaded[]> {
    const [there, deleted] = [await this.accounts.uploads(), await this.accounts.deletedUploads()];
    this.keep(DELETED_KEY, deleted);
    const gone = new Set(deleted);
    this.keep(
      SENT_KEY,
      this.list(SENT_KEY).filter((id) => !gone.has(id)),
    );
    this.keep(KINDS_KEY, []);
    this.markSent(there.map((u) => u.rideId));
    this.markKinds(there.map((u) => u.kind));
    return there;
  }

  /** Drops what was kept for an earlier account of the same address */
  private adopt(): void {
    const account = this.accounts.remembered();
    if (!account?.id) return;
    const ids = this.read<Record<string, string>>(IDS_KEY) ?? {};
    const before = ids[account.email];
    if (before === account.id) return;
    if (before !== undefined) this.forget(account.email);
    this.storage.setItem(IDS_KEY, JSON.stringify({ ...ids, [account.email]: account.id }));
  }

  /** Everything kept about an account in this browser (FR-36.4) */
  private forget(email: string): void {
    for (const key of [SENT_KEY, KINDS_KEY, DELETED_KEY, IDS_KEY]) this.drop(key, email);
    if (this.read<{ email: string }>(AUTO_KEY)?.email === email) {
      this.storage.removeItem(AUTO_KEY);
    }
  }

  /** One after the other with the uploads, and told to the caller when it fails */
  private inTurn<T>(task: () => Promise<T>): Promise<T> {
    const done = this.queue.then(task);
    this.queue = done.then(
      () => undefined,
      () => undefined,
    );
    return done;
  }

  /** On sign-in: what the server has, so that another device's uploads are not asked for again */
  refresh(): Promise<void> {
    return this.load().then(
      () => undefined,
      () => undefined,
    );
  }

  /** The rider's uploads on the server, newest first (FR-36.1) */
  load(): Promise<Uploaded[]> {
    return this.inTurn(async () => {
      this.adopt();
      const there = await this.fetch();
      this.emit();
      return [...there].sort((a, b) => b.date - a.date);
    });
  }

  /** Deletes one upload from the server (FR-36.2) */
  remove(rideId: string): Promise<void> {
    return this.inTurn(async () => {
      await this.accounts.deleteUpload(rideId);
      this.now.delete(rideId);
      this.keep(
        SENT_KEY,
        this.list(SENT_KEY).filter((id) => id !== rideId),
      );
      this.keep(DELETED_KEY, [...new Set([...this.list(DELETED_KEY), rideId])]);
      // the steps of the home screen follow what is left; if not now, then at the next look
      await this.fetch().catch(() => undefined);
      this.emit();
    });
  }

  /** Deletes the account, and then all kept about it here (FR-36.4) */
  deleteAccount(): Promise<void> {
    return this.inTurn(async () => {
      const email = this.accounts.remembered()?.email;
      await this.accounts.deleteAccount();
      if (email !== undefined) this.forget(email);
      this.storage.removeItem(HEART_KEY);
      this.storage.removeItem(QUIET_KEY);
      this.now.clear();
      this.emit();
    });
  }

  status(id: string): UploadStatus | undefined {
    if (this.sent().has(id)) return { state: 'sent' };
    return this.now.get(id) ?? (this.deleted().has(id) ? { state: 'deleted' } : undefined);
  }

  uploadsOf(rideId: string): Promise<LocalRace[]> {
    return this.races().then((all) => ofRide(all, rideId));
  }

  /** A click on a ride's Upload */
  sendRide(rideId: string): Promise<void> {
    return this.run((all) => ofRide(all, rideId), true);
  }

  /** The upload step of the home screen: the calibration races and test efforts (FR-31.5) */
  sendEfforts(): Promise<void> {
    return this.run((all) => all.filter(isCalibration), true);
  }

  /** Everything automatic upload still owes: after a ride, at the app start, and back online */
  sync(): Promise<void> {
    this.adopt();
    if (this.autoSince() === undefined) return Promise.resolve();
    return this.run((all) => {
      const since = this.autoSince();
      return since === undefined ? [] : all.filter((r) => r.upload.date >= since);
    });
  }

  /**
   * One after the other, so that nothing is sent twice. Only what a click asks for (`clicked`) is
   * sent again after it was deleted from the server.
   */
  private run(pick: (all: LocalRace[]) => LocalRace[], clicked = false): Promise<void> {
    this.queue = this.queue.then(() => this.send(pick, clicked)).catch(() => undefined);
    return this.queue;
  }

  private async send(pick: (all: LocalRace[]) => LocalRace[], clicked: boolean): Promise<void> {
    this.adopt();
    const all = await this.races();
    const had = this.sent();
    const gone = this.deleted();
    let wanted = pick(all).filter((r) => !had.has(r.id) && (clicked || !gone.has(r.id)));
    // nothing to do: the server is not asked
    if (!wanted.length) return;
    const fail = (races: LocalRace[], e: unknown) => {
      const why = e instanceof Error ? e.message : String(e);
      races.forEach((r) => this.now.set(r.id, { state: 'failed', why }));
      this.emit();
    };
    wanted.forEach((r) => this.now.set(r.id, { state: 'sending' }));
    this.emit();
    try {
      // uploaded from another browser, or before this list was kept
      await this.fetch();
    } catch (e) {
      return fail(wanted, e);
    }
    const there = this.sent();
    // deleted elsewhere since the last look: by itself, it stays away
    const deleted = this.deleted();
    const stays = wanted.filter((r) => !clicked && deleted.has(r.id));
    stays.forEach((r) => this.now.delete(r.id));
    wanted = wanted.filter((r) => !there.has(r.id) && !stays.includes(r));
    if (!wanted.length) return this.emit();
    // the server scores a race from the calibrations it has by then, for good: they go first
    const last = Math.max(...wanted.map((r) => r.upload.date));
    // and with automatic upload, so do the other rides ridden before it (FR-35.7)
    const auto = this.autoSince();
    const lastRace = Math.max(
      ...wanted.filter((r) => r.upload.kind === 'race').map((r) => r.upload.date),
    );
    const goesFirst = (r: LocalRace) =>
      (isCalibration(r) && r.upload.date < last) ||
      (r.upload.kind === 'ride' &&
        auto !== undefined &&
        r.upload.date >= auto &&
        r.upload.date < lastRace);
    const queue = all.filter(
      (r) => !there.has(r.id) && (wanted.includes(r) || (!deleted.has(r.id) && goesFirst(r))),
    );
    for (const [i, race] of queue.entries()) {
      try {
        await this.accounts.upload(this.heart() ? race.upload : withoutHeartRate(race.upload));
        this.markSent([race.id]);
        this.markKinds([race.upload.kind]);
      } catch (e) {
        if (e instanceof Refused && e.status === 409) {
          this.markSent([race.id]);
          this.markKinds([race.upload.kind]);
        }
        // the server will not take this one, but may take the others
        else if (e instanceof Refused) fail([race], e);
        else return fail(queue.slice(i), e);
      }
      this.emit();
    }
    this.emit();
  }
}
