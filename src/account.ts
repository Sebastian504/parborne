/**
 * The rider's account on the server (FR-30.2). The server is only spoken to after a click: the
 * client is made when first needed, and does not renew the session by itself.
 */
import type { BikeId } from './bikes';
import { buildExport, type AccountExport, type SignInData } from './accountExport';
import type { SupabaseClient } from '@supabase/supabase-js';
import { currentSince, type FieldRow } from './field';
import { PAR_VERSION } from './par';
import { SPEED_MODEL_VERSION } from './physics';
import type { Upload, UploadKind } from './serverCheck';

export interface ServerConfig {
  url: string;
  key: string;
}

export interface Account {
  /** Absent in what was remembered before it was kept */
  id?: string;
  email: string;
  /** Undefined until the rider has picked one */
  name?: string;
}

export interface Passkey {
  id: string;
  /** As the server names it, after the kind of device or password manager */
  label: string;
  created: string;
  lastUsed?: string;
}

/** A race as the server has it */
export interface Uploaded {
  rideId: string;
  kind: UploadKind;
  /** Library id of the course, `TEST_ROUTE`, or `RIDE_ROUTE` */
  route: string;
  /** Unix ms of the Start, or of the end of a test effort */
  date: number;
  /** From the server's own ride over the course, s */
  seconds: number;
  /** Absent for a calibration race, and while the ability was not measured */
  par?: number;
  score?: number;
  unofficial?: 'provisional' | 'far';
}

/** One rider on the global board of a course (FR-30.7) */
export interface BoardLine {
  place: number;
  name: string;
  score: number;
  seconds: number;
  par: number;
  /** Threshold power at the race, W, and per kilogram */
  cp: number;
  wkg?: number;
  mine: boolean;
  bike?: BikeId;
  /** Raised their threshold power in the last 30 days (FR-35.8) */
  raised?: boolean;
}

export const passkeysSupported = (): boolean =>
  typeof window !== 'undefined' && !!window.PublicKeyCredential;

/** Keys in localStorage. Not under the app's own prefix, so no backup file holds them. */
export const SESSION_KEY = 'parborne-account.session';
export const ACCOUNT_KEY = 'parborne-account';

export const NAME_MIN = 2;
export const NAME_MAX = 24;

export function serverConfig(
  env: Pick<ImportMetaEnv, 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_PUBLISHABLE_KEY'> = import.meta.env,
): ServerConfig | undefined {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : undefined;
}

export type MakeClient = (config: ServerConfig) => Promise<SupabaseClient>;

const makeClient: MakeClient = async ({ url, key }) => {
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, key, {
    auth: { storageKey: SESSION_KEY, autoRefreshToken: false, detectSessionInUrl: false },
  });
};

interface ServerError {
  message: string;
  code?: string;
  name?: string;
  /** What the browser threw, behind a passkey error */
  cause?: unknown;
}

/** The rider closed the browser's passkey prompt */
export class Cancelled extends Error {}

/** The server answered, and will not take this upload: 409 when it already has it */
export class Refused extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const UNREACHABLE = 'The server cannot be reached. Try again when you are online.';
const SIGNED_OUT = 'You are signed out. Sign in again.';
/** The server no longer knows this sign-in: the account or the session is gone */
const GONE = ['user_not_found', 'session_not_found', 'refresh_token_not_found'];
/** The server gives this many rows at most */
const PAGE = 1000;

function explain(error: ServerError): Error {
  if (
    error.name === 'AuthRetryableFetchError' ||
    /failed to fetch|networkerror|load failed/i.test(error.message)
  ) {
    return new Error(UNREACHABLE);
  }
  if (error.name === 'NotAllowedError' || error.code === 'ERROR_CEREMONY_ABORTED') {
    return new Cancelled('The passkey prompt was closed.');
  }
  if (error.code === 'webauthn_credential_exists') {
    return new Error('This device already has a passkey for your account.');
  }
  if (error.code === 'webauthn_credential_not_found') {
    return new Error('That passkey no longer belongs to an account. Use an e-mail code.');
  }
  if (error.code === 'too_many_passkeys') {
    return new Error('Your account has as many passkeys as it can hold. Remove one first.');
  }
  if (error.code === 'passkey_disabled') {
    return new Error('Passkeys are not switched on. Use an e-mail code.');
  }
  if (error.code === '23505') return new Error('That name is taken.');
  if (error.code === 'otp_expired') return new Error('That code is wrong or has expired.');
  if (error.code?.startsWith('over_')) {
    return new Error('Too many tries. Wait a minute, then try again.');
  }
  // the library's message for an error it does not know says nothing: show the browser's own
  const cause = error.cause as { name?: string; message?: string } | undefined;
  if (error.code === 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY' && cause?.message) {
    return new Error(`The passkey did not work: ${cause.name ?? 'Error'}: ${cause.message}`);
  }
  return new Error(error.message);
}

export class Accounts {
  private client?: Promise<SupabaseClient>;

  constructor(
    private config: ServerConfig,
    private make: MakeClient = makeClient,
    private storage: Storage = localStorage,
  ) {}

  private server(): Promise<SupabaseClient> {
    return (this.client ??= this.make(this.config));
  }

  /** Who was signed in last, from this browser alone */
  remembered(): Account | undefined {
    try {
      const v = JSON.parse(this.storage.getItem(ACCOUNT_KEY) ?? 'null') as Account | null;
      return v && typeof v.email === 'string' ? v : undefined;
    } catch {
      return undefined;
    }
  }

  private remember(account: Account | undefined): void {
    if (account) this.storage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    else this.storage.removeItem(ACCOUNT_KEY);
  }

  /** E-mails a code. A new address gets an account. */
  async sendCode(email: string): Promise<void> {
    const { error } = await (
      await this.server()
    ).auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw explain(error);
  }

  async verify(email: string, token: string): Promise<Account> {
    const server = await this.server();
    const { data, error } = await server.auth.verifyOtp({ email, token, type: 'email' });
    if (error) throw explain(error);
    const account: Account = { id: data.user?.id, email };
    this.remember(account);
    return data.user ? await this.withName(data.user.id, account) : account;
  }

  private async withName(id: string, account: Account): Promise<Account> {
    const server = await this.server();
    const { data, error } = await server
      .from('profiles')
      .select('display_name')
      .eq('id', id)
      .maybeSingle();
    if (error) throw explain(error);
    const named = { ...account, name: (data as { display_name: string } | null)?.display_name };
    this.remember(named);
    return named;
  }

  /** Without an address: the browser offers the passkeys it holds for this app */
  async signInWithPasskey(): Promise<Account> {
    const { data, error } = await (await this.server()).auth.signInWithPasskey();
    if (error) throw explain(error);
    const user = data!.user!;
    const account: Account = { id: user.id, email: user.email ?? '' };
    this.remember(account);
    return this.withName(user.id, account);
  }

  async addPasskey(): Promise<void> {
    await this.userId();
    const { error } = await (await this.server()).auth.registerPasskey();
    if (error) throw explain(error);
  }

  async passkeys(): Promise<Passkey[]> {
    await this.userId();
    const { data, error } = await (await this.server()).auth.passkey.list();
    if (error) throw explain(error);
    return (data ?? []).map((k) => ({
      id: k.id,
      label: k.friendly_name || 'Passkey',
      created: k.created_at,
      lastUsed: k.last_used_at,
    }));
  }

  /** On the server only: the device or password manager keeps its now useless copy */
  async removePasskey(passkeyId: string): Promise<void> {
    await this.userId();
    const { error } = await (await this.server()).auth.passkey.delete({ passkeyId });
    if (error) throw explain(error);
  }

  async uploads(): Promise<Uploaded[]> {
    await this.userId();
    const rows = await this.rows<{
      ride_id: string;
      kind: UploadKind;
      route: string;
      ridden_at: string;
      seconds: number;
      par: number | null;
      score: number | null;
      unofficial: 'provisional' | 'far' | null;
    }>('races', 'ride_id, kind, route, ridden_at, seconds, par, score, unofficial');
    return rows.map((r) => ({
      rideId: r.ride_id,
      kind: r.kind,
      route: r.route,
      date: Date.parse(r.ridden_at),
      seconds: r.seconds,
      par: r.par ?? undefined,
      score: r.score ?? undefined,
      unofficial: r.unofficial ?? undefined,
    }));
  }

  /** Every row of the caller's own, read in pages */
  private async rows<T>(table: 'races' | 'deleted_uploads', columns: string): Promise<T[]> {
    const server = await this.server();
    const all: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await server
        .from(table)
        .select(columns)
        .order('ride_id')
        .range(from, from + PAGE - 1);
      if (error) throw explain(error);
      all.push(...((data ?? []) as T[]));
      if ((data?.length ?? 0) < PAGE) return all;
    }
  }

  /** The ride IDs of the uploads the rider deleted (FR-36.2) */
  async deletedUploads(): Promise<string[]> {
    await this.userId();
    const rows = await this.rows<{ ride_id: string }>('deleted_uploads', 'ride_id');
    return rows.map((r) => r.ride_id);
  }

  async deleteUpload(rideId: string): Promise<void> {
    await this.userId();
    const { error } = await (await this.server()).rpc('delete_upload', { upload: rideId });
    if (error) throw explain(error);
  }

  /** Everything the server holds about the rider (FR-36.3). All of it, or an error. */
  async exportData(): Promise<AccountExport> {
    const id = await this.userId();
    const server = await this.server();
    const signIn = await server.rpc('my_account_data');
    if (signIn.error) throw explain(signIn.error);
    const profile = await server
      .from('profiles')
      .select('display_name, created_at')
      .eq('id', id)
      .maybeSingle();
    if (profile.error) throw explain(profile.error);
    return buildExport({
      signIn: signIn.data as SignInData,
      profile: profile.data as { display_name: string; created_at: string } | null,
      uploads: await this.rows<Record<string, unknown>>('races', '*'),
      deletedUploads: await this.deletedUploads(),
    });
  }

  /** The account and all that is on the server (FR-36.4). This browser is then signed out. */
  async deleteAccount(): Promise<void> {
    await this.userId();
    const { error } = await (await this.server()).rpc('delete_account');
    if (error) throw explain(error);
    // the server no longer knows the session: it only has to go from here
    await this.signOut().catch(() => undefined);
  }

  /** The top of a course's board, and the rider's own line. Without `since`, of all time. */
  async board(courseId: string, course: string, since?: string): Promise<BoardLine[]> {
    await this.userId();
    const { data, error } = await (
      await this.server()
    ).rpc('course_board', {
      course_id: courseId,
      course_hash: course,
      speed_model: SPEED_MODEL_VERSION,
      formula: PAR_VERSION,
      since: since ?? null,
    });
    if (error) throw explain(error);
    return ((data ?? []) as (Omit<BoardLine, 'wkg'> & { wkg: number | null })[]).map((l) => ({
      ...l,
      wkg: l.wkg ?? undefined,
    }));
  }

  /**
   * The other riders' best ranked races of a course, and the caller's own best (FR-37.2). Races
   * uploaded before traces were kept are filled in first.
   */
  async field(courseId: string, course: string): Promise<FieldRow[]> {
    await this.userId();
    const server = await this.server();
    const ask = async () => {
      const { data, error } = await server.rpc('course_field', {
        course_id: courseId,
        course_hash: course,
        speed_model: SPEED_MODEL_VERSION,
        formula: PAR_VERSION,
        since: currentSince(Date.now()),
      });
      if (error) throw explain(error);
      return (data ?? []) as (Omit<FieldRow, 'trace' | 'par_times'> & {
        trace: string | null;
        par_times: string | null;
      })[];
    };
    let rows = await ask();
    if (rows.some((r) => !r.trace)) {
      const { error } = await server.functions.invoke('upload-race', { body: { fill: courseId } });
      // without it, the field is the riders whose traces are there
      if (!error) rows = await ask();
    }
    return rows.filter((r): r is FieldRow => !!r.trace && !!r.par_times);
  }

  /** The server rides the power itself, and keeps the race (FR-30.6) */
  async upload(race: Upload): Promise<void> {
    await this.userId();
    const { error } = await (await this.server()).functions.invoke('upload-race', { body: race });
    if (!error) return;
    // the function says why in its reply
    const reply = (error as { context?: unknown }).context;
    const said =
      reply instanceof Response
        ? await reply.json().then(
            (b: { error?: string }) => b.error,
            () => undefined,
          )
        : undefined;
    const why = said ?? 'The upload did not reach the server. Try again later.';
    if (reply instanceof Response && (reply.status === 409 || reply.status === 422)) {
      throw new Refused(why, reply.status);
    }
    throw new Error(why);
  }

  /**
   * Asks the server, not just this browser, whether the sign-in still holds: the account may have
   * been deleted in another one.
   */
  private async userId(): Promise<string> {
    const server = await this.server();
    const { data, error } = await server.auth.getSession();
    if (error) throw this.signedOutOr(error);
    if (!data.session) throw this.signedOut();
    const checked = await server.auth.getUser();
    if (checked.error) throw this.signedOutOr(checked.error);
    const id = data.session.user.id;
    const account = this.remembered();
    if (account && account.id !== id) this.remember({ ...account, id });
    return id;
  }

  private signedOut(): Error {
    this.storage.removeItem(SESSION_KEY);
    this.remember(undefined);
    return new Error(SIGNED_OUT);
  }

  private signedOutOr(error: ServerError): Error {
    return GONE.includes(error.code ?? '') ? this.signedOut() : explain(error);
  }

  async saveName(name: string): Promise<Account> {
    const id = await this.userId();
    const profiles = (await this.server()).from('profiles');
    const display_name = name.trim();
    const current = this.remembered()!;
    const { error } = current.name
      ? await profiles.update({ display_name }).eq('id', id)
      : await profiles.insert({ id, display_name });
    if (error) throw explain(error);
    const named = { ...current, name: display_name };
    this.remember(named);
    return named;
  }

  /** Signs out this browser. It is forgotten here even if the server cannot be reached. */
  async signOut(): Promise<void> {
    try {
      await (await this.server()).auth.signOut({ scope: 'local' });
    } finally {
      this.storage.removeItem(SESSION_KEY);
      this.remember(undefined);
    }
  }
}
