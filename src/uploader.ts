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

export type UploadStatus = { state: 'sending' | 'sent' } | { state: 'failed'; why: string };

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
    private accounts: Pick<Accounts, 'remembered' | 'uploads' | 'upload'>,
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

  private sent(): Set<string> {
    const email = this.accounts.remembered()?.email ?? '';
    return new Set(this.read<Record<string, string[]>>(SENT_KEY)?.[email] ?? []);
  }

  private markSent(ids: readonly string[]): void {
    const email = this.accounts.remembered()?.email;
    if (email === undefined || !ids.length) return;
    const all = this.read<Record<string, string[]>>(SENT_KEY) ?? {};
    all[email] = [...new Set([...(all[email] ?? []), ...ids])].slice(-500);
    this.storage.setItem(SENT_KEY, JSON.stringify(all));
    ids.forEach((id) => this.now.delete(id));
  }

  /** The kinds of upload the server is known to have of this rider, without asking it */
  serverKinds(): Set<UploadKind> {
    const email = this.accounts.remembered()?.email ?? '';
    return new Set(this.read<Record<string, UploadKind[]>>(KINDS_KEY)?.[email] ?? []);
  }

  private markKinds(kinds: readonly UploadKind[]): void {
    const email = this.accounts.remembered()?.email;
    if (email === undefined) return;
    const all = this.read<Record<string, UploadKind[]>>(KINDS_KEY) ?? {};
    all[email] = [...new Set([...(all[email] ?? []), ...kinds])];
    this.storage.setItem(KINDS_KEY, JSON.stringify(all));
  }

  private markThere(there: readonly Uploaded[]): void {
    this.markSent(there.map((u) => u.rideId));
    this.markKinds(there.map((u) => u.kind));
  }

  /** On sign-in: what the server has, so that another device's uploads are not asked for again */
  refresh(): Promise<void> {
    this.queue = this.queue
      .then(async () => {
        this.markThere(await this.accounts.uploads());
        this.emit();
      })
      .catch(() => undefined);
    return this.queue;
  }

  status(id: string): UploadStatus | undefined {
    return this.sent().has(id) ? { state: 'sent' } : this.now.get(id);
  }

  uploadsOf(rideId: string): Promise<LocalRace[]> {
    return this.races().then((all) => ofRide(all, rideId));
  }

  /** A click on a ride's Upload */
  sendRide(rideId: string): Promise<void> {
    return this.run((all) => ofRide(all, rideId));
  }

  /** The upload step of the home screen: the calibration races and test efforts (FR-31.5) */
  sendEfforts(): Promise<void> {
    return this.run((all) => all.filter(isCalibration));
  }

  /** Everything automatic upload still owes: after a ride, at the app start, and back online */
  sync(): Promise<void> {
    if (this.autoSince() === undefined) return Promise.resolve();
    return this.run((all) => {
      const since = this.autoSince();
      return since === undefined ? [] : all.filter((r) => r.upload.date >= since);
    });
  }

  /** One after the other, so that nothing is sent twice */
  private run(pick: (all: LocalRace[]) => LocalRace[]): Promise<void> {
    this.queue = this.queue.then(() => this.send(pick)).catch(() => undefined);
    return this.queue;
  }

  private async send(pick: (all: LocalRace[]) => LocalRace[]): Promise<void> {
    const all = await this.races();
    const had = this.sent();
    let wanted = pick(all).filter((r) => !had.has(r.id));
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
      this.markThere(await this.accounts.uploads());
    } catch (e) {
      return fail(wanted, e);
    }
    const there = this.sent();
    wanted = wanted.filter((r) => !there.has(r.id));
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
    const queue = all.filter((r) => !there.has(r.id) && (wanted.includes(r) || goesFirst(r)));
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
