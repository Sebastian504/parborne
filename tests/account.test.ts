import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ACCOUNT_KEY, Accounts, Cancelled, SESSION_KEY, serverConfig } from '../src/account';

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

function setup(name: string | null = null) {
  const insert = vi.fn(async () => ({ error: null as { code: string; message: string } | null }));
  const auth = {
    signInWithOtp: vi.fn(async () => ({ error: null })),
    verifyOtp: vi.fn(async () => ({ data: { user: { id: 'u1' } }, error: null })),
    getSession: vi.fn(async () => ({ data: { session: { user: { id: 'u1' } } }, error: null })),
    getUser: vi.fn(async (): Promise<{ error: unknown }> => ({ error: null })),
    signOut: vi.fn(async (): Promise<{ error: null }> => ({ error: null })),
    signInWithPasskey: vi.fn(async (): Promise<{ data: unknown; error: unknown }> => ({
      data: { user: { id: 'u1', email: 'a@example.org' } },
      error: null,
    })),
    registerPasskey: vi.fn(async (): Promise<{ error: unknown }> => ({ error: null })),
    passkey: {
      list: vi.fn(async () => ({
        data: [{ id: 'k1', friendly_name: 'Phone', created_at: '2026-12-26T10:00:00Z' }],
        error: null,
      })),
      delete: vi.fn(async () => ({ error: null })),
    },
  };
  const from = () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ data: name && { display_name: name }, error: null }),
      }),
    }),
    insert,
  });
  const storage = memory();
  const rpc = vi.fn(async () => ({
    data: [{ place: 1, name: 'Seb', score: -0.02, seconds: 290, par: 296, cp: 237, wkg: null }],
    error: null,
  }));
  const make = vi.fn(async () => ({ auth, from, rpc }) as unknown as SupabaseClient);
  const accounts = new Accounts({ url: 'u', key: 'k' }, make, storage);
  return { accounts, auth, insert, make, rpc, storage };
}

describe('account (FR-30.2)', () => {
  it('has a server only with both public values', () => {
    expect(serverConfig({})).toBeUndefined();
    expect(serverConfig({ VITE_SUPABASE_URL: 'u' })).toBeUndefined();
    expect(serverConfig({ VITE_SUPABASE_URL: 'u', VITE_SUPABASE_PUBLISHABLE_KEY: 'k' })).toEqual({
      url: 'u',
      key: 'k',
    });
  });

  it('does not reach for the server until asked', () => {
    const { accounts, make } = setup();
    expect(accounts.remembered()).toBeUndefined();
    expect(make).not.toHaveBeenCalled();
  });

  it('signs in with a code, and reads the name', async () => {
    const { accounts, auth } = setup('Seb');
    await accounts.sendCode('a@example.org');
    expect(await accounts.verify('a@example.org', '123456')).toEqual({
      id: 'u1',
      email: 'a@example.org',
      name: 'Seb',
    });
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      email: 'a@example.org',
      token: '123456',
      type: 'email',
    });
    expect(accounts.remembered()?.name).toBe('Seb');
  });

  it('saves a new name, and says when it is taken', async () => {
    const { accounts, insert } = setup();
    await accounts.verify('a@example.org', '123456');
    insert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate key' } });
    await expect(accounts.saveName('Seb')).rejects.toThrow('That name is taken.');
    expect((await accounts.saveName(' Seb ')).name).toBe('Seb');
    expect(insert).toHaveBeenLastCalledWith({ id: 'u1', display_name: 'Seb' });
  });

  it('forgets the account on sign-out, even without the server', async () => {
    const { accounts, auth, storage } = setup();
    await accounts.verify('a@example.org', '123456');
    storage.setItem(SESSION_KEY, 'token');
    auth.signOut.mockRejectedValueOnce(new Error('offline'));
    await expect(accounts.signOut()).rejects.toThrow('offline');
    expect(storage.getItem(SESSION_KEY)).toBeNull();
    expect(storage.getItem(ACCOUNT_KEY)).toBeNull();
  });

  it('keeps its keys out of backup files', () => {
    // backup.ts takes the keys under the app's prefix only
    for (const key of [SESSION_KEY, ACCOUNT_KEY])
      expect(key.startsWith('trainer-app.')).toBe(false);
  });

  it('signs in with a passkey, and knows a closed prompt from a failure', async () => {
    const { accounts, auth } = setup('Seb');
    auth.signInWithPasskey.mockResolvedValueOnce({
      data: null,
      error: { name: 'NotAllowedError', message: 'x' },
    });
    await expect(accounts.signInWithPasskey()).rejects.toBeInstanceOf(Cancelled);
    expect(accounts.remembered()).toBeUndefined();
    expect(await accounts.signInWithPasskey()).toEqual({
      id: 'u1',
      email: 'a@example.org',
      name: 'Seb',
    });
  });

  it('adds, lists, and removes passkeys', async () => {
    const { accounts, auth } = setup();
    auth.registerPasskey.mockResolvedValueOnce({
      error: { code: 'webauthn_credential_exists', message: 'x' },
    });
    await expect(accounts.addPasskey()).rejects.toThrow('already has a passkey');
    await accounts.addPasskey();
    expect(await accounts.passkeys()).toEqual([
      { id: 'k1', label: 'Phone', created: '2026-12-26T10:00:00Z', lastUsed: undefined },
    ]);
    await accounts.removePasskey('k1');
    expect(auth.passkey.delete).toHaveBeenCalledWith({ passkeyId: 'k1' });
  });

  it('shows what the browser said when a passkey fails for an unknown reason', async () => {
    const { accounts, auth } = setup();
    auth.registerPasskey.mockResolvedValueOnce({
      error: {
        code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
        message: 'a Non-Webauthn related error has occurred',
        cause: { name: 'DataError', message: 'no luck' },
      },
    });
    await expect(accounts.addPasskey()).rejects.toThrow('DataError: no luck');
  });
});

describe('global board (FR-30.7)', () => {
  it('asks for a course with the speed model and par formula of the app', async () => {
    const { accounts, rpc } = setup('Seb');
    const [line] = await accounts.board('tokyo', 'abc');
    expect(rpc).toHaveBeenCalledWith('course_board', {
      course_id: 'tokyo',
      course_hash: 'abc',
      speed_model: 1,
      formula: 3,
      since: null,
    });
    expect(line).toMatchObject({ place: 1, name: 'Seb' });
    expect(line!.wkg).toBeUndefined();
  });

  it('asks nothing for a rider who is signed out', async () => {
    const { accounts, auth, rpc } = setup();
    auth.getSession.mockResolvedValue({ data: { session: null as never }, error: null });
    await expect(accounts.board('tokyo', 'abc')).rejects.toThrow('signed out');
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('field (FR-37.2)', () => {
  const row = (name: string, trace: string | null) => ({
    name,
    score: 0,
    trace,
    par_times: trace,
    mine: false,
  });

  function withField(...answers: ReturnType<typeof row>[][]) {
    const rpc = vi.fn(async () => ({ data: answers.shift(), error: null }));
    const invoke = vi.fn(async () => ({ error: null }));
    const auth = {
      getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }),
      getUser: async () => ({ error: null }),
    };
    const client = { auth, rpc, functions: { invoke } } as unknown as SupabaseClient;
    const accounts = new Accounts({ url: 'u', key: 'k' }, async () => client, memory());
    return { accounts, rpc, invoke };
  }

  it('has earlier uploads filled in, and asks again', async () => {
    const { accounts, rpc, invoke } = withField(
      [row('Anna', null)],
      [row('Anna', 't'), row('Ben', null)],
    );
    expect(await accounts.field('builtin:tokyo', 'abc')).toEqual([row('Anna', 't')]);
    expect(invoke).toHaveBeenCalledWith('upload-race', { body: { fill: 'builtin:tokyo' } });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('asks once when every trace is there', async () => {
    const { accounts, rpc, invoke } = withField([row('Anna', 't')]);
    expect(await accounts.field('builtin:tokyo', 'abc')).toHaveLength(1);
    expect(invoke).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
