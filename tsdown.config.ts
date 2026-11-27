import { createRequire } from 'node:module';
import { defineConfig } from 'tsdown';

const require = createRequire(import.meta.url);
const VERSION: string = require('./package.json').version;

export default defineConfig([
  {
    name: 'litgraph-antigravity/host',
    entry: { index: 'src/host/index.ts' },
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: false,
    clean: false,
    external: ['@napi-rs/canvas', 'sql.js'],
    define: {
      __LITGRAPH_BUILD__: JSON.stringify(new Date().toISOString()),
      __LITGRAPH_VERSION__: JSON.stringify(VERSION),
    },
    deps: { alwaysBundle: ['unpdf'] },
  },
  {
    name: 'litgraph-antigravity/workbench',
    entry: { app: 'sidecars/workbench/entry-browser.tsx' },
    outDir: 'sidecars/workbench',
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    dts: false,
    clean: false,
    minify: true,
    deps: {
      onlyBundle: false,
      alwaysBundle: [/.*/],
      neverBundle: [],
    },
    define: {
      __LITGRAPH_VERSION__: JSON.stringify(VERSION),
      'process.env.NODE_ENV': '"production"',
    },
    outputOptions: {
      entryFileNames: 'app.js',
    },
  },
]);
