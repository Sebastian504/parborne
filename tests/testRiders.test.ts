import { describe, expect, it } from 'vitest';
import { buildRoutes } from '../build/routesPlugin';
import { RACE_COURSES } from '../src/courses';
import { readField } from '../src/field';
import { routeFromFile } from '../src/route';
import { invalid } from '../src/serverCheck';
import { TEST_RIDERS, testEfforts, testField, testRace } from '../src/testRiders';

const NOW = Date.UTC(2026, 11, 27);
const tokyo = (() => {
  const built = buildRoutes('routes').find((b) => b.id === 'tokyo')!;
  const r = routeFromFile(JSON.parse(built.json));
  if (!r.ok) throw new Error(r.error);
  return r.value.route;
})();

describe('test riders', () => {
  it('upload races the server would take and rank, the same every time', () => {
    const uploads = TEST_RIDERS.flatMap((r) => [
      ...testEfforts(r, NOW),
      testRace(r, 'builtin:tokyo', tokyo, NOW) ?? [],
    ]).flat();
    for (const { upload } of uploads) expect(invalid(upload, NOW)).toBeUndefined();
    const races = uploads.filter((u) => u.upload.kind === 'race');
    expect(races.length).toBeGreaterThanOrEqual(8);
    for (const { verdict } of races) expect(verdict.scored!.unofficial).toBeUndefined();
    // riders both faster and slower than par
    const scores = races.map((r) => r.verdict.scored!.score);
    expect(Math.min(...scores)).toBeLessThan(0);
    expect(Math.max(...scores)).toBeGreaterThan(0.02);
    expect(testRace(TEST_RIDERS[0]!, 'builtin:tokyo', tokyo, NOW)).toEqual(
      testRace(TEST_RIDERS[0]!, 'builtin:tokyo', tokyo, NOW),
    );
    expect(RACE_COURSES).toContain('builtin:tokyo');
  });

  it('make a field that can be read', async () => {
    const rides = await readField(await testField('builtin:tokyo', tokyo, NOW));
    expect(rides.length).toBeGreaterThanOrEqual(8);
    expect(rides.every((r) => r.trace.length === Math.floor(r.seconds) + 1)).toBe(true);
  });
});
