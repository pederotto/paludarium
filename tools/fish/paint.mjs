// The skin of a small fish painted from what a fish's skin is, not from a photograph: scales in the species' own counts, lying over each
// other like tiles from head to tail; under them the guanine platelets that make a flank silver; pigment cells as fine dots; fins as clear
// membrane held up by bony rays that fork toward the rim. Three pictures come out, all in the atlas of shape.mjs:
//   colour   sRGB + alpha (alpha: how dense a fin is; 1 on the skin)
//   normal   tangent space, OpenGL: each scale leans a little and in its own way, so a flank glitters scale by scale as the fish turns
//   surface  R structural colour (shifts with the angle), G roughness, B silver (render/creatures/material.js `fishSkin`)
import { clamp01, sm, sOf } from './shape.mjs';
import { gillEdge, preEdge } from './heads.mjs';

export const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const rnd = (x, y = 0, z = 0) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 ^ 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, z = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (rnd(xi, yi, z) * (1 - a) + rnd(xi + 1, yi, z) * a) * (1 - b) + (rnd(xi, yi + 1, z) * (1 - a) + rnd(xi + 1, yi + 1, z) * a) * b;
}
// Nearest random dot of a grid with one dot a cell: [distance in cells, its own random number].
export function dots(x, y, seed = 0, jitter = 0.8) {
  let d = 9, id = 0; const xi = Math.floor(x), yi = Math.floor(y);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const cx = xi + i, cy = yi + j, px = cx + 0.5 + (rnd(cx, cy, seed) - 0.5) * jitter, py = cy + 0.5 + (rnd(cx, cy, seed + 7) - 0.5) * jitter, q = Math.hypot(x - px, y - py);
    if (q < d) { d = q; id = rnd(cx, cy, seed + 13); }
  }
  return [d, id];
}

// The scale a point of the skin shows. Coordinates in scales: x along the body (tailward), y across the rows. Every scale is a rounded plate whose
// front lies under the one before it, so at any point the FRONTMOST plate that still reaches there is the one on top.
export function scaleAt(x, y) {
  let best = null;
  const yi = Math.floor(y);
  for (let j = yi - 1; j <= yi + 1; j++) {
    const off = (j & 1) * 0.5, xi = Math.floor(x - off);
    for (let i = xi - 1; i <= xi + 1; i++) {
      const lx = x - (i + off), ly = y - (j + 0.5), d = Math.hypot(lx, ly / 0.8);
      if (d < 1 && (!best || i + off < best.cx)) best = { cx: i + off, lx, ly, d, i, j };
    }
  }
  return best;
}
// Bony plates (corydoras): one tall plate from the midline to the back (or the belly), rows of them end to end, edges combed.
export function plateAt(x, y, yMid) {
  const up = y < yMid, slant = (up ? 1 : -1) * (y - yMid) * 1.1, xx = x + slant + (up ? 0 : 0.4), i = Math.floor(xx), lx = xx - i;
  return { lx, i, j: up ? 0 : 1, dm: Math.abs(y - yMid) };
}

// Arc length round the half ring at s, from the ridge of the back (0) to the belly (1), by angle.
export function girth(body, n = 96, m = 96) {
  const T = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n, a = [0]; let p = body.point(Math.max(s, 1e-3), 0);
    for (let k = 1; k <= m; k++) { const q = body.point(Math.max(s, 1e-3), (k / m) * Math.PI); a.push(a[k - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; }
    T.push(a);
  }
  return (s, th) => {
    const x = clamp01(s) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, y = clamp01(th / Math.PI) * m, k = Math.min(m - 1, Math.floor(y)), u = y - k;
    const f = (r) => (r[k] + (r[k + 1] - r[k]) * u) / r[m], len = T[i][m] + (T[i + 1][m] - T[i][m]) * t;
    return [f(T[i]) + (f(T[i + 1]) - f(T[i])) * t, len];
  };
}

export function paintAtlas(sp, mesh, rects, size) {
  const { body, fins } = mesh, W = size, H = size, col = new Uint8Array(W * H * 4), nrm = new Uint8Array(W * H * 3), srf = new Uint8Array(W * H * 3);
  const put = (x, y, c, a, gs, gt, iri, rough, silver) => {
    const i = y * W + x;
    for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.round(clamp01(c[k]) * 255);
    col[i * 4 + 3] = Math.max(2, Math.round(clamp01(a) * 255));
    const l = Math.hypot(gs, gt, 1);                                          // (slopes along +u and +v of the picture → an OpenGL normal)
    nrm[i * 3] = Math.round((-gs / l * 0.5 + 0.5) * 255); nrm[i * 3 + 1] = Math.round((gt / l * 0.5 + 0.5) * 255); nrm[i * 3 + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
    srf[i * 3] = Math.round(clamp01(iri) * 255); srf[i * 3 + 1] = Math.round(clamp01(rough) * 255); srf[i * 3 + 2] = Math.round(clamp01(silver) * 255);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, sp.flat ?? [0.5, 0.5, 0.5], 1, 0, 0, 0, 0.5, 0);
  const PAD = 5, each = (r, fn) => {                                             // every pixel of a rectangle and a margin round it, as 0 … 1 inside
    const x0 = r[0] * W, y0 = r[1] * H, x1 = r[2] * W, y1 = r[3] * H;
    for (let y = Math.max(0, Math.floor(y0 - PAD)); y < Math.min(H, y1 + PAD); y++) for (let x = Math.max(0, Math.floor(x0 - PAD)); x < Math.min(W, x1 + PAD); x++) fn(x, y, clamp01((x + 0.5 - x0) / (x1 - x0)), clamp01((y + 0.5 - y0) / (y1 - y0)));
  };

  // ---- the body
  const G = girth(body), S = sp.scales, relief = S.relief ?? 1, gill = sp.gill ?? 0.26, gillAt = (v) => gillEdge(gill, v), HD = sp.head ?? {};
  each(rects.body, (px, py, u, vv) => {
    const s = sOf(u), th = vv * Math.PI, v = Math.cos(th), [q, len] = G(s, th), g = gillAt(v), trunk = sm(g - 0.004, g + 0.012, s);
    const cm = [s * body.SL, q * len];                                            // where on the skin, in cm
    let gs = 0, gt = 0, rim = 0, own = 0.5, k = null;
    if (S.kind === 'plates') {
      const p = plateAt((s - gill) / (0.74 / S.n), q, S.mid ?? 0.48); k = p; own = rnd(p.i, p.j, 5);
      const e = Math.min(p.lx, 1 - p.lx), seam = 1 - sm(0.0, 0.16, 1 - p.lx), m = 1 - sm(0.0, 0.012, p.dm);
      rim = Math.max(seam, m * 0.8); gs = 0.05 + (own - 0.5) * 0.06 - 0.32 * seam; gt = (rnd(p.i, p.j, 9) - 0.5) * 0.06;
    } else if (S.kind !== 'none') {
      const c = scaleAt((s - gill) / ((1 - gill) / S.n), q * S.rows + 0.5); k = c;
      if (c) {
        own = rnd(c.i, c.j, 5); const e = 1 - c.d; rim = 1 - sm(0.0, 0.2, e);
        const r1 = rnd(c.i, c.j, 9) - 0.5, r2 = rnd(c.i, c.j, 21) - 0.5, edge = (1 - sm(0.0, 0.16, e)) * 0.2;
        gs = 0.045 + r1 * 0.12 - edge * (c.lx / Math.max(c.d, 0.01)); gt = r2 * 0.1 - edge * (c.ly / 0.8 / Math.max(c.d, 0.01));
      }
    }
    gs *= trunk * relief; gt *= trunk * relief; rim *= trunk;
    const P = sp.paint({ s, v, q, cm, own, rim, trunk, gill: g, k, th });
    let c = P.c, silver = P.silver ?? 0, iri = P.iri ?? 0, rough = P.rough ?? 0.42;
    c = mix(c, [c[0] * 0.35, c[1] * 0.35, c[2] * 0.38], rim * (P.net ?? 0.35));                 // (pigment gathers along the scales' free edges)
    const tw = 1 + (own - 0.5) * 0.09 * trunk; c = c.map((t) => t * tw);
    silver *= 1 - rim * 0.35;
    if (P.dots) { const [d, id] = dots(cm[0] * (P.dotN ?? 60), cm[1] * (P.dotN ?? 60), 3); const m = (1 - sm(0.12, 0.27, d)) * (id < P.dots ? 1 : 0); c = mix(c, [0.07, 0.06, 0.05], m * 0.75); silver *= 1 - m; iri *= 1 - m * 0.7; }
    // gill cover (its edge is real, tools/fish/headcut.mjs): a soft shade on the shoulder behind it, a thin pale rim; the bones under the skin of the
    // head show as soft plates: the preopercle's groove, the lines that fan over the opercle, the ring round the eye
    const de = (s - g) * body.SL / body.SL, below = 1 - sm(0.42, 0.6, v), sh = de > 0 ? Math.exp(-de / 0.012) * below : 0, rm = de <= 0 ? Math.exp(-((de + 0.004) ** 2) / (2 * 0.003 ** 2)) * below : 0;
    c = mix(c, c.map((t) => t * 0.45), sh * (sp.gillLine ?? 0.55)); c = mix(c, c.map((t) => Math.min(1, t * 1.25 + 0.02)), rm * 0.5); silver *= 1 - sh * 0.7;
    if (s < g + 0.002) {
      const pre = preEdge(gill, v), dp = s - pre, on = sm(-0.95, -0.7, v) * (1 - sm(0.3, 0.55, v)), cp = Math.exp(-(dp * dp) / (2 * 0.0045 ** 2)) * on, op = sm(0, 0.02, dp) * on;
      c = mix(c, c.map((t) => t * 0.6), cp * 0.45); gs += -cp * Math.sign(dp) * 0.1;
      // (growth lines of the opercle, struck round its upper corner; fine pits of the lateral line's canals on the cheek)
      const zz = s - pre, yy = (v - 0.45) * body.at(s).h / body.SL, rr = Math.hypot(zz, yy), wave = Math.sin(rr * 420 + noise(s * 90, v * 12) * 2.2); gs += op * wave * 0.03; gt += op * wave * 0.03; c = c.map((t) => t * (1 + 0.035 * wave * op));
      const [dq, iq] = dots(cm[0] * 26 / body.SL * 2.7, cm[1] * 26 / body.SL * 2.7, 17, 0.6), pit = (1 - sm(0.05, 0.13, dq)) * (iq < 0.3 ? 1 : 0) * (1 - op) * sm(0.03, 0.06, s); c = mix(c, c.map((t) => t * 0.75), pit * 0.35);
      const mott = noise(cm[0] * 55 / body.SL, cm[1] * 55 / body.SL, 3) - 0.5; c = c.map((t) => t * (1 + 0.12 * mott)); silver *= 1 - 0.25 * Math.max(0, mott) * 2;
    }
    // the lips: soft skin without silver along the line of the teeth
    const M = sp.mouth; if (!HD.noMouth && s < M.len * 1.15) { const b0 = body.at(Math.max(s, 0.003)), bm = body.at(Math.max(M.len, 0.03)), yl = bm.cy + bm.h * (M.v - M.drop * (s / M.len)), dm = Math.abs(b0.cy + b0.h * v - yl) / body.SL, lp = (1 - sm(0.006, 0.0125, dm)) * (1 - sm(M.len * 0.9, M.len * 1.12, s)); c = mix(c, HD.lipColor != null ? mix(c, hex(HD.lipColor), 0.75) : c.map((t) => t * 0.7), lp * 0.8); silver *= 1 - lp; iri *= 1 - lp; rough = rough + (0.34 - rough) * lp; const cr = Math.exp(-((dm / 0.0022) ** 2)) * (1 - sm(M.len, M.len * 1.1, s)); c = mix(c, c.map((t) => t * 0.3), cr * 0.7); }
    const Nn = sp.nostril; if (Nn) { const dn = Math.hypot((s - Nn[0]) * body.SL, (v - Nn[1]) * body.at(s).h) / body.SL; c = mix(c, c.map((t) => t * 0.2), (1 - sm(0.004, 0.009, dn)) * 0.8); }
    // the ring of the orbit
    for (const e of sp.eyes) { const b = body.at(e.s), dz = (s - e.s) * body.SL, a0 = G(e.s, e.th * Math.PI), a1 = G(e.s, th), d = Math.hypot(dz, (a1[0] - a0[0]) * a0[1]) / (e.r * body.SL * Math.sqrt(1 - (e.sink ?? 0.6) ** 2)), o = Math.exp(-((d - 1.03) ** 2) / 0.012); c = mix(c, c.map((t) => t * 0.4), o * 0.5); if (d < 1) { c = mix(c, hex(e.ring), 0.8); silver = Math.max(silver, 0.35); gs *= 0.2; gt *= 0.2; } }
    put(px, py, c, 1, gs, gt, iri, rough, silver);
  });
  each(rects.ring, (px, py) => put(px, py, hex(sp.eyes[0].ring), 1, 0, 0, 0, 0.25, 0.7));
  each(rects.extra, (px, py) => put(px, py, hex(sp.extraColor ?? 0xb0a080), 1, 0, 0, 0, 0.5, 0));

  // ---- the fins
  for (const f of fins) {
    const r = rects[f.name]; if (!r) continue;
    const skin = (s, v) => sp.paint({ s, v, q: Math.acos(Math.max(-1, Math.min(1, v))) / Math.PI, cm: [s * body.SL, 0], own: 0.5, rim: 0, trunk: 1, gill, k: null, th: 0 }).c;         // (the body's own colour where the fin leaves it)
    const rootAt = (a) => (f.kind === 'tail' ? skin(0.985, 1 - 2 * a) : f.kind === 'median' ? skin(f.s0 + (f.s1 - f.s0) * a, f.side > 0 ? 0.97 : -0.97) : skin(f.s, Math.cos(f.th * Math.PI)));
    const n = f.rays, dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), F = f.look ?? {}, mem = F.membrane ?? 0.16, solid = F.ray ?? 0.62, wide = (F.width ?? 0.0055) * body.SL * 0.5;
    each(r, (px, py, b, a) => {
      const len = f.lenAt(a), A = a * n, i = Math.min(n - 1, Math.floor(A)), fr = A - i - 0.5, sp1 = dist(f.P(clamp01(a - 0.5 / n), b), f.P(clamp01(a + 0.5 / n), b));
      const x = fr * sp1, fork = sm(0.35, 0.95, b), fork2 = sm(0.68, 1.0, b), lead = i < (F.lead ?? 1);
      let d = 9, sg = 0; for (const o of lead ? [0] : [-0.235 * fork - 0.115 * fork2, -0.235 * fork + 0.115 * fork2, 0.235 * fork - 0.115 * fork2, 0.235 * fork + 0.115 * fork2]) { const dd = x - o * sp1; if (Math.abs(dd) < Math.abs(d)) { d = dd; sg = Math.sign(dd); } }
      const w = Math.max(wide * (lead ? F.spine ?? 1.7 : 1) * (1 - 0.62 * b), (dist(f.P(a, 0), f.P(a, 1)) / ((r[2] - r[0]) * W)) * 0.7), ray = 1 - sm(w * 0.5, w * 1.5, Math.abs(d));
      const joint = lead ? 1 : 0.86 + 0.14 * sm(0.2, 0.45, Math.abs(((b * len) / (0.022 * body.SL)) % 1 - 0.5));
      const C = f.paint ? f.paint({ a, b, ray, i, n, fr, len }) : {}, base = C.c ?? hex(F.color ?? 0xb8c4c4), rayC = C.rayC ?? hex(F.rayColor ?? 0x6a7270);
      let al = (C.membrane ?? mem) + ((C.ray ?? solid) - (C.membrane ?? mem)) * ray * joint;
      const root = Math.exp(-((Math.max(0, b * len - (f.kind === 'tail' ? 0.034 * body.SL : 0)) / ((F.sheath ?? 0.022) * body.SL)) ** 2)); al = al + (0.98 - al) * root;               // (skin and scales run a little way up the rays)
      const notch = (F.notch ?? 0.035) * clamp01(Math.abs(d) / (0.13 * sp1)) ** 2;                                                  // (every fork of a ray ends in its own fine tip)
      al *= 1 - sm(0.9, 1.0, b + notch);
      al *= sm(0, 0.35 / n, a) * (1 - sm(1 - 0.35 / n, 1, a) * 0.8);
      const c = mix(mix(base, rayC, ray * (C.rayMix ?? 0.75)), C.root ?? rootAt(a), root), sl = ray > 0 ? -sg * ray * (1 - ray) * 4 * 0.28 : 0;
      put(px, py, c, al, 0, sl, C.iri ?? 0, 0.36, C.silver ?? 0);
    });
  }
  return { col, nrm, srf };
}
