/**
 * `<base>built-ins.md`: the built-in routes and workouts, for a coach (FR-16.11). It is made from
 * the files in routes/ and workouts/ with every build, at an address that stays.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { windLabel } from '../src/route.ts';
import { parseWorkout, type WorkoutDef } from '../src/workout.ts';
import { buildRoutes, stampOf, type Built } from './routesPlugin.ts';

export const BUILT_INS_FILE = 'built-ins.md';

export interface BuiltWorkout {
  id: string;
  def: WorkoutDef;
}

/** `08-sweet-spot-blocks.json` gives `builtin:sweet-spot-blocks`, as in src/workoutLibrary.ts */
export function readWorkouts(dir = 'workouts'): BuiltWorkout[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const r = parseWorkout(readFileSync(join(dir, f), 'utf8'));
      if (!r.ok) throw new Error(`workouts/${f}: ${r.error}`);
      return { id: `builtin:${f.replace(/\.json$/, '').replace(/^\d+-/, '')}`, def: r.value };
    });
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const firstSentence = (s = '') => /^.*?[.!?](?=\s|$)/.exec(s.trim())?.[0] ?? s.trim();
const signature = (p: WorkoutDef['parameters'][number]) =>
  `\`${p.id} (${[p.unit, `${p.min} to ${p.max}`, p.default].filter((x) => x !== undefined).join(', ')})\``;
const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => '---'), ...rows].map((r) => `| ${r.map(cell).join(' | ')} |`);

export function builtInsPage(
  workouts: readonly BuiltWorkout[],
  routes: readonly Built[],
  version: string,
): string {
  return [
    '# Parborne: built-in workouts and routes',
    '',
    `As of version ${version}. A \`workout\` or \`route\` id goes into a coach link. Workouts and routes the rider added themselves are not listed.`,
    '',
    '## Workouts',
    '',
    'Parameters are written `id (unit, min to max, default)`.',
    '',
    ...table(
      ['id', 'name', 'what it is', 'parameters'],
      workouts.map(({ id, def }) => [
        `\`${id}\``,
        def.name,
        firstSentence(def.description),
        def.parameters.map(signature).join(', ') || 'none',
      ]),
    ),
    '',
    '## Routes',
    '',
    'The wind belongs to the route: a link cannot set it.',
    '',
    ...table(
      ['id', 'name', 'length', 'ascent', 'average gradient', 'wind'],
      routes.map(({ id, route: r }) => [
        `\`builtin:${id}\``,
        r.name,
        `${(r.length / 1000).toFixed(1)} km`,
        `${Math.round(r.ascent)} m`,
        `${((r.ascent / r.length) * 100).toFixed(1)} %`,
        r.wind ? windLabel(r.wind).replace(/^Wind /, '') : 'none',
      ]),
    ),
    '',
  ].join('\n');
}

export function builtInsPlugin(version: string): Plugin {
  let base = '/';
  const page = () => builtInsPage(readWorkouts(), buildRoutes('routes'), version);
  // processing every route takes most of a second: the dev server does it again only after a change
  let served: { stamp: string; text: string } | undefined;
  return {
    name: 'trainer-app-built-ins',
    configResolved(c) {
      base = c.base;
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: BUILT_INS_FILE, source: page() });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if ((req.url ?? '').split('?')[0] !== `${base}${BUILT_INS_FILE}`) return next();
        const stamp = stampOf('routes') + stampOf('workouts');
        if (served?.stamp !== stamp) served = { stamp, text: page() };
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.end(served.text);
      });
    },
  };
}
