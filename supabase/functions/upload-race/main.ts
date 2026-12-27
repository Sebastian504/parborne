/**
 * The upload of one race or ride (FR-30.5, FR-30.6). Bundled with the app's code into `index.js` by
 * `npm run server`, as the server scores a race with the same code as the app.
 *
 * The secret key is read from the variables Supabase provides to its functions.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { setupOf } from '../../../src/bikes';
import { pack, packTrace, unpack } from '../../../src/packed';
import { PAR_VERSION } from '../../../src/par';
import { SPEED_MODEL_VERSION } from '../../../src/physics';
import { courseOf } from '../../../src/race';
import { RACE_COURSES } from '../../../src/courses';
import { routeFromFile } from '../../../src/route';
import {
  invalid,
  judge,
  judgeRide,
  judgeTest,
  raisedBy,
  TEST_ROUTE,
  tracesOf,
  type Past,
  type Upload,
} from '../../../src/serverCheck';

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): void;
};

/** The courses are those the app itself is served with */
const COURSES_AT = 'https://app.parborne.com/routes/';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: CORS });
const refuse = (error: string, status = 422) => reply(status, { error });

function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  return keys ? JSON.parse(keys).default : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

async function courseRoute(id: string) {
  const res = await fetch(`${COURSES_AT}${id.replace(/^builtin:/, '')}.json`);
  if (!res.ok) throw new Error(`the course could not be loaded (${res.status})`);
  const r = routeFromFile(await res.json());
  if (!r.ok) throw new Error(r.error);
  return r.value.route;
}

/** Everything the rider has uploaded, read in pages: the server gives 1000 rows at most */
async function uploadsOf(server: ReturnType<typeof createClient>, rider: string) {
  const PAGE = 1000;
  const all = [];
  for (let from = 0; ; from += PAGE) {
    const page = await server
      .from('races')
      .select('ride_id, kind, ridden_at, seconds, efforts')
      .eq('rider', rider)
      .order('ride_id')
      .range(from, from + PAGE - 1);
    if (page.error) throw new Error(page.error.message);
    all.push(...page.data);
    if (page.data.length < PAGE) return all;
  }
}

/** Rows filled in one call, within a function's share of the processor */
const FILL_ROWS = 20;

/**
 * The trace and par times of races of a course uploaded before they were kept (FR-37.1), worked
 * out from their recordings. Any signed-in rider may ask: it changes nothing that was measured.
 */
async function fill(server: ReturnType<typeof createClient>, courseId: string): Promise<Response> {
  if (!RACE_COURSES.includes(courseId)) return refuse('This is not a race course.');
  const route = await courseRoute(courseId);
  const rows = await server
    .from('races')
    .select('rider, ride_id, rider_mass, bike, cp, wprime_kj, recording')
    .eq('route', courseId)
    .eq('course', courseOf(route))
    .eq('model', SPEED_MODEL_VERSION)
    .eq('par_version', PAR_VERSION)
    .eq('kind', 'race')
    .not('score', 'is', null)
    .not('recording', 'is', null)
    .is('trace', null)
    .limit(FILL_ROWS);
  if (rows.error) throw new Error(rows.error.message);
  let filled = 0;
  for (const row of rows.data) {
    const recording = (await unpack(row.recording)) as { power: (number | null)[] };
    const traces = tracesOf(route, {
      riderMass: row.rider_mass,
      bike: row.bike,
      cp: row.cp,
      wprimeKj: row.wprime_kj,
      power: recording.power,
    });
    if (!traces) continue;
    const saved = await server
      .from('races')
      .update({ trace: await packTrace(traces.trace), par_times: await pack(traces.parTimes) })
      .eq('rider', row.rider)
      .eq('ride_id', row.ride_id);
    if (saved.error) throw new Error(saved.error.message);
    filled++;
  }
  return reply(200, { filled });
}

async function upload(req: Request): Promise<Response> {
  const server = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  const { data: auth } = await server.auth.getUser(token);
  if (!auth?.user) return refuse('You are signed out. Sign in again.', 401);
  const rider = auth.user.id;

  const body = (await req.json().catch(() => null)) as Upload | { fill: string } | null;
  if (body && 'fill' in body) return fill(server, String(body.fill));
  const u = body;
  const why = invalid(u, Date.now());
  if (why || !u) return refuse(why ?? 'Nothing was sent.');

  const profile = await server.from('profiles').select('id').eq('id', rider).maybeSingle();
  if (profile.error) throw new Error(profile.error.message);
  if (!profile.data) return refuse('Choose a display name first.');

  const earlier = await uploadsOf(server, rider);
  if (earlier.some((r) => r.ride_id === u.rideId)) {
    return refuse('This has been uploaded already.', 409);
  }
  const past: Past[] = earlier.map((r) => ({
    kind: r.kind,
    date: Date.parse(r.ridden_at),
    seconds: r.seconds,
    efforts: r.efforts,
  }));

  const test = u.route === TEST_ROUTE;
  // only these are ridden over a course, and keep their seconds
  const onCourse = !test && u.kind !== 'ride';
  const verdict = test
    ? judgeTest(u)
    : onCourse
      ? judge(u, await courseRoute(u.route), past)
      : judgeRide(u);
  if (!verdict.ok) return refuse(verdict.error);
  const s = verdict.scored;
  const setup = onCourse ? setupOf(u.riderMass!, u.bike) : undefined;
  const row = {
    rider,
    ride_id: u.rideId,
    kind: u.kind,
    route: u.route,
    course: u.course ?? '',
    ridden_at: new Date(u.date).toISOString(),
    seconds: verdict.seconds,
    claimed_seconds: u.seconds,
    efforts: verdict.efforts,
    par: s?.par,
    score: s?.score,
    share: s?.share,
    equivalent: s?.equivalent,
    cp: s?.cp,
    wprime_kj: s?.wprimeKj,
    par_version: s?.parVersion,
    unofficial: s?.unofficial,
    model: u.model,
    rider_mass: setup?.riderMass,
    bike: setup?.bike,
    // the figures of the server's own list, never those sent (FR-34.8)
    bike_mass: setup?.bikeMass,
    cda: setup?.cda,
    crr: setup?.crr,
    // only a race's seconds are kept: of any other ride just the best efforts
    recording: onCourse ? await pack({ power: u.power, heartRate: u.heartRate }) : null,
    // what another rider's ghost needs, without the power (FR-37.1)
    trace: verdict.trace ? await packTrace(verdict.trace) : null,
    par_times: s ? await pack(s.parTimes) : null,
    raised: raisedBy(past, {
      kind: u.kind,
      date: u.date,
      seconds: verdict.seconds,
      efforts: verdict.efforts,
    }),
  };
  const saved = await server.from('races').insert(row);
  if (saved.error) throw new Error(saved.error.message);
  return reply(200, {
    seconds: verdict.seconds,
    ...(s && { par: s.par, score: s.score, unofficial: s.unofficial }),
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return refuse('Not found.', 404);
  try {
    return await upload(req);
  } catch (e) {
    console.error(e);
    return refuse('The server could not handle the upload. Try again later.', 500);
  }
});
