// A frog's way up (and down) as a line of contact points, each with the outward normal of what is under its belly there: soil, bark, a stem, a leaf,
// the background relief, the pane. The body goes along it by its limbs alone (owner's Movement rule): util/climb.js climbStep gives the advance and the yaw
// of this tick, and nothing here moves it otherwise, except that its belly is held to the line while its limbs work. Pure arithmetic, no world:
// tests/climbroute.test.mjs. Built by Animals.perchRoute and startExit, walked by Animals.perchFrog.
import { surfaceFrame, steadyNormal } from '../util/contain.js';
import { climbStep, CLIMB } from '../util/climb.js';
import { rand } from '../util/rng.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (d) => { d = (d + Math.PI) % (Math.PI * 2); return (d < 0 ? d + Math.PI * 2 : d) - Math.PI; };
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l }; };
const _f = new Array(9), _g = new Array(9);

// The heading on a surface with normal n that points along (dx, dy, dz), as Animals.draw turns UP onto n and then the heading.
export function headingOn(n, dx, dy, dz) {
  surfaceFrame(n.x, n.y, n.z, 0, _g);
  return Math.atan2(dx * _g[3] + dy * _g[4] + dz * _g[5], dx * _g[0] + dy * _g[1] + dz * _g[2]);
}

// The heading after the surface under the body has turned from n0 to n1, the body tipped with it and not turned about itself: a frog facing a wall, tipped
// onto it, faces up. (Its forward axis taken through the shortest turn that takes n0 to n1.)
export function carryYaw(n0, n1, yaw) {
  const cx = n0.y * n1.z - n0.z * n1.y, cy = n0.z * n1.x - n0.x * n1.z, cz = n0.x * n1.y - n0.y * n1.x, c = n0.x * n1.x + n0.y * n1.y + n0.z * n1.z;
  if (cx * cx + cy * cy + cz * cz < 1e-14 || c < -0.9999) return yaw;
  surfaceFrame(n0.x, n0.y, n0.z, yaw, _f);
  const [fx, fy, fz] = _f, k = (cx * fx + cy * fy + cz * fz) / (1 + c);
  return headingOn(n1, c * fx + cy * fz - cz * fy + k * cx, c * fy + cz * fx - cx * fz + k * cy, c * fz + cx * fy - cy * fx + k * cz);
}

// The normal of a line that climbs along d against something whose open side is `out` (level, unit): up where the line is level, `out` where it is
// plumb, between the two on a slope, and always square to the line.
export function rideNormal(d, out) {
  const u = unit(d.x, d.y, d.z), level = Math.max(0, Math.hypot(u.x, u.z)), nx = out.x * u.y, ny = level, nz = out.z * u.y, k = nx * u.x + ny * u.y + nz * u.z;
  const n = unit(nx - k * u.x, ny - k * u.y, nz - k * u.z);
  return Math.hypot(nx - k * u.x, ny - k * u.y, nz - k * u.z) < 1e-4 ? { x: out.x, y: 0, z: out.z } : n;
}

// How a body gets from level ground onto something plumb (a pane, a stem, the relief): it rears up against it, the snout running up it while the hind end
// comes in. `foot`: { x, y, z } on that thing's surface at the height of the ground; `out`: its outward normal (unit); `reach`: from the middle of the
// body to its further end. The points from the ground side to the plumb, each with its normal and `f`, the way the body lies (its middle moves like the middle
// of a ladder set up against a wall, not along its own axis); the same ones serve head first on the way down.
// `rise`: how high the middle has come when it is plumb (less than `reach` under a low perch); `from`: the height of the ground where it starts, `reach` out.
// `down`: a way that lets itself down it onto the ground (over a pane and down on the far side): the same points from the plumb to the ground, head first.
export function mountArc(foot, out, reach, V, { rise = reach, from = foot.y, steps = 4, down = false } = {}) {
  const pts = [], o = unit(out.x, 0, out.z);
  for (let k = 0; k <= steps; k++) {
    const t = k / steps * Math.PI / 2, c = Math.cos(t), s = Math.sin(t), q = V(foot.x + o.x * reach * c, foot.y + rise * s + (from - foot.y) * c, foot.z + o.z * reach * c);
    q.n = V(o.x * s, c, o.z * s); q.f = down ? V(o.x * c, -s, o.z * c) : V(-o.x * c, s, -o.z * c); q.arc = true; pts.push(q);
  }
  return down ? pts.reverse() : pts;
}

// Every point gets its normal (those that have none from the way the line runs, against `out`), and the normals are evened out over `span` cm of the line,
// so a body is not rocked by every bump of a bark. Points marked `ground` keep theirs. And every point gets `f`, the way a body going along the line lies there
// (up the line; reversed on the way down): the line's own direction in the plane of the surface, or what mountArc gave it.
export function dressRoute(path, out, V, span = 1.2) {
  // (where the line turns back on itself, the top of a pane it goes up and down again, the point stands twice: the end of the way up, the start of the way down)
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1], q = path[i], b = path[i + 1], u = unit(q.x - a.x, q.y - a.y, q.z - a.z), v = unit(b.x - q.x, b.y - q.y, b.z - q.z);
    if (q.f || u.x * v.x + u.y * v.y + u.z * v.z > -0.7) continue;
    const t = V(q.x, q.y, q.z); t.n = q.n; t.f = V(v.x, v.y, v.z); q.f = V(u.x, u.y, u.z); path.splice(++i, 0, t);
  }
  const n = path.length, raw = path.map((q, i) => {
    if (q.n) return q.n;
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], r = rideNormal({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, out); return r;
  });
  const cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y, path[i].z - path[i - 1].z));
  path.forEach((q, i) => {
    if (q.ground || q.hold) { q.n = V(raw[i].x, raw[i].y, raw[i].z); return; }
    let x = 0, y = 0, z = 0;
    for (let j = 0; j < n; j++) { const w = 1 - Math.abs(cum[j] - cum[i]) / span; if (w > 0) { x += raw[j].x * w; y += raw[j].y * w; z += raw[j].z * w; } }
    const u = unit(x, y, z); q.n = V(u.x, u.y, u.z);
  });
  // (where the line leaves the surface nearly straight along its normal, over the rim of a leaf that tilts away, its direction there says little: the body
  // goes on the way it was already lying, tipped over with the surface)
  const w = [], over = (from, q) => { const h = carryYaw(from.n, q.n, headingOn(from.n, from.f.x, from.f.y, from.f.z)); surfaceFrame(q.n.x, q.n.y, q.n.z, h, _f); return { x: _f[0], y: _f[1], z: _f[2] }; };
  path.forEach((q, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], d = q.f ?? unit(b.x - a.x, b.y - a.y, b.z - a.z), k = d.x * q.n.x + d.y * q.n.y + d.z * q.n.z;
    const p = { x: d.x - k * q.n.x, y: d.y - k * q.n.y, z: d.z - k * q.n.z }; w[i] = Math.hypot(p.x, p.y, p.z); q.f = V(p.x, p.y, p.z);
  });
  let best = 0; for (let i = 1; i < n; i++) if (w[i] > w[best] + 0.05) best = i;
  const settle = (i, j) => { const q = path[i], c = w[i] < 0.75 && j >= 0 && j < n ? over(path[j], q) : null, u = c ? unit(q.f.x + (1 - w[i]) * c.x, q.f.y + (1 - w[i]) * c.y, q.f.z + (1 - w[i]) * c.z) : unit(q.f.x, q.f.y, q.f.z); q.f = V(u.x, u.y, u.z); };
  settle(best, -1); for (let i = best + 1; i < n; i++) settle(i, i - 1); for (let i = best - 1; i >= 0; i--) settle(i, i + 1);
  return path;
}

// The line's running length at each point (cm).
export function routeLength(path) {
  const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y, path[i].z - path[i - 1].z));
  return cum;
}

// The point of the line at running length s, and its normal: { x, y, z, n }.
export function routeAt(path, cum, s, o = {}) {
  s = clamp(s, 0, cum[cum.length - 1]); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
  const a = path[i - 1], b = path[i], l = cum[i] - cum[i - 1], t = l > 1e-9 ? (s - cum[i - 1]) / l : 1, na = a.n ?? b.n, nb = b.n ?? a.n;
  o.x = a.x + (b.x - a.x) * t; o.y = a.y + (b.y - a.y) * t; o.z = a.z + (b.z - a.z) * t;
  o.n = unit(na.x + (nb.x - na.x) * t, na.y + (nb.y - na.y) * t, na.z + (nb.z - na.z) * t); o.ground = !!(a.ground && b.ground);
  return o;
}

// The way a body lies along the line at running length s, going up it: the direction of the stretch in the plane of the surface; what its ends say (`f`) on an
// arc, and where the stretch leaves the surface nearly along its normal. { n, f }, unit.
function lieAt(path, cum, s) {
  s = clamp(s, 0, cum[cum.length - 1]); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
  const a = path[i - 1], b = path[i], l = cum[i] - cum[i - 1], t = l > 1e-9 ? (s - cum[i - 1]) / l : 1, m = (u, v) => u + (v - u) * t;
  const n = unit(m(a.n.x, b.n.x), m(a.n.y, b.n.y), m(a.n.z, b.n.z)); let f = { x: m(a.f.x, b.f.x), y: m(a.f.y, b.f.y), z: m(a.f.z, b.f.z) };
  if (!(a.arc && b.arc) && l > 1e-6) {
    const dx = (b.x - a.x) / l, dy = (b.y - a.y) / l, dz = (b.z - a.z) / l, k = dx * n.x + dy * n.y + dz * n.z;
    if (Math.abs(k) < 0.7) f = { x: dx - k * n.x, y: dy - k * n.y, z: dz - k * n.z };
  }
  return { n, f: unit(f.x, f.y, f.z) };
}

// Its side axis at running length s (the way a growing yaw turns it), even from stretch to stretch: n x f.
function sideAt(path, cum, s) {
  s = clamp(s, 0, cum[cum.length - 1]); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
  const a = path[i - 1], b = path[i], l = cum[i] - cum[i - 1], t = l > 1e-9 ? (s - cum[i - 1]) / l : 1, m = (u, v) => u + (v - u) * t;
  const nx = m(a.n.x, b.n.x), ny = m(a.n.y, b.n.y), nz = m(a.n.z, b.n.z), fx = m(a.f.x, b.f.x), fy = m(a.f.y, b.f.y), fz = m(a.f.z, b.f.z);
  return unit(ny * fz - nz * fy, nz * fx - nx * fz, nx * fy - ny * fx);
}

const onArc = (path, cum, s) => { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; return !!(path[i - 1].arc && path[i].arc); };

const _q = {};
export const HOLD = 10;           // 1/s: how fast a belly off its line is brought back to it, only while the limbs work
export const HOLD_MAX = 2.5;      // cm/s at most

// One tick along the line. The body is where it is ALONG the line, BESIDE it and OFF the surface (R.s, R.side, R.off): its limbs' advance goes into the first two
// by the way it faces, its grip closes the third, and its place in the world follows from them. So it cannot lose the line, circle a point of it or go through what
// it climbs, and rearing up against a pane its middle goes the way of the arc while its limbs do the work.
// body: { pos, yaw } (changed in place; what else moved it since the last tick, a push, is taken in); R: { path, cum, s, dir (1 up | -1 down), nn (its frame's
// normal, steadied) }; cl: util/climb.js state. Returns { adv, left (cm of the line still to go), n (the frame's normal), act, there: at its end, lying as the
// surface does, its limbs at rest }.
export function routeStep(body, R, cl, { bodyLen = 3, urgency = 0.6, rnd = rand } = {}, dt) {
  const { path } = R, p = body.pos;
  const cum = R.cum ??= (path[0].f || dressRoute(path, { x: 0, y: 0, z: 1 }, (x, y, z) => ({ x, y, z })), routeLength(path)), all = cum[cum.length - 1], end = R.dir < 0 ? 0 : all;
  // (where the line turns back on itself: it goes right up to there, turns round, and does not slip back onto the stretch before it)
  const turns = R.turns ??= cum.filter((c, i) => i && c - cum[i - 1] < 1e-9 && path[i].f.x * path[i - 1].f.x + path[i].f.y * path[i - 1].f.y + path[i].f.z * path[i - 1].f.z < 0);
  if (R.way !== R.dir) { R.way = R.dir; R.from = R.dir > 0 ? 0 : all; }
  let s = R.s ?? 0, side = R.side ?? 0, off = R.off ?? 0;
  const next = () => { let e = end; for (const c of turns) if (R.dir > 0 ? c > s + 1e-9 && c < e : c < s - 1e-9 && c > e) e = c; return e; };
  const at0 = routeAt(path, cum, s, _q), was = R.last ?? { x: at0.x, y: at0.y, z: at0.z };
  let ex = p.x - was.x, ey = p.y - was.y, ez = p.z - was.z;
  if (ex || ey || ez) {
    const { n, f } = lieAt(path, cum, s), b = sideAt(path, cum, s), al = clamp(ex * f.x + ey * f.y + ez * f.z, -1, 1), to = next();
    side += ex * b.x + ey * b.y + ez * b.z; off += ex * n.x + ey * n.y + ez * n.z; s = R.dir > 0 ? clamp(s + al, R.from, to) : clamp(s + al, to, R.from);
  }
  const lie = lieAt(path, cum, s + R.dir * 1e-6), nn = R.nn ??= steadyNormal(null, [lie.n.x, lie.n.y, lie.n.z], dt), n0 = { x: nn.n[0], y: nn.n[1], z: nn.n[2] };
  // The heading: the way the line runs from here to half a body ahead (each stretch laid back into the plane it is in now, as a strip of paper is laid flat round an
  // edge, the near ones counting most), turned toward the line by how far it is beside it.
  const L = Math.max(0.5, bodyLen * 0.4), stop = next(), yawOn = (o, d) => carryYaw(o.n, n0, headingOn(o.n, d * o.f.x, d * o.f.y, d * o.f.z)); let sx = 0, sz = 0;
  for (let k = 0; k < 5; k++) { const c = R.dir * (s + R.dir * L * k / 4 - stop) > 0 ? stop - R.dir * 1e-6 : s + R.dir * (L * k / 4 + 1e-6), y = yawOn(lieAt(path, cum, c), R.dir), w = 1 - k * 0.2; sx += w * Math.sin(y); sz += w * Math.cos(y); }
  const left = Math.abs(end - s), err = wrap(Math.atan2(sx, sz) - Math.atan2(R.dir * side, L) - (body.yaw ?? 0));
  const tips = lie.n.x * n0.x + lie.n.y * n0.y + lie.n.z * n0.z < 0.985, go = left > 0.12 || tips ? 1 : 0;      // (at its end, it steps on until it lies as the surface there does)
  const m = climbStep(cl, { rnd, go, steer: clamp(err / CLIMB.yawPulse, -1, 1), urgency, bodyLen }, dt);
  body.yaw = (body.yaw ?? 0) + (Math.abs(m.dyaw) > Math.abs(err) ? err : m.dyaw);
  if (!cl.act) { R.s = s; R.side = side; R.off = off; R.last = { x: p.x, y: p.y, z: p.z }; return { adv: 0, left, n: n0, act: 0, there: left <= 0.15 && !tips }; }
  const adv = Math.min(left, m.adv * Math.max(0, Math.cos(err))), phi = body.yaw - yawOn(lie, 1), to = s + adv * Math.cos(phi), s1 = R.dir > 0 ? clamp(to, R.from, stop) : clamp(to, stop, R.from);
  if (Math.abs(s1 - stop) < 1e-9 && stop !== end) R.from = stop;
  side += adv * Math.sin(phi); off -= clamp(off * Math.min(1, dt * HOLD), -HOLD_MAX * dt, HOLD_MAX * dt);
  const at = routeAt(path, cum, s1, _q), b = sideAt(path, cum, s1);
  p.x = at.x + b.x * side + at.n.x * off; p.y = at.y + b.y * side + at.n.y * off; p.z = at.z + b.z * side + at.n.z * off;
  R.s = s1; R.side = side; R.off = off; R.last = { x: p.x, y: p.y, z: p.z };
  // the body tips with the surface as it goes over it
  const arc = onArc(path, cum, s1); steadyNormal(nn, [at.n.x, at.n.y, at.n.z], dt, arc ? 0 : 0.03, arc ? 12 : 5, arc ? 40 : 12);      // (rearing up, it tips just as far as it has come)
  const n1 = { x: nn.n[0], y: nn.n[1], z: nn.n[2] }; body.yaw = carryYaw(n0, n1, body.yaw);
  return { adv, left: Math.abs(end - s1), n: n1, act: 1, there: false };
}

// Turning round on the spot (a frog shuffling on its perch): the yaw of its limbs' steps, no advance. True when it faces `yaw`.
export function routeTurn(body, yaw, cl, { bodyLen = 3, urgency = 0.3, rnd = rand } = {}, dt) {
  const err = wrap(yaw - (body.yaw ?? 0)), done = Math.abs(err) < 0.03;
  const m = climbStep(cl, { rnd, go: done ? 0 : 1, steer: clamp(err / CLIMB.yawPulse, -1, 1), urgency, bodyLen }, dt);
  body.yaw = (body.yaw ?? 0) + (Math.abs(m.dyaw) > Math.abs(err) ? err : m.dyaw);
  return done && !cl.act;
}
