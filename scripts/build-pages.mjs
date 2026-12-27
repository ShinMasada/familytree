import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

await build({
  root: fileURLToPath(new URL('..', import.meta.url)),
  base: './',
  mode: 'pages',
  build: { outDir: 'dist-pages' },
});

await copyFile(
  new URL('../data/family.json', import.meta.url),
  new URL('../dist-pages/family.json', import.meta.url),
);
