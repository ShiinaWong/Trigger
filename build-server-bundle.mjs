// Bundles the orchestration server into a single zero-dependency ESM file.
// The packaged exe spawns this with electron's embedded node — no node_modules
// needed at runtime, which sidesteps asar module-resolution issues entirely.
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';

mkdirSync('server/bundle', { recursive: true });

await build({
  entryPoints: ['server/src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  outfile: 'server/bundle/index.mjs',
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  logLevel: 'warning',
});

console.log('server bundle written to server/bundle/index.mjs');
