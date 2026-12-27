import { describe, expect, it } from 'vitest';
import { stackRows, type Stacked } from '../src/stack';

const at = (key: string, x: number, y = 100): Stacked => ({ key, x, y, left: 12, right: 40 });

describe('ghosts stacked on the profile', () => {
  it('leaves those apart on the road, and lifts those that would cover another', () => {
    const rows = stackRows([at('a', 100), at('b', 110), at('c', 120), at('d', 300)], 20, 120);
    expect([...rows.values()]).toEqual([0, 1, 2, 0]);
  });

  it('goes below the road where there is no room above', () => {
    const rows = stackRows([at('a', 100, 25), at('b', 110, 25)], 20, 120);
    expect(rows.get('b')).toBe(-1);
  });

  it('keeps a row while it is free', () => {
    const was = new Map([['b', 1]]);
    expect(stackRows([at('a', 100), at('b', 300)], 20, 120, was).get('b')).toBe(1);
    const taken = stackRows([at('a', 100, 80), at('b', 110)], 20, 120, was);
    expect(taken.get('b')).not.toBe(1);
  });
});
