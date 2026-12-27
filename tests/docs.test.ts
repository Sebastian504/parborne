import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRoutes } from '../build/routesPlugin';
import { builtInsPage, readWorkouts } from '../build/builtInsPlugin';
import { parseWorkout } from '../src/workout';
import { BUILT_INS } from '../src/workoutLibrary';

/** The JSON examples in the coach skill and the format documentation must be valid workouts. */
const examples = (file: string) =>
  [...readFileSync(file, 'utf8').matchAll(/```json\n([\s\S]*?)```/g)]
    .map((m) => m[1]!)
    .filter((t) => /"segments"/.test(t) && /"name"/.test(t) && !/"format"/.test(t));

describe('documentation examples', () => {
  for (const file of [
    'skills/parborne-coach-folder/SKILL.md',
    'skills/parborne-coach-links/SKILL.md',
    'docs/workout-format.md',
  ]) {
    it(`${file} examples are valid workouts`, () => {
      const list = examples(file);
      expect(list.length).toBeGreaterThan(0);
      for (const text of list) {
        const r = parseWorkout(text);
        expect(r.ok, r.ok ? '' : r.error).toBe(true);
      }
    });
  }

  it('the skill describes the new fields and no longer the three CP files', () => {
    const skill = readFileSync('skills/parborne-coach-folder/SKILL.md', 'utf8');
    for (const word of ['category', 'note', 'ramp', 'cpEffort', 'source', 'scale', 'gradient']) {
      expect(skill).toContain(`\`${word}\``);
    }
    expect(skill).not.toContain('Critical power test 1 (3 min)');
    expect(skill).toContain('threshold + W′ ÷ t');
  });

  describe('the coach links skill', () => {
    const skill = readFileSync('skills/parborne-coach-links/SKILL.md', 'utf8');
    const folder = readFileSync('skills/parborne-coach-folder/SKILL.md', 'utf8');

    it('is separate: the folder skill only points to it', () => {
      expect(folder).toContain('parborne-coach-links');
      expect(folder).not.toContain('built-ins:start');
      expect(folder).not.toContain('#customz=');
      expect(skill).toContain('name: parborne-coach-links');
      expect(skill.length).toBeLessThan(folder.length);
    });

    it('holds no list of built-ins, but says where to fetch it', () => {
      expect(skill).toContain('https://app.parborne.com/built-ins.md');
      expect(skill).not.toContain('| `builtin:');
    });

    it('can fetch every built-in workout and route with the id and parameters the app has', () => {
      const workouts = readWorkouts();
      expect(workouts.map((w) => w.id)).toEqual(BUILT_INS.map((e) => e.id));
      const routes = buildRoutes('routes');
      const list = builtInsPage(workouts, routes, '1.2.3');
      expect(list).toContain('As of version 1.2.3.');
      for (const e of BUILT_INS) {
        const row = list.split('\n').find((l) => l.startsWith(`| \`${e.id}\` |`))!;
        expect(row).toContain(e.def.name);
        for (const p of e.def.parameters) {
          expect(row).toContain(`${p.id} (`);
          expect(row).toContain(`${p.min} to ${p.max}`);
        }
      }
      for (const r of routes) {
        expect(list).toContain(`| \`builtin:${r.id}\` | ${r.route.name} |`);
      }
    });

    it('describes the link format and needs nothing from the coach folder', () => {
      for (const word of ['#workout=', '#route=', '#custom=', '#customz=', 'p.<id>']) {
        expect(skill).toContain(word);
      }
      for (const word of [
        'profile.json',
        'library.json',
        'inbox',
        'parborne-coach-folder',
        'logs/',
      ]) {
        expect(skill).not.toContain(word);
      }
    });
  });
});
