import { build } from 'esbuild';
import { statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

const common = { bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari14'], legalComments: 'none', sourcemap: true };
await build({ ...common, entryPoints: ['src/index.ts'], outfile: 'dist/widget.js' });
await build({ ...common, entryPoints: ['src/demo.ts'], outfile: 'dist/widget-demo.js' });

for (const f of ['dist/widget.js', 'dist/widget-demo.js']) {
  const kb = (n) => (n / 1024).toFixed(1) + ' KB';
  console.log(f, kb(statSync(f).size), 'gzip', kb(gzipSync(readFileSync(f)).length));
}
