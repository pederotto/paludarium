// Fetching the game's files (util/netfile.js): tries again after a failure, gives up on a try that goes silent, never on one that is slow but alive, and a
// cache does not keep a failure.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getFile, keepGood, NET } from '../src/util/netfile.js';

const nap = (ms) => new Promise((r) => setTimeout(r, ms)), fast = { stallMs: 40, pauseMs: [1, 1] };
const body = (chunks, gap = 0) => new Response(new ReadableStream({ async start(c) { for (const k of chunks) { if (gap) await nap(gap); c.enqueue(new Uint8Array(k)); } c.close(); } }));

test('a file that fails twice comes on the third try, whole', async () => {
  let n = 0;
  const b = await getFile('http://x/a.glb', { ...fast, fetchFn: async () => { if (++n < 3) throw new Error('offline'); return body([[1, 2], [3]]); } });
  assert.deepEqual([...new Uint8Array(b)], [1, 2, 3]); assert.equal(n, 3);
});

test('a request that never answers is given up and tried again; three silences and the file is lost, not the game', async () => {
  let n = 0; const lost = NET.lost.length, t0 = performance.now();
  await assert.rejects(getFile('http://x/models/rock.glb', { ...fast, fetchFn: () => { n++; return new Promise(() => {}); } }), /rock\.glb: nothing arrived/);
  assert.equal(n, 3); assert.ok(performance.now() - t0 < 1000); assert.equal(NET.lost.length, lost + 1); assert.equal(NET.lost.at(-1), 'models/rock.glb'); assert.equal(NET.started, NET.done);
});

test('a slow line that keeps sending is never cut off', async () => {
  const b = await getFile('http://x/slow.glb', { ...fast, stallMs: 60, fetchFn: async () => body(Array.from({ length: 12 }, (_, i) => [i]), 15) });      // 180 ms in all
  assert.equal(b.byteLength, 12);
});

test('a file that is not there is asked for once', async () => {
  let n = 0;
  await assert.rejects(getFile('http://x/no.glb', { ...fast, fetchFn: async () => { n++; return new Response('', { status: 404 }); } }), /HTTP 404/);
  assert.equal(n, 1);
});

test('a cache keeps what came and forgets what failed', async () => {
  const m = new Map(); let n = 0;
  await assert.rejects(keepGood(m, 'a', async () => { n++; throw new Error('no'); })); await nap(0);
  assert.equal(m.has('a'), false);
  assert.equal(await keepGood(m, 'a', async () => { n++; return 7; }), 7); await keepGood(m, 'a', async () => { n++; return 8; });
  assert.equal(n, 2);
  assert.equal(await keepGood(m, 'b', async () => null), null); await nap(0); assert.equal(m.has('b'), false);
});

test('no model is fetched past it: every glTF loader in the game gets its bytes from getFile', () => {
  for (const f of ['render/assets.js', 'render/creatures/glb.js', 'render/creatures/guppymodel.js']) {
    const s = fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
    assert.match(s, /getFile/, f); assert.doesNotMatch(s, /\b(gltf|loader)\.loadAsync\(new URL\(`models|await fetch\(/, f);
  }
});

test('what a save holds and cannot be shown is written back, not dropped', () => {
  for (const f of ['decor', 'plants']) { const s = fs.readFileSync(new URL(`../src/sim/${f}.js`, import.meta.url), 'utf8'); assert.match(s, /this\.kept\.push/, f); assert.match(s, /\.concat\(this\.kept\)/, f); }
});
