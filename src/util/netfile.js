// Fetching the game's files so that one bad moment on the network does not cost the visit (25 Dec 2026). Every file had one try and no time limit: a file that
// never answered left the loading screen up for ever, one that failed stayed failed until the page was reloaded.
//   getFile(url)  the file's bytes: up to three tries, a pause between them; a try is given up when nothing arrives for STALL_MS (a slow line that keeps
//                 sending is never cut off). A file that is not there (404 and its like) is not asked for again.
//   NET           what the loading screen shows: files asked for and done, bytes, when the last ones came, and the files that were lost
//   keepGood(map, key, make)  a cache of promises that forgets the ones that failed (or came to null), so the next one who asks tries again
// Pure apart from fetch and the clock, both of which a test can hand in.
export const STALL_MS = 12000, TRIES = 3, PAUSE_MS = [400, 1500];
export const NET = { started: 0, done: 0, bytes: 0, last: 0, lost: [] };

const clock = () => globalThis.performance?.now() ?? Date.now();
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
class Gone extends Error {}

async function once(url, stallMs, fetchFn) {
  const ctl = new AbortController(); let timer = 0;
  // (the stall ends the try even when the request itself does not answer the abort)
  let stop; const stalled = new Promise((_, no) => { stop = no; });
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => { stop(new Error('nothing arrived for ' + stallMs / 1000 + ' s')); ctl.abort(); }, stallMs); };
  alive();
  const read = async () => {
    const r = await fetchFn(url, { signal: ctl.signal });
    if (!r.ok) throw r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429 ? new Gone('HTTP ' + r.status) : new Error('HTTP ' + r.status);
    alive();
    if (!r.body?.getReader) { const b = await r.arrayBuffer(); NET.bytes += b.byteLength; return b; }
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value); n += value.byteLength; NET.bytes += value.byteLength; NET.last = clock(); alive();
    }
    const out = new Uint8Array(n); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.byteLength; }
    return out.buffer;
  };
  const work = read(); work.catch(() => {});                           // (after a stall its own late failure is nobody's news)
  try { return await Promise.race([work, stalled]); } finally { clearTimeout(timer); }
}

export async function getFile(url, { tries = TRIES, stallMs = STALL_MS, pauseMs = PAUSE_MS, fetchFn = (...a) => globalThis.fetch(...a) } = {}) {
  NET.started++; NET.last = clock();
  for (let i = 0; ; i++) {
    try {
      const b = await once(url, stallMs, fetchFn);
      NET.done++; NET.last = clock();
      return b;
    } catch (e) {
      if (i + 1 >= tries || e instanceof Gone) {
        NET.done++; NET.last = clock(); NET.lost.push(String(url).split('/').slice(-2).join('/'));
        throw new Error(`${String(url).split('/').pop()}: ${e.message}`);
      }
      await nap(pauseMs[Math.min(i, pauseMs.length - 1)]);
    }
  }
}

export function keepGood(map, key, make) {
  if (!map.has(key)) {
    const p = Promise.resolve(make());
    map.set(key, p);
    p.then((v) => { if (v == null && map.get(key) === p) map.delete(key); }, () => { if (map.get(key) === p) map.delete(key); });
  }
  return map.get(key);
}
