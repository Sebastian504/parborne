// Bundles each server function with the app's code into one file, which is what gets deployed
// (supabase/README.md). The bundles are not kept in the repository.
import { build } from 'vite';

for (const name of ['upload-race']) {
  await build({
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
  console.log(`supabase/functions/${name}/index.js`);
}
