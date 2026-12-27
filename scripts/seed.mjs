// Writes `dev-seed.sql`: made-up riders with races on the race courses, for the development
// project's SQL editor (supabase/README.md). With `-- --me <e-mail>`, that account also gets a
// measured threshold power.
import { writeFileSync } from 'node:fs';
import process from 'node:process';
import { runnerImport } from 'vite';

const load = async (path) => (await runnerImport(path)).module;
const { buildRoutes } = await load('./build/routesPlugin.ts');
const { RACE_COURSES } = await load('./src/courses.ts');
const { routeFromFile } = await load('./src/route.ts');
const { pastOf, TEST_RIDERS, testEfforts, testRace } = await load('./src/testRiders.ts');
const { uploadRow } = await load('./src/uploadRow.ts');

/** As the app gets them, so that the course fingerprints are the same */
const routes = new Map(
  buildRoutes('routes').map((b) => [
    `builtin:${b.id}`,
    routeFromFile(JSON.parse(b.json)).value.route,
  ]),
);

/** Their races go in without trace and par times, to be filled in like earlier uploads */
const UNFILLED = 'Test Frida';

const quote = (v) => `'${String(v).replaceAll("'", "''")}'`;
const value = (v) => {
  if (v === undefined || v === null) return 'null';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return typeof v === 'object' ? `${quote(JSON.stringify(v))}::jsonb` : quote(v);
};
const insert = (row) =>
  `insert into public.races (${Object.keys(row).join(', ')}) values (${Object.values(row).map(value).join(', ')});`;

const now = Date.now();
const out = [
  '-- Test data for the development project only. Made by scripts/seed.mjs; safe to run again.',
  'begin;',
  `do $$ begin
  if to_regclass('public.seed_allowed') is null then
    raise exception 'This project takes no test data. See supabase/README.md.';
  end if;
end $$;`,
  "delete from auth.users where email like '%@seed.invalid';",
];

let races = 0;
for (const [i, r] of TEST_RIDERS.entries()) {
  const id = `5eed0000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
  const email = `rider${i + 1}@seed.invalid`;
  // the empty texts: the sign-in service cannot read a null in these columns
  out.push(
    `insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change) values (${quote(id)}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${quote(email)}, now(), now(), '', '', '', '');`,
    `insert into public.profiles (id, display_name) values (${quote(id)}, ${quote(r.name)});`,
  );
  const efforts = testEfforts(r, now);
  const uploads = [...efforts];
  for (const courseId of RACE_COURSES) {
    const found = testRace(r, courseId, routes.get(courseId), now);
    if (found) uploads.push(found);
  }
  races += uploads.length - efforts.length;
  for (const [n, { upload, verdict }] of uploads.entries()) {
    const past = pastOf(uploads.slice(0, Math.min(n, efforts.length)));
    const row = await uploadRow(id, upload, verdict, past);
    if (r.name === UNFILLED) Object.assign(row, { trace: null, par_times: null });
    out.push(insert(row));
  }
}

const me = process.argv[process.argv.indexOf('--me') + 1];
if (process.argv.includes('--me') && me) {
  // test efforts of the last two days, which measure about 213 W
  const mine = testEfforts({ cp: 213, wprime: 12 }, now + 69 * 86_400_000);
  for (const { upload, verdict } of mine) {
    const row = await uploadRow('', upload, verdict, []);
    const columns = Object.keys(row).filter((k) => row[k] !== undefined && k !== 'rider');
    out.push(
      `insert into public.races (rider, ${columns.join(', ')}) select p.id, ${columns.map((k) => value(row[k])).join(', ')} from auth.users u join public.profiles p on p.id = u.id where u.email = ${quote(me)} on conflict (rider, ride_id) do nothing;`,
    );
  }
}

out.push('commit;', '');
writeFileSync('dev-seed.sql', out.join('\n'));
console.log(
  `dev-seed.sql: ${TEST_RIDERS.length} riders, ${races} races, ${Math.round(out.join('\n').length / 1024)} KB`,
);
