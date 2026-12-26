// Bundles each server function with the app's code into one file, which is what gets deployed
// (supabase/README.md). The bundles are not kept in the repository.
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

export const FUNCTIONS = ['upload-race'];

/** Writes the bundle of a function, and returns the files that went into it */
export async function bundle(name) {
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    build: {
      outDir: `supabase/functions/${name}`,
      emptyOutDir: false,
      minify: false,
      target: 'es2022',
      lib: {
        entry: `supabase/functions/${name}/main.ts`,
        formats: ['es'],
        fileName: () => 'index.js',
      },
      rollupOptions: { external: [/^npm:/] },
    },
  });
  return [result].flat().flatMap((r) => r.output.flatMap((chunk) => chunk.moduleIds ?? []));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of FUNCTIONS) {
    await bundle(name);
    console.log(`supabase/functions/${name}/index.js`);
  }
}
