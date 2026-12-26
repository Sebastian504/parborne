// Prints `server=true` when something the server is made of changed since the commit given, and
// `server=false` when not. Without a commit to compare with, it says true.
import { execFileSync } from 'node:child_process';
import { relative } from 'node:path';
import process from 'node:process';
import { bundle, FUNCTIONS } from './build-server.mjs';

/** Changes here count whether or not they are part of a bundle */
const ALWAYS = [
  /^supabase\/(migrations|functions)\//,
  /^supabase\/config\.toml$/,
  /^scripts\/build-server\.mjs$/,
];

const since = process.argv[2];

async function changed() {
  if (!since) return true;
  let files;
  try {
    files = execFileSync('git', ['diff', '--name-only', since, 'HEAD'], { encoding: 'utf8' });
  } catch {
    return true;
  }
  const bundled = new Set();
  for (const name of FUNCTIONS) {
    for (const id of await bundle(name)) bundled.add(relative(process.cwd(), id));
  }
  return files
    .split('\n')
    .filter(Boolean)
    .some((f) => bundled.has(f) || ALWAYS.some((p) => p.test(f)));
}

console.log(`server=${await changed()}`);
