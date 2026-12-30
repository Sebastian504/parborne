import { describe, expect, it } from 'vitest';
import {
  checklist,
  GET_READY_KEY,
  loadGetReady,
  stepsDone,
  type Facts,
  type LocalEffort,
  type StepId,
} from '../src/getReady';
import type { CalibrationEffort } from '../src/powerProfile';

const NOW = new Date(2026, 11, 27, 18, 15).getTime();
const effort = (ago: number): CalibrationEffort => ({
  seconds: 150,
  watts: 300,
  at: new Date(NOW - ago).toISOString(),
  course: 'builtin:tokyo',
});

const facts = (o: Partial<Facts> = {}): Facts => ({
  setupDone: true,
  gearing: 'virtual',
  riderMass: 75,
  trainerSeen: false,
  trainer: 'disconnected',
  ability: 'none',
  calibration: {},
  account: { signedIn: false, onServer: new Set(), local: [] },
  now: NOW,
  ...o,
});

const step = (f: Facts, id: StepId) => {
  const s = checklist(f).find((x) => x.id === id)!;
  return [s.state, s.note, s.action];
};

const race = (kind: 'short' | 'long', sent = false): LocalEffort => ({ kind, sent, test: false });
const measured = { ability: 'measured', watts: 250 } as const;
const signedIn = (local: LocalEffort[], onServer: ('short' | 'long')[] = []) => ({
  signedIn: true,
  onServer: new Set(onServer),
  local,
});

describe('the Get ready steps (FR-31.4)', () => {
  it('starts a new rider with one of four done', () => {
    const steps = checklist(facts());
    expect(stepsDone(steps)).toBe(1);
    expect(steps).toHaveLength(4);
    expect(step(facts(), 'setup')).toEqual(['done', 'Virtual gears, 75 kg', 'setup']);
    expect(step(facts(), 'trainer')).toEqual(['open', '', 'connect']);
    expect(step(facts(), 'power')).toEqual(['open', '3 and 12 minutes, on 2 days', 'race']);
    expect(step(facts(), 'account')).toEqual(['open', 'For global boards', 'account']);
  });

  it('keeps the trainer step done when the trainer is off', () => {
    expect(step(facts({ trainerSeen: true }), 'trainer')).toEqual(['done', 'Done', undefined]);
  });

  it('counts a typed threshold power as half done', () => {
    const f = facts({ ability: 'entered', watts: 250, source: 'entered' });
    expect(step(f, 'power')).toEqual(['half', '250 W typed in. Race twice to get ranked.', 'race']);
    expect(step(f, 'account')[1]).toBe('For global boards');
  });

  it('says when the long race opens after the short one', () => {
    const [state, note] = step(facts({ calibration: { short: effort(5 * 60_000) } }), 'power');
    expect(state).toBe('half');
    expect(note).toMatch(/^1 of 2, next from .*[:.]30/);
    expect(step(facts({ calibration: { short: effort(30 * 60_000) } }), 'power')[1]).toBe(
      '1 of 2 done',
    );
  });

  it('reopens measuring for a provisional ability', () => {
    expect(step(facts({ ability: 'provisional', watts: 250 }), 'power')).toEqual([
      'half',
      'Race both again',
      'race',
    ]);
  });

  it('asks a measured rider to sign up', () => {
    const f = facts(measured);
    expect(step(f, 'power')).toEqual(['done', '250 W', 'race']);
    expect(step(f, 'account')).toEqual(['open', 'Sign up to get on the global boards', 'account']);
  });

  it('offers the upload of the efforts on this device', () => {
    const f = facts({ ...measured, account: signedIn([race('short'), race('long')]) });
    expect(step(f, 'account')).toEqual(['half', 'Upload your 2 races to get ranked', 'upload']);
    const one = facts({ ...measured, account: signedIn([race('long')], ['short']) });
    expect(step(one, 'account')[1]).toBe('Upload your 1 race to get ranked');
  });

  it('is done once the server has both, from here or from another device', () => {
    for (const account of [
      signedIn([race('short', true), race('long', true)]),
      signedIn([], ['short', 'long']),
      signedIn([race('long', true)], ['short']),
    ]) {
      expect(step(facts({ ...measured, account }), 'account')[0]).toBe('done');
    }
  });

  it('asks for another race when the recordings are gone', () => {
    const f = facts({ ...measured, account: signedIn([race('long')]) });
    expect(step(f, 'account')).toEqual(['half', 'Race again to get ranked', 'race']);
  });

  it('has no account step in a build without a server', () => {
    expect(checklist(facts({ account: undefined }))).toHaveLength(3);
  });
});

describe('showing the checklist (FR-31.6)', () => {
  const memory = () => {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    };
  };

  it('gives a new rider the box', () => {
    expect(loadGetReady(false, memory())).toEqual({ show: 'box' });
  });

  it('gives a rider from before one line, without the keyboard help', () => {
    expect(loadGetReady(true, memory())).toEqual({ show: 'line', keys: true });
  });

  it('decides only once', () => {
    const storage = memory();
    loadGetReady(false, storage);
    // the setup is saved by now
    expect(loadGetReady(true, storage).show).toBe('box');
    storage.setItem(GET_READY_KEY, JSON.stringify({ show: 'hidden' }));
    expect(loadGetReady(true, storage).show).toBe('hidden');
  });
});
