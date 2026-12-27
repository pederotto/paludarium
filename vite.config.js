import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import preact from '@preact/preset-vite';
import { metricsCollector } from './tools/metrics-collector.mjs';

// The licences ship with the game (the title's "Credits and licences"): CREDITS.md as it is, served as credits.txt.
const file = (n) => fs.readFileSync(fileURLToPath(new URL(n, import.meta.url)), 'utf8');
const credits = () => ({
  name: 'credits',
  configureServer(s) { s.middlewares.use('/credits.txt', (_, res) => { res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end(file('./CREDITS.md')); }); },
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'credits.txt', source: '\ufeff' + file('./CREDITS.md') }); },
});

// three.js must exist exactly once. `three` (used by camera-controls and
// three-mesh-bvh) is pointed at the WebGPU build, the same build the game
// imports as `three/webgpu`, and three is served as-is instead of being
// pre-bundled into separate copies.
export default defineConfig({
  base: './',
  // metricsCollector adds nothing to the build; it gives `vite dev` and `vite preview` the recorder's endpoint (docs/METRICS.md).
  plugins: [preact(), metricsCollector(), credits()],
  define: { __APP_VERSION__: JSON.stringify(JSON.parse(file('./package.json')).version) },
  resolve: {
    alias: [{ find: /^three$/, replacement: 'three/webgpu' }],
    dedupe: ['three'],
  },
  optimizeDeps: { exclude: ['three', 'three-mesh-bvh', 'camera-controls'] },
  server: { port: 5173, host: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    // Two pages: the game, and the test lab (lab.html, src/lab; index.html sends ?lab there). The lab is not linked from the game.
    rollupOptions: { input: { main: fileURLToPath(new URL('./index.html', import.meta.url)), lab: fileURLToPath(new URL('./lab.html', import.meta.url)) } },
  },
});
