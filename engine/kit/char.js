// toon-pov characters: painted 2D cartoon people with big expressive faces and readable hands, drawn in code.
// makeChar(S, o) -> actor. The runtime draws it in a layer at o.depth ?? 1 via actor.draw(ctx, t, k).
// Units: cm, y down, feet on the floor line y = o.y (default 0). Full API notes at the end of this file.
// Deterministic: everything depends on the shot time t and seeded RNG keys (o.seed / o.name).
import * as core from './core.js';
const { clamp, lerp, smooth, RNG, noise1, paint, line, glow, ellipse, circle, capsule, curve, poly, blob, rrect, mix, darken, lighten, rgba, inkW, LIGHT, SKIN, HAIR, zoomOf } = core;

const SOFTK = 1; // soft-shadow multiplier (blur-based soft edges)
const INK = 0.5; // character line weight relative to core's default ink (thin in wide shots, bold in close-ups)
const iw = (ctx, k = 1) => inkW(ctx, k * INK);
const D2R = Math.PI / 180;

// ---------- small geometry helpers ----------
const lerp2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
function bez(p0, p1, p2, p3, n = 12) {
  const out = [];
  for (let i = 0; i <= n; i++) { const u = i / n, v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u; out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]); }
  return out;
}
// quadratic through p0, (passes through m at u = 0.5), p2
const thru = (p0, m, p2, n = 10) => { const c = [2 * m[0] - (p0[0] + p2[0]) / 2, 2 * m[1] - (p0[1] + p2[1]) / 2]; return bez(p0, lerp2(p0, c, 2 / 3), lerp2(p2, c, 2 / 3), p2, n); };
// a filled stroke of varying width along a polyline (w(u), u = 0..1)
function ribbon(pts, w) {
  const A = [], B = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const h = Math.max(0.0005, w(i / Math.max(1, n - 1))) / 2;
    A.push([pts[i][0] - dy * h, pts[i][1] + dx * h]); B.push([pts[i][0] + dy * h, pts[i][1] - dx * h]);
  }
  return poly([...A, ...B.reverse()], true);
}
const pathOf = (pts, closed = true) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (closed) p.closePath(); return p; };
// silhouette ink: stroke every shape at double width first; fills drawn afterwards cover the inner half,
// so only the outer outline of the whole group stays (clean joints at elbows, knees, knuckles)
function sil(ctx, shapes, k = 1) { ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = LIGHT.ink; ctx.lineWidth = iw(ctx, k) * 2; for (const s of shapes) if (s) ctx.stroke(s.p || s); ctx.restore(); }
const fill = (ctx, sh, c, o) => paint(ctx, sh, { fill: c, ink: 0, soft: 0, shade: 0.32, ...o });
const solid = (ctx, sh, c, a = 1) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = c; ctx.fill(sh.p || sh); ctx.restore(); };
const ink = (ctx, pts, k = 1, color, alpha = 1, smoothIt = true) => line(ctx, pts, { width: iw(ctx, k), color: color || LIGHT.ink, alpha, smooth: smoothIt });
const shadowOf = (c, k = 0.38) => mix(c, core.multiply(c, LIGHT.shadow), k);

// ---------- appearance tables ----------
export const IRIS = { brown: '#6a3f22', hazel: '#7a6630', green: '#4c7a3c', blue: '#3c70a6', gray: '#66798a', dark: '#36231a', amber: '#94602a' };
export const BODIES = {
  slim:     { sw: 17, ww: 12.5, hw: 13.5, belly: 0, chest: 0.1, arm: 0.86, leg: 0.86, neck: 4.1, jaw: 'narrow', headW: 0.97, hand: 0.95 },
  average:  { sw: 19.5, ww: 15, hw: 15.5, belly: 0.15, chest: 0.3, arm: 1, leg: 1, neck: 4.9, jaw: 'round', headW: 1, hand: 1 },
  heavy:    { sw: 22.5, ww: 24, hw: 21.5, belly: 1, chest: 0.4, arm: 1.3, leg: 1.3, neck: 6.6, jaw: 'heavy', headW: 1.1, hand: 1.1 },
  muscular: { sw: 25, ww: 16, hw: 16, belly: 0, chest: 1, arm: 1.42, leg: 1.2, neck: 6.8, jaw: 'square', headW: 1.02, hand: 1.08 },
};
// outfits: colours + parts. Override any field with o.colors (e.g. { shirt: '#9d3a2e' }).
export const OUTFITS = {
  farmer1840:   { top: 'frontier', shirt: '#e9dfc9', sleeves: 'rolled', suspenders: '#5a3a26', pants: '#4d4339', shoes: 'boots', shoeColor: '#3d271b', hat: 'brim', hatColor: '#6b5035', tucked: true },
  farmerVest:   { top: 'frontier', shirt: '#e9dfc9', sleeves: 'rolled', vest: '#5e4a34', pants: '#4d4339', shoes: 'boots', shoeColor: '#3d271b', hat: 'brim', hatColor: '#6b5035', tucked: true },
  miner1849:    { top: 'frontier', shirt: '#9d3a2e', sleeves: 'rolled', suspenders: '#3d2a1e', pants: '#4a4a52', shoes: 'boots', shoeColor: '#3a2618', hat: 'brim', hatColor: '#5a4630', plaid: true, tucked: true },
  merchant1840: { top: 'dress-shirt', shirt: '#f2eee5', sleeves: 'coat', coat: '#2a2631', vest: '#7a2e2a', cravat: '#18161d', pants: '#3b3a43', shoes: 'shoes', shoeColor: '#1b1716', hat: null, hatColor: '#1c1a20', chain: true, tucked: true },
  hoodie:       { top: 'hoodie', shirt: '#6b1e2a', sleeves: 'long', pants: '#465b79', shoes: 'sneakers', shoeColor: '#ece8e2' },
  tee:          { top: 'tee', shirt: '#2f7f8a', sleeves: 'short', pants: '#3e4f6a', shoes: 'sneakers', shoeColor: '#ece8e2' },
  shirt:        { top: 'button', shirt: '#86a9cc', sleeves: 'long', pants: '#3b3f4b', shoes: 'shoes', shoeColor: '#2b2220', tucked: true },
  apron:        { top: 'frontier', shirt: '#e3d8c3', sleeves: 'rolled', apron: '#efe5cf', pants: '#4d4339', shoes: 'boots', shoeColor: '#3d271b', tucked: true },
  dress:        { top: 'dress', shirt: '#6a4b7c', sleeves: 'long', skirt: '#6a4b7c', shoes: 'shoes', shoeColor: '#2b2220', collar: '#efe8dc' },
  blouse:       { top: 'blouse', shirt: '#eadbc8', sleeves: 'long', skirt: '#4f5d7a', shoes: 'shoes', shoeColor: '#2b2220' },
};
const NOSES = { button: 0.78, round: 1, big: 1.3, long: 1.12 };
const HEAD_TOP = [[0, -17.2], [6.4, -16.3], [10.2, -12.6], [11.6, -6.5]];
const JAWS = {
  round:  [[11.9, -0.5], [11.7, 4], [10.6, 8.6], [8.2, 12.4], [4.6, 15], [0, 15.8]],
  narrow: [[11.5, -0.5], [11.2, 4], [9.8, 8.6], [7.2, 12.4], [3.9, 14.9], [0, 15.6]],
  heavy:  [[12.6, -0.5], [12.9, 4.6], [12.4, 9.8], [10.1, 13.9], [5.9, 16.4], [0, 17]],
  square: [[12.0, -0.5], [12.1, 4], [11.6, 9.3], [9.6, 13.3], [5.4, 15.4], [0, 15.8]],
  soft:   [[11.4, -0.5], [11.1, 4], [9.7, 8.4], [6.9, 12.1], [3.5, 14.5], [0, 15.2]],
};
// profile outline (facing +x), same point order as the front outline (top, face side down to the chin, back of the head up)
const PROFILE = [[1.5, -17.4], [8, -15.6], [11.2, -11.4], [12.2, -5.6], [12, -1.2], [15.2, 4.6], [12.3, 7.6], [12.6, 10.6], [11.4, 13.6], [8, 15.6], [3, 14.8], [-2.5, 11.8], [-8, 10.6], [-12.6, 4.5], [-13.6, -1.5], [-13.2, -7.5], [-11.4, -12.8], [-6.6, -16.4]];

// ---------- expressions ----------
const EX0 = { lid: 1, low: 0, tilt: 0, bIn: 0, bOut: 0, bSq: 0, bAsym: 0, mW: 1, open: 0, smile: 0.05, smirk: 0, teeth: 0, lteeth: 0, oh: 0, blush: 0, tears: 0, wet: 0, sweat: 0, cheek: 0, pupil: 1, sparkle: 0, bags: 0, tremble: 0, sick: 0, happy: 0, wobble: 0, nod: 0, tiltH: 0 };
export const EXPRS = {
  neutral: {},
  smile: { smile: 0.75, low: 0.3, cheek: 0.55, mW: 1.12, blush: 0.12 },
  grin: { smile: 1, open: 0.36, teeth: 1, low: 0.45, cheek: 0.85, mW: 1.42, blush: 0.2, bIn: 0.15, bOut: 0.3 },
  smirk: { smile: 0.4, smirk: 0.9, lid: 0.8, bAsym: 0.75, low: 0.2, cheek: 0.35, mW: 1.05 },
  smug: { smile: 0.55, smirk: 0.8, lid: 0.66, bAsym: 0.5, low: 0.3, cheek: 0.5, mW: 1.12, nod: -0.15 },
  sad: { bIn: 0.85, bOut: -0.3, smile: -0.6, lid: 0.8, tilt: 0.5, mW: 0.9, nod: 0.3, wet: 0.35 },
  cry: { bIn: 1, bOut: -0.45, smile: -0.85, open: 0.42, wobble: 1, lid: 0.6, tilt: 0.6, wet: 1, tears: 1, blush: 0.6, tremble: 0.5, mW: 1.15, nod: 0.2 },
  worried: { bIn: 0.8, bOut: -0.1, smile: -0.35, mW: 0.82, lid: 1.06, wobble: 0.45, open: 0.06, sweat: 0.35 },
  tired: { lid: 0.46, bags: 1, bIn: 0.25, smile: -0.2, open: 0.07, nod: 0.25, mW: 0.9 },
  exhausted: { lid: 0.42, bags: 1, bIn: 0.5, smile: -0.3, open: 0.3, sweat: 1, nod: 0.3, mW: 0.95, blush: 0.4 },
  shock: { lid: 1.38, pupil: 0.6, bIn: 1, bOut: 0.95, open: 0.85, oh: 0.85, mW: 0.88, nod: -0.25 },
  surprised: { lid: 1.25, pupil: 0.85, bIn: 0.8, bOut: 0.8, open: 0.35, oh: 0.7, mW: 0.8 },
  awe: { lid: 1.18, pupil: 1.2, sparkle: 1, bIn: 0.65, bOut: 0.55, open: 0.32, oh: 0.6, smile: 0.25, nod: -0.2, blush: 0.2 },
  hope: { lid: 1.08, pupil: 1.15, sparkle: 0.8, bIn: 0.5, bOut: 0.3, smile: 0.5, low: 0.15, open: 0.06, blush: 0.18, cheek: 0.2 },
  determined: { bIn: -0.9, bSq: 1, lid: 0.82, smile: -0.2, mW: 0.85, low: 0.25 },
  angry: { bIn: -1, bSq: 1, lid: 0.92, smile: -0.5, open: 0.3, teeth: 1, lteeth: 1, mW: 1.15, blush: 0.4, low: 0.25 },
  disappointed: { lid: 0.6, bIn: 0.35, bOut: -0.25, smile: -0.45, mW: 0.85, nod: 0.18 },
  disgust: { bIn: -0.45, bAsym: -0.6, lid: 0.7, smile: -0.5, smirk: -0.75, low: 0.35, mW: 0.9 },
  laugh: { happy: 1, smile: 1, open: 0.82, teeth: 1, mW: 1.36, cheek: 1, blush: 0.42, bIn: 0.3, bOut: 0.35, nod: -0.22 },
  sick: { lid: 0.58, bIn: 0.6, smile: -0.5, mW: 0.72, sick: 1, sweat: 0.75, low: 0.2, wobble: 0.3 },
  sleep: { lid: 0, smile: 0.05, nod: 0.2 },
};
const exprVals = (e) => { if (typeof e === 'string') { if (!EXPRS[e]) console.warn('toon-pov: no expression', e); return { ...EX0, ...(EXPRS[e] || {}) }; } return { ...EX0, ...(e || {}) }; };

// ---------- hands ----------
// c = curl per finger (index, middle, ring, pinky), sp = spread, th = thumb curl, pm = palm facing camera
export const HANDS = {
  relaxed: { c: [0.3, 0.34, 0.38, 0.42], sp: 0.05, th: 0.25, pm: 0 },
  open: { c: [0, 0, 0.02, 0.06], sp: 1, th: 0, pm: 0 },
  palm: { c: [0, 0, 0.02, 0.06], sp: 0.8, th: 0, pm: 1 },
  flat: { c: [0.02, 0.02, 0.03, 0.05], sp: 0.12, th: 0.35, pm: 0 },
  fist: { c: [1, 1, 1, 1], sp: 0, th: 1, pm: 0 },
  point: { c: [0, 1, 1, 1], sp: 0, th: 0.85, pm: 0 },
  grip: { c: [0.78, 0.8, 0.8, 0.82], sp: 0, th: 0.62, pm: 0 },
  pinch: { c: [0.6, 0.72, 0.82, 0.88], sp: 0.1, th: 0.75, pm: 0 },
  palmup: { c: [0.12, 0.1, 0.14, 0.2], sp: 0.55, th: 0, pm: 1 },
  wrap: { c: [0.96, 0.98, 0.98, 0.98], sp: 0, th: 0.92, pm: 0 }, // closed fist around a handle
  hook: { c: [0.72, 0.76, 0.8, 0.82], sp: 0, th: 0.25, pm: 0 }, // curled fingers a strap hangs from
  hold: { c: [0.22, 0.26, 0.3, 0.36], sp: 0.08, th: 0.55, pm: 0 }, // fingers behind a flat thing, thumb across its front
  none: { c: [0.5, 0.5, 0.5, 0.5], sp: 0, th: 0.5, pm: 0, hide: 1 },
};
// ---------- grips: how a held prop meets the hand ----------
// pt = the grip point in hand units (x across the knuckles, thumb side negative; y from the wrist toward the fingertips),
// hand = the hand shape while gripping, order = draw order around the prop:
//   'behind': the prop first, then the whole hand over it, so the fingers wrap it and it shows on both sides of the fist
//             (handles, rims, poles, ropes, straps)
//   'thumb':  palm + fingers behind the prop, the thumb over its front (sheets, plates, boards, a pan held at its rim)
//   'over':   the prop over the whole hand (something lying in an open palm)
// A prop is drawn in grip space: origin at the grip point, +x along the knuckle line (the handle or the gripped edge),
// +y toward the fingertips (into the prop for 'thumb' grips).
export const GRIPS = {
  wrap: { hand: 'wrap', pt: [0.3, 7.6], order: 'behind' },
  hook: { hand: 'hook', pt: [0.4, 10.4], order: 'behind', upright: true },
  pinch: { hand: 'hold', pt: [-1.6, 5.6], order: 'thumb' },
  rest: { hand: 'palmup', pt: [0, 5.2], order: 'over' },
};
const FING = [{ x: -2.9, y: 8.5, L: 8.0, r: 1.02, a: -9 }, { x: -0.95, y: 9.1, L: 8.8, r: 1.06, a: -3 }, { x: 0.98, y: 8.9, L: 8.2, r: 1.0, a: 3 }, { x: 2.85, y: 8.2, L: 6.5, r: 0.9, a: 10 }];
// hand pose P: { x, y, rot (rad), fx (+1 / -1 mirror so the thumb sits where wanted), s (scale), c0..c3, sp, th, pm, skin }
function handParts(P) {
  const parts = [];
  const palm = curve([[-3.0, -0.6], [0, -0.9], [3.0, -0.6], [3.95, 4.2], [4.0, 8.3], [2.0, 9.4], [-1.5, 9.6], [-4.1, 8.7], [-4.0, 4.2]], true, 0.5);
  const fingers = FING.map((f, i) => {
    const c = P['c' + i], a = (f.a * (0.25 + P.sp)) * D2R, Lp = f.L * (1 - 0.74 * c), r = f.r * (1 + 0.22 * c);
    const x2 = f.x + Math.sin(-a) * Lp, y2 = f.y + Math.cos(a) * Lp;
    return capsule(f.x, f.y - 1.2, x2, y2, r * 1.02, r);
  });
  const ta = (38 - 66 * P.th) * D2R, tl = 6.4 * (1 - 0.22 * P.th), bx = -3.4, by = 2.4;
  const thumb = capsule(bx, by, bx - Math.sin(ta) * tl, by + Math.cos(ta) * tl, 1.45, 1.15);
  return { palm, fingers, thumb };
}
function handXform(ctx, P) { ctx.translate(P.x, P.y); ctx.rotate(P.rot); ctx.scale(P.s * P.fx, P.s); }
// phase 1: palm + fingers (the held item goes between this and the thumb)
function drawHandBody(ctx, P) {
  if (P.hide > 0.5 || P.s <= 0) return;
  ctx.save(); handXform(ctx, P);
  const H = handParts(P), skin = P.skin, palmC = P.pm > 0.5 ? mix(skin, '#ffd9c9', 0.22) : skin;
  sil(ctx, [H.palm, ...H.fingers], 1.05);
  const order = [3, 2, 1, 0]; // pinky first, index on top
  for (const i of order) paint(ctx, H.fingers[i], { fill: skin, ink: INK * 0.55, shade: 0.28, soft: 0, rim: LIGHT.rimAmt * 0.6 });
  paint(ctx, H.palm, { fill: palmC, ink: 0, shade: 0.3, soft: 0, rim: LIGHT.rimAmt * 0.6 });
  // knuckle hints (back of hand) or palm creases
  if (P.pm > 0.5) { ink(ctx, [[-3.2, 4.4], [0, 5.6], [3.4, 4.6]], 0.45, darken(skin, 0.35), 0.6); ink(ctx, [[-2.6, 1.6], [-0.4, 4.0], [0.6, 7.6]], 0.4, darken(skin, 0.35), 0.5); }
  else { for (const f of FING.slice(0, 3)) ink(ctx, [[f.x - 0.6, f.y - 0.6], [f.x, f.y - 0.9], [f.x + 0.6, f.y - 0.6]], 0.35, darken(skin, 0.3), 0.45); }
  ctx.restore();
}
function drawThumb(ctx, P) {
  if (P.hide > 0.5 || P.s <= 0) return;
  ctx.save(); handXform(ctx, P);
  const H = handParts(P);
  paint(ctx, H.thumb, { fill: P.skin, ink: INK * 0.9, shade: 0.28, soft: 0, rim: LIGHT.rimAmt * 0.6 });
  ink(ctx, [[-4.6, 5.6], [-4.0, 6.6]], 0.35, darken(P.skin, 0.3), 0.4);
  ctx.restore();
}
// grip point in the hand's parent space for a grip type (default 'wrap')
function gripOf(P, g = 'wrap') { const pt = (GRIPS[g] || GRIPS.wrap).pt, gx = pt[0] * P.fx * P.s, gy = pt[1] * P.s; return [P.x + gx * Math.cos(P.rot) - gy * Math.sin(P.rot), P.y + gx * Math.sin(P.rot) + gy * Math.cos(P.rot)]; }
// the whole hand in one go (fingers, palm, thumb): used when the hand closes over a prop
function drawHandWhole(ctx, P) { drawHandBody(ctx, P); drawThumb(ctx, P); }
// hand + grip frame helpers. Grip space: origin at the grip point, x along the knuckles (pinky side +), y toward the fingertips.
// rot/fx follow the hand, so a prop drawn there turns with the wrist.
function gripFrame(P, g) { const [x, y] = gripOf(P, g); return { x, y, rot: P.rot, fx: P.fx }; }

// ---------- tracks: keyed values blended smoothly over time ----------
function mixVals(a, b, k) {
  if (typeof b === 'number') return lerp(typeof a === 'number' ? a : b, b, k);
  const o = {};
  for (const key in a) o[key] = a[key];
  for (const key in b) { const x = a[key], y = b[key]; o[key] = typeof y === 'number' ? lerp(typeof x === 'number' ? x : y, y, k) : (k < 0.5 && x !== undefined ? x : y); }
  return o;
}
// spring ease for body moves: starts slow, overshoots by ~7% and settles (follow-through), u = time / blend
export function settle(u) {
  if (u <= 0) return 0;
  const w = 5.4, z = 0.62, wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * u);
  const v = 1 - e * (Math.cos(wd * u) + (z * w / wd) * Math.sin(wd * u));
  return u > 2.6 ? 1 : v;
}
function track(v0, spring = false) {
  const keys = [{ t: -1e9, v: v0, b: 0.001 }];
  const ease = spring ? settle : smooth;
  return {
    keys,
    add(t, v, b) { keys.push({ t, v, b: Math.max(0.001, b) }); keys.sort((a, c) => a.t - c.t); },
    at(t, ev) { let cur = ev ? ev(keys[0].v, t) : keys[0].v; for (let i = 1; i < keys.length; i++) { const K = keys[i]; if (t < K.t) break; const u = (t - K.t) / (spring ? K.b * 1.4 : K.b), k = ease(u), nv = ev ? ev(K.v, t) : K.v; cur = (spring ? u > 2.6 : k >= 1) ? nv : mixVals(cur, nv, k); } return cur; },
  };
}
// held hold-state: 0..1 ramp of an item between its at/until times (0.18 s in and out)
const itemK = (it, t) => (it.hidden ? 0 : smooth((t - it.t0) / 0.18) * smooth((it.t1 - t) / 0.18));
// a value that holds, then moves quickly to a new random value about every `period` seconds (eye darts, glances)
function stepNoise(t, period, seed) { const u = t / period, i = Math.floor(u), f = u - i, v = (n) => (core.hash(`${seed}:${n}`) / 4294967296) * 2 - 1; return lerp(v(i), v(i + 1), smooth((f - 0.86) / 0.14)); }

// ---------- arm poses ----------
// Each arm: target (tx, ty) relative to its shoulder joint (tx > 0 = outward on that side), elbow bend (1 out, 0 down, -1 in),
// hand shape, hand angle ha in degrees (0 = fingers down, 90 = outward, 180 = up, -90 = inward) or haf: 1 = follow the forearm.
// L / R are the arms on the LEFT / RIGHT of the screen as drawn (before any flip).
// gp: 1 = (tx, ty) is where the GRIP point goes (the wrist is placed so the held prop lands there), 0 = the wrist.
// abs: 1 = tx is measured from the body centre line (both hands around one prop), 0 = outward from the shoulder.
// ox: extra x of that centre (abs only). fwd: 1 = this hand is in front of the chest, so on a turned body the far arm's
// forearm and hand are drawn over the torso instead of behind it.
const ARM0 = { tx: 2.5, ty: 55, ha: 0, haf: 1, fore: 0, short: 0, wave: 0, bend: 1, hand: 'relaxed', rub: 0, count: 0, write: 0, swirl: 0, run: 0, show: 1, gp: 0, abs: 0, ox: 0, fwd: 0 };
const dn = (B) => ({ tx: 2.5 * B.hs, ty: (B.ua + B.fa) * 0.965 });
export const POSES = {
  down: (B) => ({ L: dn(B), R: dn(B) }),
  hips: (B) => { const a = { tx: B.hw - B.sx + 4 * B.hs, ty: B.hipY - B.shJ + 1 * B.hs, bend: 1, hand: 'flat', ha: -40, haf: 0 }; return { L: a, R: a }; },
  crossed: (B) => ({ L: { tx: -1.72 * B.sx, ty: 24 * B.hs, bend: 0, hand: 'none', fwd: 1 }, R: { tx: -1.78 * B.sx, ty: 21 * B.hs, bend: 0, hand: 'grip', ha: -35, haf: 0, fwd: 1 }, order: 1 }),
  shrug: (B) => { const a = { tx: 16 * B.hs, ty: 22 * B.hs, bend: 0, hand: 'palmup', ha: 105, haf: 0 }; return { L: a, R: a, shrug: 1 }; },
  chest: (B) => ({ L: dn(B), R: { tx: -B.sx - 1 * B.hs, ty: 15 * B.hs, bend: 0, hand: 'flat', ha: -95, haf: 0, fwd: 1 } }),
  point: (B, op = {}) => ({ L: dn(B), R: { tx: (op.dx ?? 60) * B.hs, ty: (op.dy ?? -6) * B.hs, bend: 0, hand: 'point', haf: 1 } }),
  wave: (B) => ({ L: dn(B), R: { tx: 20 * B.hs, ty: -34 * B.hs, bend: 1, hand: 'open', ha: 172, haf: 0, wave: 1 } }),
  reach: (B, op = {}) => ({ L: dn(B), R: { tx: (op.dx ?? -8) * B.hs, ty: (op.dy ?? 12) * B.hs, bend: 0, hand: op.hand || 'palm', ha: op.ha ?? 178, haf: 0, fore: op.fore ?? 1, fwd: 1 } }),
  // both hands around one prop in front of the body: w = half the distance between the grip points (a held prop with
  // anchors sets it by itself), y = grip height below the shoulder joint, x = shift of the prop from the body centre
  'hold-both': (B, op = {}) => { const a = { tx: (op.w ?? 17) * B.hs, ty: (op.y ?? 26) * B.hs, abs: 1, gp: 1, ox: (op.x ?? 0) * B.hs, bend: op.bend ?? 0, hand: op.hand || 'grip', ha: op.ha ?? 186, haf: 0, swirl: op.swirl || 0, fwd: 1 }; return { L: a, R: a }; },
  // the right-of-screen hand holds something: dx = outward from the shoulder, y = below the shoulder joint (grip point);
  // the elbow points out for low holds and down for chest-high or raised ones (bend overrides)
  'hold-one': (B, op = {}) => ({ L: dn(B), R: { tx: (op.dx ?? 8) * B.hs - B.sx * 0.6, ty: (op.y ?? 22) * B.hs, gp: 1, bend: op.bend ?? ((op.y ?? 22) > 30 ? 1 : 0), hand: op.hand || 'grip', ha: op.ha ?? 172, haf: 0, fwd: op.fwd ?? 1 } }),
  // forearms resting on a table or counter: top = the surface's world y (a set's table.top / counter.top), w = hand spacing
  table: (B, op = {}) => { const top = op.top != null ? (op.top - B.wy) / B.ws : B.hipY - 10 * B.hs; const a = { tx: (op.w ?? 10) * B.hs, ty: top - B.shJ - 2.2 * B.hs, abs: 1, ox: (op.x ?? 0) * B.hs, bend: 1, hand: op.hand || 'flat', ha: op.ha ?? -64, haf: 0, fwd: 1 }; return { L: a, R: a }; },
  facepalm: (B) => ({ L: dn(B), R: { tx: -B.sx + 1 * B.hs, ty: B.headCY - B.shJ + 2 * B.hs, bend: 1, short: 0.6, hand: 'open', ha: 174, haf: 0, sp: 0.3, fwd: 1 } }),
  cheer: (B) => { const a = { tx: 13 * B.hs, ty: -54 * B.hs, bend: 1, hand: 'fist', ha: 180, haf: 0 }; return { L: a, R: a }; },
  count: (B) => { const a = { tx: 8 * B.hs - B.sx, ty: 33 * B.hs, bend: 1, hand: 'relaxed', ha: -12, haf: 0, count: 1, fwd: 1 }; return { L: a, R: a }; },
  think: (B) => ({ L: { tx: -1.25 * B.sx, ty: 26 * B.hs, bend: 0, hand: 'none', fwd: 1 }, R: { tx: -B.sx + 3 * B.hs, ty: B.chinY - B.shJ + 4 * B.hs, bend: 1, short: 0.45, hand: 'fist', ha: 175, haf: 0, fwd: 1 }, order: 1 }),
  rub: (B) => { const a = { tx: 2.5 * B.hs - B.sx, ty: 25 * B.hs, bend: 1, hand: 'flat', ha: 178, haf: 0, rub: 1, fwd: 1 }; return { L: a, R: a }; },
  run: (B) => { const a = { tx: 6 * B.hs, ty: 22 * B.hs, bend: 0, hand: 'fist', ha: 160, haf: 0, run: 1 }; return { L: a, R: a }; },
  write: (B) => ({ L: { tx: 12 * B.hs - B.sx, ty: 34 * B.hs, bend: 1, hand: 'flat', ha: -70, haf: 0, fwd: 1 }, R: { tx: 4 * B.hs - B.sx * 0.5, ty: 33 * B.hs, bend: 1, hand: 'pinch', ha: -25, haf: 0, write: 1, fwd: 1 } }),
  fist: (B) => ({ L: dn(B), R: { tx: 8 * B.hs, ty: 2 * B.hs, bend: 0, hand: 'fist', ha: 178, haf: 0 } }),
  carry: (B) => ({ L: dn(B), R: { tx: -2 * B.hs, ty: -6 * B.hs, gp: 1, bend: 0, hand: 'grip', ha: 185, haf: 0 } }),
  'hands-up': (B) => { const a = { tx: 22 * B.hs, ty: -38 * B.hs, bend: 1, hand: 'open', ha: 172, haf: 0 }; return { L: a, R: a }; },
};
function flatArm(pre, a, out) {
  const A = { ...ARM0, ...a }, H = HANDS[A.hand] || HANDS.relaxed;
  for (const k of ['tx', 'ty', 'ha', 'haf', 'fore', 'short', 'wave', 'bend', 'rub', 'count', 'write', 'swirl', 'run', 'gp', 'abs', 'ox', 'fwd']) out[pre + k] = A[k];
  for (let i = 0; i < 4; i++) out[pre + 'c' + i] = a['c' + i] ?? H.c[i];
  out[pre + 'sp'] = a.sp ?? H.sp; out[pre + 'th'] = a.th ?? H.th; out[pre + 'pm'] = a.pm ?? H.pm; out[pre + 'hide'] = H.hide ? 1 : 0;
}
function flatPose(P, swap) { const o = { shrug: P.shrug || 0, order: P.order || 0 }; flatArm('L', swap ? P.R : P.L, o); flatArm('R', swap ? P.L : P.R, o); return o; }
// 2-bone IK: shoulder S, target T, lengths a, b. bend: >0.3 elbow outward, <-0.3 inward, else downward.
function ik(S, T, a, b, s, bend) {
  let dx = T[0] - S[0], dy = T[1] - S[1], d = Math.hypot(dx, dy) || 1e-6;
  const maxD = (a + b) * 0.999, minD = Math.abs(a - b) + 0.5;
  if (d > maxD) { dx *= maxD / d; dy *= maxD / d; d = maxD; } else if (d < minD) { dx *= minD / d; dy *= minD / d; d = minD; }
  const ux = dx / d, uy = dy / d, al = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - al * al));
  let px = -uy, py = ux;
  if (bend > 0.3) { if (px * s < 0 || (Math.abs(px) < 0.25 && py < 0)) { px = -px; py = -py; } }
  else if (bend < -0.3) { if (px * s > 0) { px = -px; py = -py; } }
  else if (py < 0) { px = -px; py = -py; }
  let E = [S[0] + ux * al + px * h, S[1] + uy * al + py * h];
  // a folded arm never sticks its elbow up beside the head unless the hand itself is raised: take the other solution
  const E2 = [S[0] + ux * al - px * h, S[1] + uy * al - py * h];
  if (E[1] < S[1] - 0.15 * a && dy > -0.5 * a && E2[1] > E[1]) E = E2;
  return { E, W: [S[0] + dx, S[1] + dy] };
}

// ---------- the person ----------
export function makeChar(S, o = {}) {
  if (o.kind === 'crowd') return makeCrowd(S, o);
  if (o.kind === 'hands' || o.pov) return makePovHands(S, o);
  return makePerson(S, o);
}

function resolveLook(o) {
  const fem = !!o.fem, body = { ...(BODIES[o.body || 'average'] || BODIES.average) };
  if (fem) { body.sw -= 2; body.ww -= 1.5; body.hw += 1.2; body.arm *= 0.9; body.hand *= 0.92; }
  const oname = o.outfit || (fem ? 'blouse' : 'tee'), outfit = { ...(OUTFITS[oname] || OUTFITS.tee), ...(o.colors || {}) };
  const pick = (tab, v, d) => (v ? tab[v] || v : d);
  return {
    fem, body, outfit, oname,
    skin: pick(SKIN, o.skin, SKIN.fair), hairC: pick(HAIR, o.hairColor, HAIR.brown), iris: pick(IRIS, o.eyes, IRIS.brown),
    hair: o.hair || (fem ? 'long' : 'short'), beard: o.beard || 'none', beardC: pick(HAIR, o.beardColor, null),
    nose: o.nose || (fem ? 'button' : (o.body === 'heavy' ? 'big' : 'round')), jaw: o.jaw || (fem ? 'soft' : body.jaw),
    hat: o.hat === undefined ? outfit.hat || null : o.hat, hatColor: o.hatColor || outfit.hatColor || '#5d4632',
    H: o.height || (fem ? 166 : 176), headScale: o.headScale || 1, headW: (o.headW || 1) * body.headW,
    brows: o.brows ?? (fem ? 0.62 : 1), lips: o.lips || (fem ? '#c25a62' : null), part: o.part ?? -1,
    eyeS: o.eyeSize || (fem ? 1.06 : 1), mouthS: o.mouthSize || 1, blush: o.blush ?? (o.body === 'heavy' ? 0.18 : 0.06),
  };
}

function makePerson(S, o) {
  const L = resolveLook(o);
  const seed = o.seed ?? o.name ?? `${o.outfit}-${o.hair}-${o.x ?? 0}`;
  const R0 = RNG('char', seed);
  const blinks = []; { let tb = R0.r(0.4, 2.2); for (let i = 0; i < 40; i++) { blinks.push(tb); tb += R0.r(2.2, 4.8); } }
  const ph = R0.r(0, 10);
  const A = { o, L, x: o.x ?? 0, y: o.y ?? 0, scale: o.scale ?? 1, alpha: 1, hidden: false, rot: 0, items: [], moves: [], talks: [] };
  const tt = (v, d = 0) => S.tt(v, d);
  // poses, turns and head moves blend with a spring (a little follow-through); expressions and stances with a smooth ease
  const ex = track(o.expr || 'neutral'), po = track({ name: o.pose || 'down', op: o.poseOpts || {} }, o.spring !== false), st = track({ sit: 0, crouch: 0, lean: 0, ...stanceVals(o.stance || 'stand') });
  const gz = track({ gx: o.gaze?.[0] ?? 0, gy: o.gaze?.[1] ?? 0 }), tn = track({ body: o.turn ?? 0, head: o.headTurn ?? o.turn ?? 0 }, o.spring !== false), hd = track({ tilt: o.tilt ?? 0, nod: o.nod ?? 0 }, o.spring !== false);
  const idle = o.idle ?? 1; // 0 = a frozen pose (no sway, drift, glances)
  A.isActor = true; A.seed = seed; A.depth = o.depth ?? 1;
  // ---- API ----
  A.expr = (name, at = 0, blend = 0.25) => { ex.add(tt(at), name, blend); return A; };
  A.pose = (name, at = 0, blend = 0.35, op = {}) => { if (!POSES[name]) console.warn('toon-pov: no pose', name); po.add(tt(at), { name, op }, blend); return A; };
  A.stance = (name, at = 0, blend = 0.4) => { st.add(tt(at), stanceVals(name), blend); return A; };
  A.look = (gx, gy = 0, at = 0, blend = 0.18) => { gz.add(tt(at), { gx, gy }, blend); return A; };
  A.turn = (v, at = 0, blend = 0.4) => { tn.add(tt(at), { body: v, head: v }, blend); return A; };
  A.turnHead = (v, at = 0, blend = 0.3) => { tn.add(tt(at), { head: v }, blend); return A; };
  A.head = (o2 = {}, at = 0, blend = 0.3) => { hd.add(tt(at), { ...o2 }, blend); return A; };
  A.move = (m) => { const mm = { ...m, t0: tt(m.t0, 0), t1: tt(m.t1, S.dur), from: m.from || null, gait: m.gait || 'walk' }; A.moves.push(mm); A.moves.sort((a, b) => a.t0 - b.t0); return A; };
  A.place = (x, y) => { A.x = x; if (y != null) A.y = y; return A; };
  A.talk = (t0, t1, amt = 1) => { A.talks.push([tt(t0), tt(t1, S.dur), amt]); return A; };
  // hold(draw(ctx, t, info), opts) -> the item handle (set .hidden later). The prop is parented to the hand: it is drawn in
  // grip space (see GRIPS) and moves and turns with the wrist. opts:
  //   hand 'R' | 'L' | 'both' (screen side); grip 'wrap' (default one hand) | 'pinch' (default both) | 'hook' | 'rest'
  //   anchor [x, y]: the point of the prop (its own units, cm) that sits in the grip, e.g. a spot on a handle or an edge
  //   axis (deg): the prop direction that runs along the knuckle line (default -90 = the prop's up, for upright tools)
  //   angle (deg): point the prop's axis this way on screen (-90 = up, 0 = right, 90 = down); the wrist turns to match\n  //   tilt (deg): turn the prop in the hand;  ha: hand angle while holding (overrides the pose; 0 down, 90 out, 180 up, -90 in)
  //   both hands: anchors [[xL, yL], [xR, yR]] = where each hand grips; the hands are placed on them (prop keeps its size)
  //   upright: keep the prop's own up (hanging bags, lanterns, cups); swing: pendulum sway for upright props (0..2)
  //   at, until (seconds or words), dx, dy (nudge), mirror (draw mirrored with a mirrored character; default keeps text readable)
  //   crop: the prop may run off the frame (a rope, a long pole): framing ignores it and the check allows it
  //   name: what the check calls it;  box [x0, y0, x1, y1]: its extent in its own units (when it draws nothing measurable)
  A.hold = (draw, ho = {}) => {
    const hand = ho.hand || 'R', grip = ho.grip || (hand === 'both' ? 'pinch' : 'wrap'), G = GRIPS[grip] || GRIPS.wrap;
    if (!GRIPS[grip]) console.warn('toon-pov: no grip', grip);
    const it = { draw, hand, grip, t0: tt(ho.at, -1e9), t1: tt(ho.until, 1e9), anchor: ho.anchor || [0, 0], anchors: ho.anchors || null, axis: ho.axis ?? -90, tilt: ho.tilt || 0, ha: ho.ha ?? null, angle: ho.angle ?? null, upright: ho.upright ?? !!G.upright, swing: ho.swing ?? 1, rotate: ho.rotate ?? true, dx: ho.dx || 0, dy: ho.dy || 0, mirror: !!ho.mirror, box: ho.box || null, crop: !!ho.crop, hidden: false, name: ho.name || 'prop' };
    A.items.push(it); return it;
  };
  // (mx, my, sway are world offsets: the draw translates by them before scaling)
  A.headPos = (t = 0) => { const F = A.frame(t); return [A.x + F.mx + F.sway * 0.5 + (F.hx + Math.sin(F.phi) * 1.4 * F.B.hs) * A.scale * (F.mirror ? -1 : 1), A.y + F.my + F.hy * A.scale]; };
  // world-space head box (hat included) for framing and checks
  A.headBox = (t = 0) => {
    const F = A.frame(t), s = A.scale, hS = F.B.headS, top = L.hat === 'top' ? 34.5 : L.hat ? 26 : L.hair === 'bun' ? 25 : 18.6, hw = (L.hat === 'brim' ? 19.5 : L.hat === 'top' ? 14.5 : 13.6) * hS;
    const cx = A.x + F.mx + F.sway * 0.5 + (F.hx + Math.sin(F.phi) * 1.4 * F.B.hs) * (F.mirror ? -1 : 1) * s, cy = A.y + F.my + F.hy * s;
    // h = height with the hat (what must fit), hf = the head itself (what shot sizes are measured on, so hats don't change them)
    return { x0: cx - hw * s, x1: cx + hw * s, y0: cy - top * hS * s, y1: cy + 16.2 * hS * s, eyeY: cy, cx, h: (top + 16.2) * hS * s, hf: 34.8 * hS * s };
  };
  if (o.expr && typeof o.expr === 'string' && !EXPRS[o.expr]) console.warn('toon-pov: no expression', o.expr);

  // ---- per-frame state ----
  A.frame = (t) => {
    const E = ex.at(t, (v) => exprVals(v));
    const SV = st.at(t), GZ = gz.at(t), HD = hd.at(t);
    // overlap: the head turns first and the body follows a beat later
    const TNh = tn.at(t), TNb = tn.at(t - 0.1), TN = { body: TNb.body, head: TNh.head };
    const mirror = (!!o.flip) !== (TN.body < 0);
    const ta = clamp(Math.abs(TN.body)), hta = clamp(Math.abs(TN.head)), headFlip = hta > 0.01 && Math.sign(TN.head) * (o.flip ? -1 : 1) * (mirror ? -1 : 1) < 0;
    const hs = L.H / 176, bd = L.body, headS = hs * L.headScale;
    // position + walking: moves ease in and out (no constant-speed slides); the step cycle follows the distance covered
    // and the leg swing follows the speed, so planted feet stay put on the ground
    let mx = 0, my = 0, phase = 0, walk = 0, gait = 'walk', wdir = 1, dirX = 1, cycleL = 132 * hs;
    for (const m of A.moves) {
      const from = m.from || [A.x + mx, A.y + my];
      if (t < m.t0) break;
      const ease = core.EASE[m.ease || 'inOut'] || core.EASE.inOut, dur = Math.max(1e-3, m.t1 - m.t0), u = (t - m.t0) / dur;
      const k = ease(u), dist = Math.hypot(m.to[0] - from[0], m.to[1] - from[1]);
      mx = lerp(from[0], m.to[0], k) - A.x; my = lerp(from[1], m.to[1], k) - A.y;
      gait = m.gait; cycleL = (gait === 'run' ? 210 : 132) * hs;
      phase = (dist * k) / (cycleL * A.scale) * Math.PI * 2;
      wdir = Math.sign(m.to[0] - from[0]) || 1; dirX = dist > 0 ? Math.abs(m.to[0] - from[0]) / dist : 1;
      const kd = (ease(u + 0.02) - ease(u - 0.02)) / 0.04; // speed relative to an even pace
      walk = t < m.t1 ? smooth(clamp(kd / 0.85)) * smooth(u / 0.05) : 0;
    }
    const run = gait === 'run' ? walk : 0;
    const B = { hs, headS, sw: bd.sw * hs, ww: bd.ww * hs, hw: bd.hw * hs, belly: bd.belly, chest: bd.chest, neckW: bd.neck * hs, ua: 30.5 * hs * (L.fem ? 0.96 : 1), fa: 27.5 * hs * (L.fem ? 0.96 : 1) };
    const crouch = clamp(SV.crouch), sit = clamp(SV.sit) * (1 - crouch), lean = clamp(SV.lean + 0.55 * crouch + 0.25 * run, 0, 1.3);
    const drop = (42 * sit + 50 * crouch) * hs;
    const breath = Math.sin(t * 1.62 + ph), bob = walk * (0.5 + 0.5 * Math.cos(2 * phase - 1.2 * Math.PI)) * (2.2 + 3 * run) * hs;
    const tremble = E.tremble > 0 ? noise1(t * 22, 'tr' + seed) * E.tremble * 0.45 : 0;
    // idle: a slow weight shift plus a little sway (world units)
    const sway = (noise1(t * 0.33, 'sw' + seed) * 0.6 + noise1(t * 0.13, 'ws' + seed) * 0.9) * (1 - walk) * idle;
    const Bp = { ...B, ...B2(B, L, hs, drop, lean, breath, bob, E, HD, sit), wy: A.y + my, ws: A.scale };
    const evp = (v, tt2) => flatPose((POSES[v.name] || POSES.down)(Bp, v.op || {}, tt2), mirror);
    // overlap: arms move now, the hand shape and wrist angle settle a beat later
    const P0 = po.at(t, evp), Pl = po.at(t - 0.07, evp);
    for (const pre of ['L', 'R']) for (const k of ['c0', 'c1', 'c2', 'c3', 'sp', 'th', 'pm', 'ha']) P0[pre + k] = Pl[pre + k];
    // held props: the hand closes into the prop's grip, takes its angle, and two-hand props set the hand spacing
    const grip = { L: null, R: null }, held = [];
    for (const it of A.items) {
      const k = itemK(it, t); if (k <= 0) continue;
      held.push(it);
      const sides = it.hand === 'both' ? ['L', 'R'] : [mirror ? (it.hand === 'R' ? 'L' : 'R') : it.hand];
      const H = HANDS[(GRIPS[it.grip] || GRIPS.wrap).hand];
      for (const sd of sides) {
        grip[sd] = it.grip;
        for (let i = 0; i < 4; i++) P0[sd + 'c' + i] = lerp(P0[sd + 'c' + i], H.c[i], k);
        P0[sd + 'sp'] = lerp(P0[sd + 'sp'], H.sp, k); P0[sd + 'th'] = lerp(P0[sd + 'th'], H.th, k); P0[sd + 'pm'] = lerp(P0[sd + 'pm'], H.pm, k); P0[sd + 'hide'] = 0;
        let ha = it.ha ?? (it.hand === 'both' && it.grip === 'pinch' ? -128 : null);
        // angle: the prop's axis points this way on screen; turn the wrist so the knuckle line follows it ('thumb' grips:
        // fingers into the prop; otherwise the turn closest to the pose's own hand angle)
        if (ha == null && it.angle != null && it.hand !== 'both' && !it.upright) {
          const s = sd === 'L' ? -1 : 1, thS = it.angle * D2R, thL = mirror ? Math.PI - thS : thS;
          let rot;
          if ((GRIPS[it.grip] || GRIPS.wrap).order === 'thumb') { const I = [Math.cos(thS + Math.PI / 2) * (mirror ? -1 : 1), Math.sin(thS + Math.PI / 2)]; rot = Math.atan2(-I[0], I[1]); }
          else { const r0 = -s * P0[sd + 'ha'] * D2R, f0 = [-Math.sin(r0), Math.cos(r0)]; rot = -Math.sin(thL) * f0[0] + Math.cos(thL) * f0[1] >= 0 ? thL : thL + Math.PI; }
          ha = -s * rot / D2R;
        }
        if (ha != null) { const h0 = P0[sd + 'ha']; while (ha - h0 > 180) ha -= 360; while (ha - h0 < -180) ha += 360; P0[sd + 'ha'] = lerp(h0, ha, k); P0[sd + 'haf'] = lerp(P0[sd + 'haf'], 0, k); }
      }
      if (it.hand === 'both' && it.anchors) { const span = Math.hypot(it.anchors[1][0] - it.anchors[0][0], it.anchors[1][1] - it.anchors[0][1]); for (const sd of ['L', 'R']) if (P0[sd + 'abs'] > 0.5) P0[sd + 'tx'] = lerp(P0[sd + 'tx'], span / 2, k); }
    }
    B.shrug = P0.shrug;
    const BB = B2(B, L, hs, drop, lean, breath, bob, E, HD, sit, P0.shrug); Object.assign(B, BB);
    const phi = ta * 82 * D2R;
    let talkAmt = 0; for (const [a0, a1, amt] of A.talks) if (t >= a0 && t < a1) talkAmt = Math.max(talkAmt, amt * Math.max(0, 0.18 + 0.32 * noise1(t * 9, 'tk' + seed)) * smooth((t - a0) / 0.08) * smooth((a1 - t) / 0.08));
    return { E, SV, TN, GZ, HD, B, P: P0, L, armK: L.body.arm, blinkList: blinks, talkAmt, mirror, ta, hta, headFlip, phi, mx, my: my - bob * 0.5, phase, walk, run, sit, crouch, lean, breath, tremble, sway, hx: B.hx + sway * 0.4 + tremble, hy: B.headCY, t, grip, held, wdir: wdir * (mirror ? -1 : 1), dirX, cycleL, idle, seed };
  };
  // ---- drawing ----
  // part: 'all' | 'body' (everything but the near arms, hands and held props) | 'arms' (just those) |
  //       { hand: 'L' | 'R' } or { item } (one hand or one held prop alone: used by the layout checks)
  A.draw = (ctx, t, part = 'all') => {
    if (A.hidden || A.alpha <= 0) return;
    const F = A.frame(t);
    ctx.save();
    if (A.alpha < 1) ctx.globalAlpha *= A.alpha;
    ctx.translate(A.x + F.mx + F.sway * 0.5 + F.tremble * 0.6, A.y + F.my);
    if (A.rot) ctx.rotate(A.rot * D2R);
    ctx.scale(A.scale * (F.mirror ? -1 : 1), A.scale);
    F.far = zoomOf(ctx) * 32 * F.B.headS < 46;
    drawPerson(ctx, A, F, t, part);
    ctx.restore();
  };
  return A;
}
function stanceVals(name) { return name === 'sit' ? { sit: 1, crouch: 0, lean: 0 } : name === 'crouch' || name === 'kneel' ? { sit: 0, crouch: 1, lean: 0 } : { sit: 0, crouch: 0, lean: 0 }; } // every key, so blends never lerp to undefined
// body landmarks for this frame
function B2(B, L, hs, drop, lean, breath, bob, E, HD, sit, shrug = 0) {
  const headS = B.headS;
  const nod = (E.nod || 0) + (HD.nod || 0);
  const headCY = -L.H + 17.2 * headS + drop + lean * 13 * hs - breath * 0.35 * hs - bob + nod * 1.2 * hs + shrug * 2.5 * hs;
  const chinY = headCY + 15.8 * headS;
  const shY = chinY + 6.2 * hs - shrug * 3.2 * hs + lean * 1.5 * hs;
  const hipY = -88 * hs + drop - bob;
  const waistY = lerp(shY, hipY, 0.66);
  const sx = B.sw - 4.4 * hs;
  return { headCY, chinY, shY, shJ: shY + 5.2 * hs, hipY, waistY, sx, hx: 0, nod, tilt: (HD.tilt || 0) + (E.tiltH || 0) };
}

// ---------- body drawing ----------
function drawPerson(ctx, A, F, t, part = 'all') {
  const L = A.L, B = F.B, O = L.outfit, hs = B.hs, phi = F.phi, c = Math.cos(phi), sn = Math.sin(phi);
  const skin = F.E.sick > 0 ? mix(L.skin, '#a9c07e', 0.4 * F.E.sick) : L.skin;
  // torso cross-sections: [y, half-width, front depth, back depth]
  const lev = [
    [B.shY - 1 * hs, B.neckW + 1.4 * hs, B.neckW, B.neckW],
    [B.shY + 0.8 * hs, B.sw - 4.5 * hs, B.sw * 0.45, B.sw * 0.45],
    [B.shY + 6.5 * hs, B.sw + 0.6 * hs, B.sw * 0.52, B.sw * 0.5],
    [B.shY + 17 * hs, B.sw - 1.2 * hs + B.chest * 1.2 * hs, B.sw * 0.58 + B.chest * 2 * hs, B.sw * 0.5],
    [lerp(B.shY + 17 * hs, B.waistY, 0.5), lerp(B.sw - 1.5 * hs, B.ww, 0.55) + B.belly * 3 * hs, B.sw * 0.58 + B.belly * 7 * hs, B.sw * 0.48],
    [B.waistY, B.ww, B.sw * 0.52 + B.belly * 9 * hs, B.sw * 0.46],
    [B.hipY, B.hw + B.belly * hs, B.hw * 0.6 + B.belly * 6 * hs, B.hw * 0.62],
    [B.hipY + 7 * hs, B.hw + 0.4 * hs, B.hw * 0.62, B.hw * 0.62],
  ];
  const ext = (a, d) => Math.sqrt(a * a * c * c + d * d * sn * sn);
  const levAt = (y) => { let i = 0; while (i < lev.length - 2 && lev[i + 1][0] < y) i++; const a = lev[i], b = lev[i + 1], k = clamp((y - a[0]) / Math.max(1e-3, b[0] - a[0])); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };
  // map a point on the torso front surface (lateral x0 at height y) to the turned view
  const TX = (x0, y) => { const [a, d] = levAt(y); return x0 * c + sn * d * Math.sqrt(Math.max(0, 1 - (x0 / Math.max(1, a)) ** 2)); };
  F.TX = TX;
  const torsoPts = [...lev.map(([y, a, df]) => [ext(a, df), y]), [TX(0, B.hipY + 7 * hs), B.hipY + (7 + 5 * B.belly) * hs], ...[...lev].reverse().map(([y, a, , db]) => [-ext(a, db), y])];
  const torso = curve(torsoPts, true, 0.5);
  // shoulder joints (L = screen-left, s = -1)
  const joint = (s) => [s * B.sx * c - 0.12 * B.sw * sn, B.shJ];
  const arms = { L: armGeom(F, -1, joint(-1), skin), R: armGeom(F, 1, joint(1), skin) };
  // far arm (turned body): behind the torso, except the forearm and hand of a hand that works in front of the chest
  const hands = { L: handPose(F, arms.L, -1, skin), R: handPose(F, arms.R, 1, skin) };
  F.torsoP = torso.p;
  const placed = F.held.map((it) => itemPlace(F, it, hands, t)).filter(Boolean);
  const farSide = F.ta > 0.3 ? 'R' : null, farFront = !!farSide && (F.P[farSide + 'fwd'] > 0.5 || placed.some((p) => p.both));
  if (typeof part === 'object') { // one hand or one prop alone, for the layout checks
    if (part.hand) { const sd = F.mirror ? (part.hand === 'R' ? 'L' : 'R') : part.hand, H = hands[sd]; if (H && !(H.hide > 0.5)) drawHandWhole(ctx, H); }
    if (part.item) { const p = placed.find((q) => q.it === part.item); if (p) drawPlaced(ctx, F, p, t); }
    return;
  }
  const bodyPart = part === 'all' || part === 'body', armPart = part === 'all' || part === 'arms';
  if (bodyPart) {
    // 1) long hair behind everything
    if (L.hair === 'long') headSpace(ctx, F, () => drawHairBack(ctx, L, F));
    // 2) far arm behind the torso (its hand and props too, unless that hand works in front of the chest)
    if (farSide) { ctx.save(); drawArm(ctx, L, F, arms[farSide], true, farFront ? 'upper' : 'all'); ctx.restore(); if (!farFront) drawHands(ctx, F, [farSide], hands, placed, t); }
    // 3) legs, skirt
    drawLegs(ctx, L, F, skin);
    if (O.skirt) drawSkirt(ctx, L, F);
    // 4) torso + clothing
    drawTorso(ctx, L, F, torso, TX, skin);
    // 5) neck + neckline + head
    drawNeck(ctx, L, F, skin);
    headSpace(ctx, F, () => drawHead(ctx, L, F, skin));
  }
  if (!armPart) return;
  // 6) arms, then hands and held props in grip order (see GRIPS)
  if (farSide && farFront) drawArm(ctx, L, F, arms[farSide], true, 'fore');
  const near = ['L', 'R'].filter((sd) => sd !== farSide), front = farFront ? ['L', 'R'] : near;
  if (F.P.order) { // crossed: draw each arm complete in turn (R on top)
    for (const sd of ['L', 'R']) { if (sd !== farSide) drawArm(ctx, L, F, arms[sd], false); if (front.includes(sd)) drawHands(ctx, F, [sd], hands, placed, t); }
  } else {
    for (const sd of near) drawArm(ctx, L, F, arms[sd], false);
    drawHands(ctx, F, front, hands, placed, t);
  }
}
// hands of the given sides with their held props: 'behind' grips draw the prop first and the whole hand over it (fingers
// wrap the handle), 'thumb' grips put the palm and fingers behind the prop and the thumb over it, 'over' puts the prop on top
function drawHands(ctx, F, sides, hands, placed, t) {
  const mine = placed.filter((p) => p.sides.some((sd) => sides.includes(sd)) && p.sides.every((sd) => sides.includes(sd) || p.sides.length === 1));
  const order = (sd) => { const p = mine.find((q) => q.sides.includes(sd)); return p ? (GRIPS[p.it.grip] || GRIPS.wrap).order : null; };
  for (const sd of sides) { const o = order(sd); if (o === 'over') drawHandWhole(ctx, hands[sd]); else if (o !== 'behind') drawHandBody(ctx, hands[sd]); }
  for (const p of mine) drawPlaced(ctx, F, p, t);
  for (const sd of sides) { const o = order(sd); if (o === 'behind') drawHandWhole(ctx, hands[sd]); else if (o !== 'over') drawThumb(ctx, hands[sd]); }
}
// where a held prop goes this frame. One hand: at the grip point, turned with the wrist (or kept upright). Both hands: its
// anchors on the two grip points (centre + angle between them), real size.
function itemPlace(F, it, hands, t) {
  if (it.hand === 'both') {
    const a = gripOf(hands.L, it.grip), b = gripOf(hands.R, it.grip), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let ax = 0, ay = 0, aang = 0;
    if (it.anchors) { ax = (it.anchors[0][0] + it.anchors[1][0]) / 2; ay = (it.anchors[0][1] + it.anchors[1][1]) / 2; aang = Math.atan2(it.anchors[1][1] - it.anchors[0][1], it.anchors[1][0] - it.anchors[0][0]); }
    // drawn mirrored characters keep the prop readable: un-mirror around the grip midpoint
    return { it, sides: ['L', 'R'], x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, rot: it.rotate ? (F.mirror ? -ang - aang : ang - aang) : 0, ax, ay, span, angle: ang, both: true, unit: hands.L.s };
  }
  const sd = F.mirror ? (it.hand === 'R' ? 'L' : 'R') : it.hand, H = hands[sd];
  if (!H || H.hide > 0.5 || H.s <= 0) return null;
  const [x, y] = gripOf(H, it.grip);
  const sw = it.upright ? (Math.sin(F.phase + (sd === 'R' ? Math.PI : 0)) * 0.16 * F.walk + noise1(t * 0.9, 'sw' + F.seed + sd) * 0.04 * F.idle) * it.swing : 0;
  return { it, sides: [sd], x, y, H, sw, span: 0, angle: H.rot, both: false, unit: H.s };
}
function drawPlaced(ctx, F, p, t) {
  const it = p.it;
  ctx.save(); ctx.translate(p.x + (F.mirror ? -it.dx : it.dx), p.y + it.dy);
  if (p.both) {
    if (F.mirror && !it.mirror) ctx.scale(-1, 1);
    ctx.rotate(p.rot); ctx.translate(-p.ax, -p.ay);
    it.draw(ctx, t, { span: p.span, angle: p.angle, hand: 'both', mirror: F.mirror, grip: it.grip, unit: p.unit });
  } else if (it.upright || !it.rotate) {
    ctx.rotate(p.sw); if (F.mirror && !it.mirror) ctx.scale(-1, 1);
    ctx.rotate(it.tilt * D2R); ctx.translate(-it.anchor[0], -it.anchor[1]);
    it.draw(ctx, t, { span: 0, angle: 0, hand: p.sides[0], mirror: F.mirror, grip: it.grip, unit: p.unit });
  } else {
    // grip space: x along the knuckles, y toward the fingertips; the prop's axis lies along x
    const H = p.H, thumb = (GRIPS[it.grip] || GRIPS.wrap).order === 'thumb'; ctx.rotate(H.rot); ctx.scale(H.fx, 1);
    let flipped = false;
    if (it.angle != null) { // make the axis point at the requested angle (a 'thumb' grip keeps the prop's inside toward the fingers)
      const th = (F.mirror ? 180 - it.angle : it.angle) * D2R, along = H.fx * Math.cos(H.rot) * Math.cos(th) + H.fx * Math.sin(H.rot) * Math.sin(th);
      if (along < 0) { if (thumb) { ctx.scale(-1, 1); flipped = true; } else ctx.rotate(Math.PI); }
    }
    ctx.rotate((-it.axis + it.tilt) * D2R);
    if ((F.mirror ? -1 : 1) * H.fx * (flipped ? -1 : 1) < 0 && !it.mirror && !(thumb && it.angle != null)) ctx.scale(-1, 1); // keep text on the prop readable
    ctx.translate(-it.anchor[0], -it.anchor[1]);
    it.draw(ctx, t, { span: 0, angle: H.rot, hand: p.sides[0], mirror: F.mirror, grip: it.grip, unit: p.unit });
  }
  ctx.restore();
}
// run fn with the context in head space (eye-line centre, head units, tilt, optional extra mirror)
function headSpace(ctx, F, fn) {
  ctx.save();
  ctx.translate(F.hx + Math.sin(F.phi) * 1.4 * F.B.hs, F.hy);
  const tilt = (F.B.tilt + noise1(F.t * 0.3, 'ht') * 1.2 + (F.E.tremble ? noise1(F.t * 18, 'hq') * F.E.tremble * 1.5 : 0)) * D2R;
  ctx.translate(0, 15 * F.B.headS); ctx.rotate(tilt); ctx.translate(0, -15 * F.B.headS);
  ctx.scale(F.B.headS * (F.headFlip ? -1 : 1), F.B.headS);
  fn();
  ctx.restore();
}

function armGeom(F, s, S0, skin) {
  const P = F.P, B = F.B, pre = s < 0 ? 'L' : 'R', g = (k) => P[pre + k], t = F.t, hs = B.hs;
  let tx = g('tx'), ty = g('ty');
  // motion layers
  if (g('wave') > 0) { tx += Math.sin(t * 15) * 2.5 * hs * g('wave'); }
  if (g('rub') > 0) { tx += Math.sin(t * 13) * 1.6 * hs * g('rub') * s; ty += Math.cos(t * 13) * 0.8 * hs * g('rub'); }
  if (g('count') > 0) { ty += Math.max(0, Math.sin(t * 7 + (s > 0 ? 1.6 : 0))) * -2.2 * hs * g('count'); }
  if (g('write') > 0) { tx += Math.sin(t * 9) * 1.4 * hs * g('write'); ty += Math.sin(t * 23) * 0.5 * hs * g('write'); }
  if (g('swirl') > 0) { tx += Math.cos(t * 5.2) * 3 * hs * g('swirl') * s; ty += Math.sin(t * 5.2) * 1.4 * hs * g('swirl'); }
  // arm swing while walking: opposite to the leg on the same side; arms busy with a prop swing less
  if (g('run') > 0 || F.walk > 0) { const free = 1 - 0.85 * clamp(Math.max(g('abs'), g('gp'))), sw = Math.sin(F.phase + (s > 0 ? Math.PI : 0)) * free; ty -= Math.max(0, sw) * (2 + 6 * F.run) * hs * F.walk; tx += sw * (4 + 10 * F.run) * hs * F.walk * Math.sin(F.phi) * s; }
  // idle drift: hands are never locked in place (less while gripping a prop)
  if (F.idle > 0) { const k = F.idle * (1 - F.walk) * (g('gp') > 0.5 || g('abs') > 0.5 ? 0.45 : 1); tx += noise1(t * 0.42, 'ax' + pre + F.seed) * 0.9 * hs * k; ty += (noise1(t * 0.37, 'ay' + pre + F.seed) * 0.7 - F.breath * 0.3) * hs * k; }
  const fore = g('fore');
  const a = B.ua * (1 - 0.5 * fore) * (1 - 0.45 * g('short')), b = B.fa * (1 - 0.55 * fore);
  let T = [S0[0] + s * tx, S0[1] + ty];
  // abs: tx is measured from the body centre (both hands around one prop); a turned body carries the prop toward its front
  if (g('abs') > 0.01) T = [lerp(T[0], g('ox') + Math.sin(F.phi) * 12 * hs + s * tx, clamp(g('abs'))), T[1]];
  // gp: T is where the grip point goes, so step the wrist back along the hand (the prop lands exactly at T)
  if (g('gp') > 0.01) {
    const rot = -s * g('ha') * D2R, fx = (s * Math.cos(rot)) < 0 ? -1 : 1, sc = 1.06 * hs * F.L.body.hand * (1 + 0.85 * fore);
    const pt = (GRIPS[F.grip?.[pre]] || GRIPS.wrap).pt, gx = pt[0] * fx * sc, gy = pt[1] * sc, k = clamp(g('gp'));
    T = [T[0] - (gx * Math.cos(rot) - gy * Math.sin(rot)) * k, T[1] - (gx * Math.sin(rot) + gy * Math.cos(rot)) * k];
  }
  const { E, W } = ik(S0, T, a, b, s, g('bend'));
  const fdx = W[0] - E[0], fdy = W[1] - E[1];
  const foreAng = Math.atan2(s * fdx, fdy) / D2R;
  let ha = lerp(g('ha'), foreAng, clamp(g('haf')));
  if (g('wave') > 0) ha += Math.sin(t * 15) * 16 * g('wave');
  const r0 = 5.2 * hs * F.armK, r1 = 4.15 * hs * F.armK, r2 = 3.2 * hs * F.armK * (1 + 0.6 * fore);
  return { s, S: S0, E, W, ha, fore, r: [r0, r1, r2] };
}
function handPose(F, G, s, skin) {
  const P = F.P, pre = s < 0 ? 'L' : 'R';
  const rot = -s * G.ha * D2R;
  // thumb toward the body midline: local -x must point inward (-s)
  const fx = (s * Math.cos(rot)) < 0 ? -1 : 1;
  const sc = 1.06 * F.B.hs * F.L.body.hand * (1 + 0.85 * G.fore);
  return { x: G.W[0], y: G.W[1], rot, fx, s: sc, c0: P[pre + 'c0'], c1: P[pre + 'c1'], c2: P[pre + 'c2'], c3: P[pre + 'c3'], sp: P[pre + 'sp'], th: P[pre + 'th'], pm: P[pre + 'pm'], hide: P[pre + 'hide'], skin, side: pre };
}
// outline for an arm in front of the body: ink everywhere except inside the torso near the shoulder joint, so the sleeve
// grows out of the shoulder instead of sitting on it like a balloon
function silJoin(ctx, shapes, J, R, torsoP, k = 1) {
  if (!torsoP) { sil(ctx, shapes, k); return; }
  const big = 1e4;
  ctx.save(); const p1 = new Path2D(); p1.rect(-big, -big, 2 * big, 2 * big); p1.moveTo(J[0] + R, J[1]); p1.arc(J[0], J[1], R, 0, Math.PI * 2); ctx.clip(p1, 'evenodd'); sil(ctx, shapes, k); ctx.restore();
  ctx.save(); const p2 = new Path2D(); p2.arc(J[0], J[1], R, 0, Math.PI * 2); ctx.clip(p2); const p3 = new Path2D(); p3.rect(-big, -big, 2 * big, 2 * big); p3.addPath(torsoP); ctx.clip(p3, 'evenodd'); sil(ctx, shapes, k); ctx.restore();
}
// seg: 'all' | 'upper' (shoulder to elbow) | 'fore' (elbow to wrist)
function drawArm(ctx, L, F, G, behind, seg = 'all') {
  const O = L.outfit, skin = F.E.sick > 0 ? mix(L.skin, '#a9c07e', 0.4 * F.E.sick) : L.skin, [r0, r1, r2] = G.r;
  const S0 = G.S, E = G.E, W = G.W, U = seg !== 'fore', Fo = seg !== 'upper';
  const up = capsule(S0[0], S0[1], E[0], E[1], r0, r1), fo = capsule(E[0], E[1], W[0], W[1], r1, r2);
  const kind = O.sleeves || 'long', cloth = O.coat && kind === 'coat' ? O.coat : O.shirt;
  const dim = behind ? { shade: 0.45, key: 0 } : {};
  const shapes = [U && up, Fo && fo].filter(Boolean), joinR = r0 * 1.75;
  if (!behind && U) silJoin(ctx, shapes, S0, joinR, F.torsoP); else sil(ctx, shapes);
  if (kind === 'short') {
    const m = lerp2(S0, E, 0.6); const sl = capsule(S0[0], S0[1], m[0], m[1], r0 * 1.18, r0 * 1.08);
    if (Fo) fill(ctx, fo, skin, dim);
    if (U) { fill(ctx, up, skin, dim); if (!behind) silJoin(ctx, [sl], S0, joinR, F.torsoP, 0.8); else sil(ctx, [sl], 0.8); fill(ctx, sl, O.shirt, dim); }
  } else if (kind === 'rolled') {
    const m = lerp2(E, W, 0.4), fl = Math.hypot(W[0] - E[0], W[1] - E[1]) || 1, ux = (W[0] - E[0]) / fl, uy = (W[1] - E[1]) / fl, rc = lerp(r1, r2, 0.4) * 1.22, bl = Math.min(2.6 * F.B.hs, fl * 0.3);
    const cuff = poly([[m[0] - uy * rc - ux * bl, m[1] + ux * rc - uy * bl], [m[0] + uy * rc - ux * bl, m[1] - ux * rc - uy * bl], [m[0] + uy * rc + ux * bl, m[1] - ux * rc + uy * bl], [m[0] - uy * rc + ux * bl, m[1] + ux * rc + uy * bl]], true);
    const fs = capsule(E[0], E[1], m[0], m[1], r1 * 1.06, lerp(r1, r2, 0.4) * 1.08);
    if (Fo) fill(ctx, fo, skin, dim);
    if (U) fill(ctx, up, O.shirt, dim);
    if (Fo) { fill(ctx, fs, O.shirt, dim); paint(ctx, cuff, { fill: lighten(O.shirt, 0.05), ink: INK * 0.8, shade: 0.3, soft: 0, ...dim }); }
    if (U) ink(ctx, [lerp2(S0, E, 0.55), lerp2(S0, E, 0.75)], 0.35, darken(O.shirt, 0.3), 0.5);
  } else {
    if (Fo) fill(ctx, fo, cloth, dim);
    if (U) fill(ctx, up, cloth, dim);
    if (Fo) {
      const m = lerp2(E, W, 0.9), cuffC = kind === 'coat' ? O.shirt : darken(cloth, 0.12);
      const cuff = capsule(m[0], m[1], W[0], W[1], r2 * 1.12, r2 * 1.1); paint(ctx, cuff, { fill: cuffC, ink: INK * 0.7, shade: 0.3, soft: 0, ...dim });
    }
    if (U && Fo) ink(ctx, [lerp2(S0, E, 0.7), lerp2(E, W, 0.12)], 0.35, darken(cloth, 0.35), 0.45);
  }
}

function drawLegs(ctx, L, F, skin) {
  const B = F.B, O = L.outfit, hs = B.hs, c = Math.cos(F.phi), sn = Math.sin(F.phi), lr = L.body.leg;
  const st = 1 - F.sit - F.crouch;
  const J = (s) => {
    const hip = [s * B.hw * 0.47, lerp(lerp(-83, -43, F.sit), -36, F.crouch) * hs + (st > 0 ? 0 : 0)];
    hip[1] = B.hipY + 5 * hs;
    const knee = [s * lerp(lerp(B.hw * 0.45, B.hw * 0.56, F.sit), B.hw + 11 * hs, F.crouch), lerp(lerp(-45, -41, F.sit), -60, F.crouch) * hs];
    const ank = [s * lerp(lerp(B.hw * 0.42, B.hw * 0.5, F.sit), B.hw * 0.8, F.crouch), -7 * hs];
    knee[0] += F.crouch * 15 * hs * sn / Math.max(0.3, c); ank[0] += F.crouch * 3 * hs * sn;
    const sq = (p) => [p[0] * c, p[1]];
    const out = { hip: sq(hip), knee: sq(knee), ank: sq(ank) };
    // walking: each foot is planted for 60% of the cycle and slides back exactly as fast as the body moves forward (so it
    // stays put on the ground), then swings forward lifted. Offsets are in screen-aligned units, after the turn.
    if (F.walk > 0) {
      const u = ((F.phase / (2 * Math.PI) + (s > 0 ? 0.5 : 0)) % 1 + 1) % 1;
      let rel, lift;
      if (u < 0.6) { rel = 0.5 - u / 0.6; lift = 0; } else { const v = (u - 0.6) / 0.4; rel = -0.5 + smooth(v); lift = Math.sin(v * Math.PI); }
      const dx = rel * 0.6 * F.cycleL * F.dirX * F.walk * F.wdir, up = lift * F.walk;
      out.ank[0] += dx; out.knee[0] += dx * 0.5 + F.wdir * up * 4 * hs;
      out.ank[1] -= up * (8 + 9 * F.run) * hs; out.knee[1] -= up * (5 + 6 * F.run) * hs;
    }
    return out;
  };
  const pants = O.pants || '#4d4339';
  const legs = [-1, 1].map((s) => {
    const j = J(s), r0 = 8.2 * hs * lr, r1 = 6.2 * hs * lr, r2 = 4.9 * hs * lr;
    return { s, j, th: capsule(j.hip[0], j.hip[1], j.knee[0], j.knee[1], r0, r1 * (1 + 0.15 * F.sit)), sh: capsule(j.knee[0], j.knee[1], j.ank[0], j.ank[1], r1, r2) };
  });
  const pelvis = rrect(-B.hw * (c * 0.92 + 0.08), B.hipY - 3 * hs, B.hw * 2 * (c * 0.92 + 0.08), 14 * hs, 6 * hs);
  // far leg first (turned), then near
  const order = F.ta > 0.2 ? [legs[1], legs[0]] : legs;
  for (const lg of order) {
    sil(ctx, [lg.th, lg.sh]);
    if (!O.skirt || O.top === 'blouse') { fill(ctx, lg.sh, pants); fill(ctx, lg.th, pants); ink(ctx, [lerp2(lg.j.knee, lg.j.ank, 0.15), lerp2(lg.j.knee, lg.j.ank, 0.6)], 0.3, darken(pants, 0.35), 0.4); }
    drawShoe(ctx, L, F, lg.j.ank, lg.s);
  }
  if (!O.skirt && F.crouch < 0.5) { sil(ctx, [pelvis]); fill(ctx, pelvis, pants); }
}
function drawShoe(ctx, L, F, a, s) {
  const O = L.outfit, hs = F.B.hs, sn = Math.sin(F.phi), col = O.shoeColor || '#3b271b';
  const w = 6.3 * hs * (L.body.leg * 0.5 + 0.5), toe = 8.5 * hs * sn, y0 = a[1] - 3.5 * hs, y1 = a[1] + 7 * hs;
  const sh = curve([[a[0] - w, y0], [a[0] + w * 0.9, y0 - 0.4 * hs], [a[0] + w + toe, y1 - 3 * hs], [a[0] + w * 0.8 + toe, y1], [a[0] - w * 1.05, y1], [a[0] - w * 1.15, y1 - 3.5 * hs]], true, 0.45);
  paint(ctx, sh, { fill: col, ink: INK, shade: 0.35, soft: 0, gloss: O.shoes === 'shoes' ? 0.5 : 0.15 });
  if (O.shoes === 'sneakers') { const sole = rrect(a[0] - w * 1.08, y1 - 1.8 * hs, w * 2.1 + toe, 1.8 * hs, 0.8 * hs); paint(ctx, sole, { fill: '#f6f3ee', ink: INK * 0.6, shade: 0.1, soft: 0 }); }
  else ink(ctx, [[a[0] - w * 1.05, y1 - 1.2 * hs], [a[0] + w * 0.85 + toe, y1 - 1.2 * hs]], 0.4, darken(col, 0.4), 0.6, false);
}
function drawSkirt(ctx, L, F) {
  const B = F.B, O = L.outfit, hs = B.hs, hem = lerp(-9 * hs, -38 * hs, Math.max(F.sit, F.crouch)), w0 = B.ww + 1 * hs, w1 = B.hw + 11 * hs * (1 - 0.3 * F.sit);
  const sk = curve([[-w0, B.waistY], [w0, B.waistY], [w1 * 0.9, lerp(B.waistY, hem, 0.6)], [w1, hem], [0, hem + 1.5 * hs], [-w1, hem], [-w1 * 0.9, lerp(B.waistY, hem, 0.6)]], true, 0.5);
  paint(ctx, sk, { fill: O.skirt, ink: INK, shade: 0.35, soft: 0 });
  for (const x of [-0.5, 0.15, 0.6]) ink(ctx, [[x * w0, B.waistY + 8 * hs], [x * w1 * 1.1, hem - 2 * hs]], 0.35, darken(O.skirt, 0.3), 0.5);
}
function drawTorso(ctx, L, F, torso, TX, skin) {
  const B = F.B, O = L.outfit, hs = B.hs, sn = Math.sin(F.phi);
  const top = O.top, shirt = O.shirt;
  paint(ctx, torso, { fill: top === 'hoodie' || top === 'tee' ? shirt : shirt, ink: INK * 1.05, shade: 0.36, soft: 0, rim: LIGHT.rimAmt * 0.8 });
  ctx.save(); ctx.clip(torso.p);
  const fx = (x0, y) => TX(x0, y);
  // folds
  ink(ctx, [[fx(-B.sw * 0.55, B.shY + 18 * hs), B.shY + 18 * hs], [fx(-B.sw * 0.3, B.shY + 24 * hs), B.shY + 24 * hs]], 0.35, darken(shirt, 0.3), 0.5);
  ink(ctx, [[fx(B.sw * 0.55, B.shY + 19 * hs), B.shY + 19 * hs], [fx(B.sw * 0.32, B.shY + 25 * hs), B.shY + 25 * hs]], 0.35, darken(shirt, 0.3), 0.5);
  if (O.plaid) { ctx.save(); ctx.globalAlpha *= 0.22; ctx.strokeStyle = darken(shirt, 0.6); ctx.lineWidth = 1.4 * hs; for (let x = -40; x <= 40; x += 6) { ctx.beginPath(); ctx.moveTo(fx(x * hs, B.shY), B.shY - 5); ctx.lineTo(fx(x * hs, B.hipY), B.hipY + 12); ctx.stroke(); } for (let y = B.shY; y < B.hipY + 10; y += 6 * hs) { ctx.beginPath(); ctx.moveTo(-60, y); ctx.lineTo(60, y); ctx.stroke(); } ctx.restore(); }
  if (top === 'hoodie') {
    const py0 = lerp(B.shY, B.hipY, 0.62), py1 = B.hipY + 2 * hs;
    const pocket = curve([[fx(-B.ww * 0.62, py0), py0], [fx(B.ww * 0.62, py0), py0], [fx(B.ww * 0.8, py1), py1], [fx(-B.ww * 0.8, py1), py1]], true, 0.15);
    paint(ctx, pocket, { fill: shirt, ink: INK * 0.7, shade: 0.2, soft: 0 });
    const band = rrect(-80, B.hipY + 4 * hs, 160, 4 * hs, 0); solid(ctx, band, darken(shirt, 0.18), 0.9);
  }
  if (top === 'button' || top === 'dress-shirt' || top === 'frontier') {
    const x = (y) => fx(0, y), y0 = B.shY + 1 * hs, y1 = top === 'frontier' ? B.shY + 15 * hs : B.hipY;
    ink(ctx, [[x(y0), y0], [x(y1), y1]], 0.4, darken(shirt, 0.35), 0.7, false);
    for (let y = y0 + 4 * hs; y < y1; y += 7 * hs) solid(ctx, circle(x(y) + 1.1 * hs, y, 0.75 * hs), darken(shirt, 0.25), 0.9);
  }
  if (O.tucked && !O.skirt) { const band = rrect(-80, B.hipY - 1 * hs, 160, 5 * hs, 0); solid(ctx, band, darken(O.pants || '#4d4339', 0.08)); ink(ctx, [[-80, B.hipY - 1 * hs], [80, B.hipY - 1 * hs]], 0.6, null, 0.8, false); if (!O.suspenders && !O.coat) { const bk = rrect(fx(0, B.hipY) - 2.4 * hs, B.hipY - 0.4 * hs, 4.8 * hs, 3.8 * hs, 0.6 * hs); paint(ctx, bk, { fill: '#b89a55', ink: INK * 0.6, shade: 0.2, soft: 0 }); } }
  ctx.restore();
  // waistcoat
  if (O.vest) {
    const w = (x0, y) => [fx(x0, y), y];
    const y0 = B.shY, vy = B.shY + (O.coat ? 15 : 19) * hs;
    const vest = curve([w(-B.sw + 4.6 * hs, y0 + 1.5 * hs), w(-B.neckW - 2.4 * hs, y0 + 0.6 * hs), w(0, vy), w(B.neckW + 2.4 * hs, y0 + 0.6 * hs), w(B.sw - 4.6 * hs, y0 + 1.5 * hs), w(B.sw - 1.6 * hs, y0 + 17 * hs), w(B.ww + 0.4 * hs, B.waistY), w(B.hw - 0.4 * hs, B.hipY + 1 * hs), w(4 * hs, B.hipY + 6 * hs), w(0, B.hipY + 3.6 * hs), w(-4 * hs, B.hipY + 6 * hs), w(-B.hw + 0.4 * hs, B.hipY + 1 * hs), w(-B.ww - 0.4 * hs, B.waistY), w(-B.sw + 1.6 * hs, y0 + 17 * hs)], true, 0.3);
    ctx.save(); ctx.clip(torso.p); paint(ctx, vest, { fill: O.vest, ink: INK * 0.9, shade: 0.36, soft: 0 }); ctx.restore();
    ink(ctx, [w(0, vy), w(0, B.hipY + 3.6 * hs)], 0.45, darken(O.vest, 0.45), 0.8, false);
    for (let y = vy + 3 * hs; y < B.hipY; y += 5.5 * hs) paint(ctx, circle(fx(0, y) + 1 * hs, y, 0.8 * hs), { fill: '#d4b462', ink: INK * 0.4, shade: 0.2, soft: 0, gloss: 0.6 });
    if (O.chain) ink(ctx, [w(1 * hs, vy + 9 * hs), w(6 * hs, vy + 13 * hs), w(B.ww * 0.62, vy + 10 * hs)], 0.5, '#d9b75a', 0.95);
  }
  if (O.suspenders) for (const s of [-1, 1]) {
    const p = [[fx(s * B.sw * 0.5, B.shY + 1 * hs), B.shY + 1 * hs], [fx(s * B.sw * 0.47, B.shY + 14 * hs), B.shY + 14 * hs], [fx(s * B.ww * 0.5, B.hipY), B.hipY]];
    const sh = ribbon(thru(p[0], p[1], p[2], 10), () => 3.2 * hs); paint(ctx, sh, { fill: O.suspenders, ink: INK * 0.6, shade: 0.3, soft: 0 });
    solid(ctx, circle(p[2][0], p[2][1] + 0.5 * hs, 0.9 * hs), '#c9a95a');
  }
  if (O.apron) {
    // bib apron: neck strap, a bib that follows the chest, ties at the waist, a skirt over the thighs
    const w = (x0, y) => [fx(x0, y), y], by = B.shY + 9 * hs, bw = B.ww * 0.5;
    for (const s of [-1, 1]) { const st = ribbon([w(s * bw * 0.92, by + 0.5 * hs), w(s * (B.neckW + 1.2 * hs), B.shY + 1.5 * hs), w(s * (B.neckW + 0.4 * hs), B.shY - 1.5 * hs)], () => 2.1 * hs); paint(ctx, st, { fill: darken(O.apron, 0.12), ink: INK * 0.6, shade: 0.25, soft: 0 }); }
    const ap = curve([w(-bw, by + 1 * hs), w(0, by - 0.6 * hs), w(bw, by + 1 * hs), w(B.ww * 0.6, B.waistY - 2 * hs), w(B.ww * 0.86, B.waistY + 2 * hs), w(B.hw + 2 * hs, B.hipY + 34 * hs), w(0, B.hipY + 35 * hs), w(-B.hw - 2 * hs, B.hipY + 34 * hs), w(-B.ww * 0.86, B.waistY + 2 * hs), w(-B.ww * 0.6, B.waistY - 2 * hs)], true, 0.3);
    paint(ctx, ap, { fill: O.apron, ink: INK * 0.9, shade: 0.3, soft: 0, rim: LIGHT.rimAmt * 0.6 });
    ctx.save(); ctx.clip(ap.p); ink(ctx, [w(-B.ww * 0.95, B.waistY + 0.5 * hs), w(0, B.waistY + 1.4 * hs), w(B.ww * 0.95, B.waistY + 0.5 * hs)], 0.5, darken(O.apron, 0.35), 0.7); ink(ctx, [w(-B.ww * 0.3, B.waistY + 10 * hs), w(-B.ww * 0.38, B.hipY + 30 * hs)], 0.35, darken(O.apron, 0.3), 0.5); ink(ctx, [w(B.ww * 0.4, B.waistY + 12 * hs), w(B.ww * 0.5, B.hipY + 30 * hs)], 0.35, darken(O.apron, 0.3), 0.5); ctx.restore();
  }
  if (O.coat) {
    // coat body: the torso minus an opening down the middle, with lapels
    const w = (x0, y) => [fx(x0, y), y], open = 4.5 * hs;
    for (const s of [-1, 1]) {
      const side = curve([w(s * (B.neckW + 1.6 * hs), B.shY - 0.5 * hs), w(s * (B.sw - 4.2 * hs), B.shY + 0.5 * hs), w(s * (B.sw + 0.8 * hs), B.shY + 7 * hs), w(s * (B.sw - 0.6 * hs), B.shY + 18 * hs), w(s * (B.ww + 1.2 * hs), B.waistY), w(s * (B.hw + 1.6 * hs), B.hipY + 6 * hs), w(s * open * 1.6, B.hipY + 6 * hs), w(s * open, B.waistY), w(s * open * 1.1, B.shY + 16 * hs)], true, 0.3);
      paint(ctx, side, { fill: O.coat, ink: INK, shade: 0.38, soft: 0, rim: LIGHT.rimAmt * 0.8 });
      const lap = poly([w(s * (B.neckW + 1.5 * hs), B.shY - 0.3 * hs), w(s * (B.neckW + 6.5 * hs), B.shY + 5 * hs), w(s * (B.neckW + 4.5 * hs), B.shY + 8 * hs), w(s * open * 1.05, B.shY + 18 * hs), w(s * open * 1.1, B.shY + 15 * hs)], true);
      paint(ctx, lap, { fill: lighten(O.coat, 0.1), ink: INK * 0.8, shade: 0.3, soft: 0 });
      // coat tails over the thighs
      const ty0 = B.hipY + 4 * hs, ty1 = lerp(B.hipY + 4 * hs, -40 * B.hs, 1 - 0.6 * F.sit - 0.7 * F.crouch);
      const tail = curve([w(s * (B.ww + 1 * hs), ty0), w(s * open * 1.4, ty0), w(s * open * 1.2, ty1), w(s * (B.hw + 4 * hs), ty1 + 1 * hs)], true, 0.2);
      paint(ctx, tail, { fill: O.coat, ink: INK, shade: 0.4, soft: 0 });
    }
    for (let k = 0; k < 2; k++) paint(ctx, circle(fx(-open * 1.3, B.waistY - 2 * hs + k * 6 * hs), B.waistY - 2 * hs + k * 6 * hs, 0.9 * hs), { fill: darken(O.coat, 0.2), ink: INK * 0.4, shade: 0.2, soft: 0 });
  }
}
function drawNeck(ctx, L, F, skin) {
  const B = F.B, O = L.outfit, hs = B.hs, nx = F.hx + Math.sin(F.phi) * 1.2 * hs;
  if (O.top === 'hoodie') { // the hood bunched behind the neck
    const y = B.shY, n = B.neckW;
    const hood = curve([[nx - n - 7.5 * hs, y + 3 * hs], [nx - n - 6.5 * hs, y - 5 * hs], [nx - n - 1 * hs, y - 8.5 * hs], [nx + n + 1 * hs, y - 8.5 * hs], [nx + n + 6.5 * hs, y - 5 * hs], [nx + n + 7.5 * hs, y + 3 * hs], [nx + n + 1.5 * hs, y + 1.5 * hs], [nx - n - 1.5 * hs, y + 1.5 * hs]], true, 0.5);
    paint(ctx, hood, { fill: darken(O.shirt, 0.06), ink: INK, shade: 0.4, soft: 0 });
  }
  const neck = rrect(nx - B.neckW, B.chinY - 7 * B.headS, B.neckW * 2, B.shY - B.chinY + 9 * hs, B.neckW * 0.6);
  sil(ctx, [neck]); fill(ctx, neck, skin, { shade: 0.35 });
  // jaw shadow on the neck
  ctx.save(); ctx.clip(neck.p); solid(ctx, ellipse(nx, B.chinY + 0.5 * hs, B.neckW * 1.6, 3.6 * hs), shadowOf(skin, 0.6), 0.75); ctx.restore();
  // necklines
  const y = B.shY, n = B.neckW, top = O.top;
  if (top === 'frontier' || top === 'dress-shirt' || top === 'button' || top === 'blouse') {
    const col = ribbon(thru([nx - n - 1.2 * hs, y - 1.6 * hs], [nx, y + 1.6 * hs], [nx + n + 1.2 * hs, y - 1.6 * hs], 10), () => 2.4 * hs);
    paint(ctx, col, { fill: O.shirt, ink: INK * 0.8, shade: 0.25, soft: 0 });
    if (top === 'button' || top === 'dress-shirt') for (const s of [-1, 1]) { const pt = poly([[nx + s * 0.4 * hs, y + 1.2 * hs], [nx + s * (n + 2.4 * hs), y - (top === 'dress-shirt' ? 3.6 : 1.4) * hs], [nx + s * (n + 3.2 * hs), y + 2.6 * hs]], true); paint(ctx, pt, { fill: O.shirt, ink: INK * 0.8, shade: 0.2, soft: 0 }); }
  } else if (top === 'tee' || top === 'dress') {
    const col = ribbon(thru([nx - n - 1.5 * hs, y - 1.2 * hs], [nx, y + 3.2 * hs], [nx + n + 1.5 * hs, y - 1.2 * hs], 10), () => 1.7 * hs);
    paint(ctx, col, { fill: O.collar || darken(O.shirt, 0.12), ink: INK * 0.7, shade: 0.2, soft: 0 });
  } else if (top === 'hoodie') {
    const col = ribbon(thru([nx - n - 1.6 * hs, y - 0.8 * hs], [nx, y + 4 * hs], [nx + n + 1.6 * hs, y - 0.8 * hs], 10), () => 2.2 * hs);
    paint(ctx, col, { fill: darken(O.shirt, 0.1), ink: INK * 0.8, shade: 0.2, soft: 0 });
    for (const s of [-1, 1]) { ink(ctx, [[nx + s * 2.4 * hs, y + 3.6 * hs], [nx + s * 2.9 * hs, y + 11 * hs], [nx + s * 2.5 * hs, y + 16 * hs]], 0.55, '#efe9e2', 0.95); solid(ctx, rrect(nx + s * 2.5 * hs - 0.6 * hs, y + 15.5 * hs, 1.2 * hs, 2.4 * hs, 0.4 * hs), '#d8d0c6'); }
  }
  if (O.cravat) {
    const k = circle(nx, y + 1.4 * hs, 1.6 * hs);
    for (const s of [-1, 1]) { const wing = curve([[nx, y + 1.4 * hs], [nx + s * 4.2 * hs, y - 0.8 * hs], [nx + s * 4.6 * hs, y + 3.8 * hs]], true, 0.4); paint(ctx, wing, { fill: O.cravat, ink: INK * 0.7, shade: 0.3, soft: 0 }); }
    paint(ctx, k, { fill: O.cravat, ink: INK * 0.7, shade: 0.3, soft: 0 });
  }
}

// ---------- the head (head space: eye-line centre at 0,0; the head spans about x -12..12, y -17..16) ----------
function headPts(L, m) {
  const J = JAWS[L.jaw] || JAWS.round, ns = NOSES[L.nose] ?? 1;
  const front = [...HEAD_TOP, ...J, ...[J[4], J[3], J[2], J[1], J[0]].map(([x, y]) => [-x, y]), [-11.6, -6.5], [-10.2, -12.6], [-6.4, -16.3]];
  const cy = J[5][1] / 15.8;
  return front.map((p, i) => { let q = PROFILE[i]; if (i === 5) q = [12 + 3.2 * ns, q[1]]; if (i >= 7 && i <= 10) q = [q[0], q[1] * cy]; return [lerp(p[0], q[0], m) * L.headW, lerp(p[1], q[1], m)]; });
}
const HAIRLINES = {
  short: [[-10.9, 2.4], [-10.8, -3.2], [-9.4, -7.6], [-5.6, -9.6], [-1.5, -10.0], [2.2, -9.9], [6.2, -9.3], [9.5, -7.4], [10.8, -3.2], [10.9, 2.4]],
  high: [[-11.2, 0.5], [-10.9, -5], [-8.8, -10.6], [-4.2, -12.6], [0, -13], [4.2, -12.6], [8.8, -10.6], [10.9, -5], [11.2, 0.5]],
  part: [[-10.9, 2.4], [-10.8, -3.4], [-9.8, -7.6], [-7.2, -10.4], [-4.0, -12.4], [-1.2, -11.0], [2.2, -9.7], [5.8, -9.2], [9.4, -7.4], [10.8, -3.2], [10.9, 2.4]],
};
function drawHead(ctx, L, F, skin0) {
  const P = F.E, t = F.t, ta = F.hta, phi = ta * 80 * D2R, m = Math.pow(ta, 1.4), R = 12.4 * L.headW, far = F.far;
  const skin = skin0, skinSh = shadowOf(skin, 0.55);
  const pts = headPts(L, m), head = curve(pts, true, 0.5);
  const cyl = (x0) => { const a = Math.asin(clamp((x0 * L.headW) / R, -1, 1)) + phi; return [R * Math.sin(a), Math.cos(a)]; };
  const X = (x0) => cyl(x0)[0];
  const fy = F.B.nod * 1.6;
  const blink = blinkAt(F, t), hatOn = !!L.hat;
  const hc = L.hairC, bc = L.beardC || hc;
  // ears (behind the head in front view)
  const earL = cyl(-12.1), earR = cyl(12.1);
  const ear = (e, side, front) => {
    const ey = 1.8 - fy * 0.3, rx = 2.5 * (front ? 1 : 0.8 + 0.3 * Math.sin(phi)), ry = 3.9;
    const sh = ellipse(e[0] + (front ? side * 0.5 : 0), ey, rx, ry, side * 0.14);
    paint(ctx, sh, { fill: skin, ink: INK, shade: 0.35, soft: 0 });
    const d = front ? side : 1;
    solid(ctx, ellipse(e[0] + (front ? side * 0.9 : 0.5), ey + 0.2, rx * 0.5, ry * 0.6), skinSh, 0.6);
    ink(ctx, [[e[0] + d * 0.6 + (front ? side * 0.5 : 0), ey - 2.6], [e[0] + d * 1.5 + (front ? side * 0.5 : 0), ey - 0.6], [e[0] + d * 0.9 + (front ? side * 0.5 : 0), ey + 2.2]], 0.5, darken(skin, 0.4), 0.7);
  };
  const nearEarOnTop = ta > 0.22;
  if (!nearEarOnTop) { if (earL[1] > -0.1) ear(earL, -1, true); if (earR[1] > -0.1) ear(earR, 1, true); }
  // head
  paint(ctx, head, { fill: skin, ink: INK * 1.1, shade: 0.42, soft: far ? 0 : 0.6 * SOFTK, rim: LIGHT.rimAmt * 0.55, gloss: L.hair === 'bald' ? 0.35 : 0 });
  ctx.save(); ctx.clip(head.p);
  // warm cheeks + nose
  for (const s of [-1, 1]) { const [x, v] = cyl(s * 6.9); if (v > 0.05) glow(ctx, x, 5.2 + fy, 4.4, '#ff6a5c', (0.14 + 0.3 * P.blush + L.blush) * v, 'source-over'); }
  // eye sockets + bags
  for (const s of [-1, 1]) { const [x, v] = cyl(s * 5.7); if (v > 0.1) { glow(ctx, x, -1 + fy, 5, LIGHT.shadow, 0.12 * v, 'multiply'); if (P.bags > 0) glow(ctx, x, 3.4 + fy, 3.6, '#6a4a6a', 0.22 * P.bags * v, 'multiply'); } }
  // stubble / beard base
  const btop = [[-11.3, 1.2], [-9.4, 5.0], [-6.0, 6.6], [-3.0, 7.4], [0, 7.6], [3.0, 7.4], [6.0, 6.6], [9.4, 5.0], [11.3, 1.2]].map(([x, y]) => [X(x), y + fy]);
  const jaw = pts.slice(4, 15);
  const beardKind = L.beard;
  if (beardKind === 'stubble' || beardKind === 'full') {
    const reg = curve([...btop, ...jaw], true, 0.4);
    // shading fades in from the cheeks to the jaw, so stubble reads as shadow on the skin, not a mask with a hard top edge
    const full = beardKind === 'full', ba = full ? 0.5 : 0.17, bg = ctx.createLinearGradient(0, (full ? 1.5 : 6.5) + fy, 0, (full ? 12.5 : 15.5) + fy);
    bg.addColorStop(0, rgba(bc, 0)); bg.addColorStop(0.55, rgba(bc, ba * 0.5)); bg.addColorStop(1, rgba(bc, ba));
    ctx.save(); ctx.fillStyle = bg; ctx.fill(reg.p); ctx.restore();
    if (beardKind === 'stubble') glow(ctx, X(0), 14.5 + fy * 0.5, 5.5, bc, 0.12, 'source-over');
  }
  // eyes + brows
  const gx = clamp(F.GZ.gx + ta * 0.5, -1, 1), gy = clamp(F.GZ.gy, -1, 1);
  for (const s of [-1, 1]) { const [x, v] = cyl(s * 5.7); if (v > 0.12) drawEye(ctx, L, x, fy, s, v, P, blink, gx, gy, t, far, skin); }
  // nose
  const ns = NOSES[L.nose] ?? 1;
  drawNose(ctx, X(0), 5.0 + fy, phi, ta, skin, ns, far);
  // brim shadow
  if (hatOn) { ctx.save(); const g = ctx.createLinearGradient(0, -11.5, 0, -2); g.addColorStop(0, rgba(core.multiply(skin, LIGHT.shadow), 0.75)); g.addColorStop(1, rgba(skin, 0)); ctx.fillStyle = g; ctx.fillRect(-16, -18, 32, 16); ctx.restore(); }
  ctx.restore();
  // full beard volume
  if (beardKind === 'full') drawBeard(ctx, L, P, btop, jaw, bc, far);
  // mouth
  ctx.save(); ctx.clip(head.p);
  if (beardKind === 'full') { const ly = 12.2 + fy * 0.8; solid(ctx, ellipse(X(0), ly, 2.8, 1.2), mix(skin, '#c97a6a', 0.35), 0.95); }
  drawMouth(ctx, L, P, X, 10.4 + fy * 0.8, t, skin, ta, far, F);
  ctx.restore();
  if (beardKind === 'full' || beardKind === 'mustache' || beardKind === 'goatee' || beardKind === 'merchant') drawMustache(ctx, L, P, X, 10.4 + fy * 0.8, bc, far, beardKind === 'full');
  if (beardKind === 'chin' || beardKind === 'goatee' || beardKind === 'merchant') drawChinBeard(ctx, L, P, X, 10.4 + fy * 0.8, bc, far);
  if (P.sick > 0.2) { ctx.save(); ctx.clip(head.p); glow(ctx, X(0), 9, 12, '#9cc070', 0.22 * P.sick, 'source-over'); ctx.restore(); }
  // tears + sweat
  if (P.tears > 0.02) drawTears(ctx, P, cyl, fy, t, far);
  // hair
  drawHair(ctx, L, F, pts, X, fy, hatOn, far);
  if (nearEarOnTop && earL[1] > 0) ear(earL, -1, false);
  // brows sit on top of the fringe (cartoon convention), under the hat brim
  for (const s of [-1, 1]) drawBrow(ctx, L, P, s, cyl, fy, far);
  if (P.sweat > 0.02) drawSweat(ctx, P, cyl, fy, t, hatOn);
  if (hatOn) drawHat(ctx, L.hat, L.hatColor, { x: X(0) * 0.35, far });
}
function blinkAt(F, t) {
  const A = F.blinks || null; // blinks are stored on the actor (set below)
  let b = 0; const list = F.blinkList || [];
  for (const tb of list) { if (tb > t + 0.3) break; if (t >= tb - 0.02 && t <= tb + 0.2) b = Math.max(b, core.bump(t, tb, tb + 0.17, 0.065)); }
  return b;
}
function drawEye(ctx, L, ex, ey, s, cw, P, blink, gx, gy, t, far, skin) {
  const w = 3.3 * L.eyeS * Math.max(0.3, cw), h = 3.55 * L.eyeS;
  const lid = clamp(P.lid * (1 - blink), 0, 1.6), low = clamp(P.low, 0, 1);
  const ix = ex - s * w, ox = ex + s * w, iy = ey + 0.35, oy = ey - 0.15 + P.tilt * 0.95;
  const lw = iw(ctx, 2.5);
  const lidLine = (pts, k = 1) => { const sh = ribbon(pts, (u) => lw * k * (0.35 + 0.95 * Math.sin(Math.min(1, u * 1.08) * Math.PI * 0.88))); solid(ctx, sh, LIGHT.ink); };
  if (P.happy > 0.5) { // laughing: upward arcs
    lidLine(thru([ix, iy + 0.4], [ex, ey - h * 0.55], [ox, oy + 0.4], 12), 1.05); return;
  }
  let topY = lerp(ey + h * 0.48, ey - h, Math.min(1, lid)); if (lid > 1) topY = ey - h - (lid - 1) * h * 0.9;
  const botY = ey + h * 0.86 * (1 - 0.48 * low) + (lid > 1 ? (lid - 1) * h * 0.3 : 0);
  const angry = clamp(-P.bIn, 0, 1) * P.bSq;
  if (topY > botY - h * 0.22) { // closed lid
    lidLine(thru([ix, iy], [ex, botY - h * 0.05], [ox, oy], 12), 0.9);
    ink(ctx, [[ox, oy], [ox + s * 0.9, oy - 0.6]], 0.9);
    return;
  }
  const u1 = [ix + s * w * 0.16, topY + (iy - topY) * 0.12 + angry * h * 0.55], u2 = [ox - s * w * 0.42, topY + 0.05], l1 = [ox - s * w * 0.22, botY + 0.05], l2 = [ix + s * w * 0.32, botY + 0.1];
  const sc = new Path2D(); sc.moveTo(ix, iy); sc.bezierCurveTo(u1[0], u1[1], u2[0], u2[1], ox, oy); sc.bezierCurveTo(l1[0], l1[1], l2[0], l2[1], ix, iy); sc.closePath();
  ctx.save(); ctx.clip(sc);
  // sclera with lid shadow
  ctx.fillStyle = mix('#fbf7f1', LIGHT.key, 0.12); ctx.fillRect(ex - 6, ey - 8, 12, 16);
  const g = ctx.createLinearGradient(0, topY, 0, topY + h * 1.1); g.addColorStop(0, rgba(core.multiply('#f4eee8', LIGHT.shadow), 0.75)); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(ex - 6, ey - 8, 12, 16);
  // iris
  const ir = h * 0.72, irx = ir * Math.max(0.45, cw), cx = ex + gx * w * 0.42, cy = ey + 0.15 * h + gy * h * 0.3;
  const ic = L.iris;
  const ig = ctx.createRadialGradient(cx, cy + ir * 0.35, ir * 0.1, cx, cy, ir * 1.02); ig.addColorStop(0, lighten(ic, 0.45)); ig.addColorStop(0.45, lighten(ic, 0.12)); ig.addColorStop(0.82, ic); ig.addColorStop(1, darken(ic, 0.55));
  ctx.fillStyle = ig; ctx.beginPath(); ctx.ellipse(cx, cy, irx, ir, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = ir * 0.13; ctx.strokeStyle = darken(ic, 0.6); ctx.stroke();
  // pupil
  const pr = ir * 0.47 * P.pupil;
  ctx.fillStyle = '#120a08'; ctx.beginPath(); ctx.ellipse(cx, cy, pr * Math.max(0.5, cw), pr, 0, 0, Math.PI * 2); ctx.fill();
  // lid shadow over the iris
  const g2 = ctx.createLinearGradient(0, topY, 0, topY + h * 0.9); g2.addColorStop(0, 'rgba(15,8,12,0.55)'); g2.addColorStop(1, 'rgba(15,8,12,0)'); ctx.fillStyle = g2; ctx.fillRect(ex - 6, topY - 1, 12, h * 1.2);
  if (!far) {
    // highlights toward the key light
    const hx = cx + (LIGHT.dx > 0 ? 1 : -1) * ir * 0.34 * Math.max(0.6, cw), hy = cy - ir * 0.4;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(hx, hy, ir * 0.3, ir * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.ellipse(cx - (LIGHT.dx > 0 ? 1 : -1) * ir * 0.32, cy + ir * 0.4, ir * 0.13, ir * 0.13, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    if (P.sparkle > 0.02) star(ctx, cx - (LIGHT.dx > 0 ? 1 : -1) * ir * 0.15, cy + ir * 0.05, ir * 0.55 * P.sparkle * (0.8 + 0.2 * Math.sin(t * 7)), 0.9 * P.sparkle);
    if (P.wet > 0.02) { // watery lower lid
      ctx.globalAlpha = 0.75 * P.wet; ctx.fillStyle = '#bfe4ff'; ctx.beginPath(); ctx.ellipse(ex, botY - 0.1, w * 0.85, h * 0.28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.9 * P.wet; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ex - s * w * 0.3, botY - h * 0.12, w * 0.3, h * 0.07, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  // upper lid line (thick, with a flick) + lower lid + crease
  lidLine(bez([ix, iy], u1, u2, [ox, oy], 14));
  ink(ctx, [[ox - s * 0.3, oy + 0.1], [ox + s * 0.8, oy - 0.5], [ox + s * 1.35, oy - 0.7]], 1.5);
  if (L.fem && !far) for (const k of [0.62, 0.8]) { const p = bez([ix, iy], u1, u2, [ox, oy], 10)[Math.round(k * 10)]; ink(ctx, [p, [p[0] + s * 0.5, p[1] - 0.9]], 0.6); }
  ink(ctx, bez([ox, oy], l1, l2, [ix, iy], 10).slice(1, 7), 0.55, darken(skin, 0.5), 0.75);
  if (!far && lid < 1.15) ink(ctx, bez([ix + s * 0.3, iy - 0.4], [u1[0], u1[1] - 1.25], [u2[0], u2[1] - 1.1], [ox - s * 0.2, oy - 0.9], 10).slice(3, 9), 0.4, darken(skin, 0.35), 0.3);
  if (P.bags > 0.05 && !far) ink(ctx, thru([ix + s * 0.6, botY + 0.9], [ex, botY + 1.6], [ox - s * 0.8, botY + 0.8], 8), 0.45, darken(skin, 0.45), 0.6 * P.bags);
}
function star(ctx, x, y, r, a) { ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = '#ffffff'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const ang = (i * Math.PI) / 4, rr = i % 2 ? r * 0.28 : r; ctx.lineTo(x + Math.sin(ang) * rr, y - Math.cos(ang) * rr); } ctx.closePath(); ctx.fill(); ctx.restore(); }
function drawBrow(ctx, L, P, s, cyl, fy, far) {
  const asym = s * P.bAsym, up = Math.max(0, asym), dnA = Math.max(0, -asym);
  const inn = [s * (2.4 - 0.75 * P.bSq), -5.3 - 1.9 * P.bIn + 0.6 * P.bSq - 1.4 * up + 0.4 * dnA];
  const mid = [s * 5.8, -6.7 - 0.9 * P.bIn - 0.9 * P.bOut + 0.3 * P.bSq - 1.5 * up + 0.3 * dnA];
  const out = [s * 9.3, -5.4 - 1.7 * P.bOut + 0.35 * P.bIn - 1.2 * up + 0.2 * dnA];
  const map = (p) => { const [x, v] = cyl(p[0]); return [[x, p[1] + fy * 0.9], v]; };
  const [a, va] = map(inn), [b] = map(mid), [c, vc] = map(out);
  if (Math.max(va, vc) < 0.1) return;
  const k = L.brows, th0 = 1.55 * k, th1 = 1.9 * k, th2 = 0.25 * k;
  const sh = ribbon(thru(a, b, c, 14), (u) => (u < 0.3 ? lerp(th0, th1, smooth(u / 0.3)) : lerp(th1, th2, Math.pow((u - 0.3) / 0.7, 1.4))));
  const col = mix(darken(L.hairC, 0.55), '#1a110c', 0.35);
  solid(ctx, sh, col);
  if (!far) { ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = iw(ctx, 0.25); ctx.strokeStyle = darken(col, 0.3); ctx.stroke(sh.p); ctx.restore(); }
}
function drawNose(ctx, x, y, phi, ta, skin, ns, far) {
  const sn = Math.sin(phi), r = 2.05 * ns, tip = x + sn * 1.6 * ns, sd = LIGHT.dx > 0 ? -1 : 1; // sd = shadow side
  // cast shadow beside and under the nose
  glow(ctx, tip + sd * 0.8 * r, y + 0.95 * r, 1.6 * r, core.multiply(skin, LIGHT.shadow), 0.22, 'source-over');
  if (ta < 0.82) {
    const bulb = ellipse(tip, y + 0.25, r * 0.86 * (1 - 0.12 * sn), r * 0.74);
    paint(ctx, bulb, { fill: mix(skin, '#e98a74', 0.06), ink: 0, shade: 0.22, soft: 0.6 * SOFTK, rim: 0, key: LIGHT.keyAmt * 0.6 });
    const kl = 1 + 0.15 * sn, kr = 1 - 0.75 * sn, dk = darken(skin, 0.5);
    // underside of the tip + the wing on the shadow side
    ink(ctx, [[tip - 0.95 * r * kl, y + 0.62 * r], [tip - 0.45 * r * kl, y + 1.02 * r], [tip + 0.45 * r * kr, y + 1.02 * r], [tip + 0.95 * r * kr, y + 0.62 * r]], 0.7, dk, 0.85);
    const wk = sd < 0 ? kl : kr; if (wk > 0.4) ink(ctx, [[tip + sd * 0.95 * r * wk, y - 0.25 * r], [tip + sd * 1.3 * r * wk, y + 0.35 * r], [tip + sd * 1.0 * r * wk, y + 0.85 * r]], 0.65, dk, 0.75);
    if (ta > 0.12) ink(ctx, [[x + 0.6 + sn * 0.6, y - 2.6], [tip + r * 0.95 * (0.4 + sn), y - 0.9], [tip + r * 0.9 * kr, y + 0.4]], 0.5, darken(skin, 0.4), 0.45 * Math.min(1, ta * 3));
    for (const s of [-1, 1]) { const k = s < 0 ? kl : kr; if (k > 0.35) solid(ctx, ellipse(tip + s * 0.4 * r * k, y + 0.88 * r, 0.24 * r * k, 0.13 * r, s * 0.35), darken(skin, 0.6), 0.55); }
    if (!far) solid(ctx, ellipse(tip - sd * 0.32 * r, y - 0.3 * r, 0.26 * r, 0.17 * r), '#ffffff', 0.32);
  } else {
    ink(ctx, [[tip + 0.6, y + 1.6], [tip - 0.6, y + 1.9], [tip - 1.2, y + 1.2]], 0.7, darken(skin, 0.55), 0.9);
  }
}
function drawMouth(ctx, L, P, X, my, t, skin, ta, far, F) {
  const talk = F.talkAmt || 0;
  const open = clamp(P.open + talk, 0, 1.2), oh = P.oh * Math.min(1, open * 1.6), sm = P.smile, sk = P.smirk;
  const mw = 3.7 * P.mW * L.mouthS * (1 - 0.42 * oh);
  const wob = (u) => (P.wobble ? Math.sin(u * 9 + t * 7.5) * 0.22 * P.wobble * Math.sin(u * Math.PI) : 0);
  const cyL = my - sm * 1.35 + sk * 0.25, cyR = my - sm * 1.35 - sk * 1.35;
  const map = (pts) => pts.map(([x, y], i) => [X(x), y + wob(i / Math.max(1, pts.length - 1))]);
  const lipC = L.lips;
  if (open < 0.06) {
    const pts = map(thru([-mw, cyL], [0, my + sm * 0.75 - Math.abs(sk) * 0.2], [mw, cyR], 12));
    if (lipC) { const lo = map(thru([-mw * 0.85, cyL + 0.2], [0, my + 2.0 + sm * 0.5], [mw * 0.85, cyR + 0.2], 10)); solid(ctx, poly([...pts, ...lo.reverse()]), lipC, 0.85); const upL = map([[-mw, cyL], [-mw * 0.45, my - 1.1], [0, my - 0.75], [mw * 0.45, my - 1.1], [mw, cyR]]); solid(ctx, curve([...upL, ...[...pts].reverse()], true, 0.4), darken(lipC, 0.08), 0.85); }
    ink(ctx, pts, 0.95, darken(skin, 0.7));
    if (sm > 0.3) for (const [c, s] of [[[-mw, cyL], -1], [[mw, cyR], 1]]) ink(ctx, [[X(c[0]) - s * 0.15, c[1] - 0.55], [X(c[0]) + s * 0.4, c[1] + 0.15]], 0.6, darken(skin, 0.6), 0.8);
    if (!lipC) ink(ctx, map(thru([-mw * 0.4, my + 1.8 + sm * 0.35], [0, my + 2.15 + sm * 0.35], [mw * 0.4, my + 1.8 + sm * 0.35], 6)), 0.45, darken(skin, 0.35), 0.4);
  } else {
    const topMid = my - 0.3 - oh * open * 1.6 - (sm < 0 ? -sm * open * 1.6 : 0) + (sm > 0 ? sm * 0.25 : 0);
    const botMid = my + open * (4.4 + 1.2 * Math.max(0, sm)) - (sm < 0 ? -sm * open * 1.0 : 0);
    const top = map(thru([-mw, cyL], [0, topMid], [mw, cyR], 12)), bot = map(thru([mw, cyR], [0, botMid], [-mw, cyL], 12));
    const mouth = poly([...top, ...bot], true);
    if (lipC) { const lo = map(thru([mw * 0.9, cyR + 0.3], [0, botMid + 1.8], [-mw * 0.9, cyL + 0.3], 10)); solid(ctx, poly([...bot, ...lo.reverse()]), lipC, 0.85); }
    solid(ctx, mouth, '#3a1313');
    ctx.save(); ctx.clip(mouth.p);
    solid(ctx, ellipse(X(0), botMid - 0.6, mw * 0.62, 1.7), '#c4515a');
    if (P.teeth > 0.02) { const tb = top.map(([x, y]) => [x, y + 1.35 * P.teeth]); solid(ctx, poly([...top.map(([x, y]) => [x, y - 1]), ...tb.reverse()]), '#fbf8f0'); ink(ctx, top.map(([x, y]) => [x, y + 1.35 * P.teeth]), 0.3, '#c9bfb4', 0.8); }
    if (P.lteeth > 0.02) { const bb = bot.map(([x, y]) => [x, y - 1.0 * P.lteeth]); solid(ctx, poly([...bot.map(([x, y]) => [x, y + 1]), ...bb.reverse()]), '#f1ece2'); }
    ctx.restore();
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineWidth = iw(ctx, 0.95); ctx.strokeStyle = darken(skin, 0.72); ctx.stroke(mouth.p); ctx.restore();
    if (!lipC) ink(ctx, map(thru([-mw * 0.45, botMid + 1.4], [0, botMid + 1.75], [mw * 0.45, botMid + 1.4], 6)), 0.45, darken(skin, 0.35), 0.45);
  }
  if (P.cheek > 0.05 && !far) for (const s of [-1, 1]) { const c = s < 0 ? cyL : cyR; ink(ctx, map(thru([s * 3.3, 6.7], [s * (mw + 1.7), c - 0.6 - sm * 0.3], [s * (mw + 1.2), c + 1.3], 8)), 0.5, darken(skin, 0.38), 0.45 * P.cheek); }
}
function drawBeard(ctx, L, P, btop, jaw, bc, far) {
  const RR = RNG('beard', bc);
  const pushed = jaw.map(([x, y], i) => { const dx = x, dy = y - 2, d = Math.hypot(dx, dy) || 1, chin = Math.exp(-((x / 6) ** 2)); const v = 1.1 + 2.6 * chin + RR.r(-0.4, 0.4); return [x + (dx / d) * v, y + (dy / d) * v]; });
  const sh = curve([...btop, ...pushed], true, 0.45);
  paint(ctx, sh, { fill: bc, ink: INK * 0.7, shade: 0.35, soft: 0, rim: LIGHT.rimAmt * 0.7 });
  if (!far) { ctx.save(); ctx.clip(sh.p); for (let i = 0; i < 46; i++) { const x = RR.r(-12, 12), y = RR.r(3, 19), l = RR.r(0.9, 1.8); ink(ctx, [[x, y], [x + RR.r(-0.4, 0.4), y + l]], 0.32, i % 3 ? darken(bc, 0.35) : lighten(bc, 0.25), 0.7); } ctx.restore(); }
}
function drawMustache(ctx, L, P, X, my, bc, far, full) {
  const mw = 3.7 * P.mW * L.mouthS, cyL = my - P.smile * 1.1, cyR = my - P.smile * 1.1 - P.smirk * 1.1;
  const pts = [[0, my - 3.0], [2.6, my - 3.2], [mw + 0.8, cyR - 1.0], [mw + 2.2, cyR + 1.4], [mw + 0.6, cyR + 0.3], [2.4, my - 0.5], [0, my - 0.9], [-2.4, my - 0.5], [-mw - 0.6, cyL + 0.3], [-mw - 2.2, cyL + 1.4], [-mw - 0.8, cyL - 1.0], [-2.6, my - 3.2]].map(([x, y]) => [X(x), y]);
  const sh = curve(pts, true, 0.45);
  paint(ctx, sh, { fill: full ? darken(bc, 0.1) : bc, ink: INK * 0.75, shade: 0.3, soft: 0 });
  if (!far) for (let i = -3; i <= 3; i++) if (i) ink(ctx, [[X(i * 1.1), my - 2.6], [X(i * 1.4), my - 1.2]], 0.3, darken(bc, 0.35), 0.6);
}
// a chin beard that grows from under the lower lip and follows the chin: soft top edge, ink only along the outside
function drawChinBeard(ctx, L, P, X, my, bc, far) {
  const lo = [[4.2, my + 3.4], [4.6, my + 5.6], [3.1, my + 7.4], [0, my + 7.9], [-3.1, my + 7.4], [-4.6, my + 5.6], [-4.2, my + 3.4]].map(([x, y]) => [X(x), y]);
  const top = [[-2.6, my + 2.5], [0, my + 2.9], [2.6, my + 2.5]].map(([x, y]) => [X(x), y]);
  const sh = curve([...lo, ...top], true, 0.5);
  paint(ctx, sh, { fill: bc, ink: 0, shade: 0.32, soft: 0 });
  ink(ctx, lo, 0.75);
  if (!far) for (let i = -2; i <= 2; i++) ink(ctx, [[X(i * 1.15), my + 4.2], [X(i * 0.95), my + 7.2]], 0.3, darken(bc, 0.35), 0.6);
}
function drawTears(ctx, P, cyl, fy, t, far) {
  for (const s of [-1, 1]) {
    const [x, v] = cyl(s * 5.7); if (v < 0.2) continue;
    const pts = [[x + s * 0.9, fy + 3.2], [x + s * 1.5, fy + 7.5], [x + s * 1.2, fy + 12.5]];
    const sh = ribbon(thru(pts[0], pts[1], pts[2], 10), (u) => 1.15 * (1 - 0.35 * u));
    solid(ctx, sh, '#a9dcff', 0.55 * P.tears); ink(ctx, thru([pts[0][0] - s * 0.2, pts[0][1] + 0.5], [pts[1][0] - s * 0.25, pts[1][1]], [pts[2][0] - s * 0.2, pts[2][1] - 0.5], 8), 0.35, '#ffffff', 0.7 * P.tears);
    const k = ((t * 0.55 + (s > 0 ? 0.5 : 0)) % 1), dy = k * 7;
    if (!far) drop(ctx, x + s * 1.3, fy + 12.5 + dy, 0.75, P.tears * (1 - k));
  }
}
function drop(ctx, x, y, r, a = 1) {
  if (a <= 0.01) return;
  const p = new Path2D(); p.moveTo(x, y - r * 2.1); p.bezierCurveTo(x + r * 0.35, y - r * 1.2, x + r, y - r * 0.6, x + r, y); p.arc(x, y, r, 0, Math.PI, false); p.bezierCurveTo(x - r, y - r * 0.6, x - r * 0.35, y - r * 1.2, x, y - r * 2.1); p.closePath();
  const sh = new core.Shape(p, x - r, y - r * 2.1, x + r, y + r);
  paint(ctx, sh, { fill: '#c4e9ff', ink: INK * 0.7, shade: 0.2, soft: 0, alpha: a, rim: 0 });
  solid(ctx, ellipse(x - r * 0.35, y - r * 0.15, r * 0.28, r * 0.42), '#ffffff', 0.9 * a);
}
function drawSweat(ctx, P, cyl, fy, t, hatOn) {
  const spots = hatOn ? [[8.6, -7.6, 0], [-8.4, -7.2, 0.45], [10.2, -1.5, 0.7]] : [[8.3, -8.6, 0], [-7.8, -10.2, 0.37], [10.6, -2.5, 0.7]];
  for (const [x0, y0, p] of spots) { const [x, v] = cyl(x0); if (v < 0.3) continue; const k = (t * 0.32 + p) % 1; drop(ctx, x, y0 + fy + 1 + k * 5.5, 0.85, P.sweat * Math.min(1, (1 - k) * 2.5) * Math.min(1, (v - 0.3) * 4)); }
  if (P.sweat > 0.5 && !hatOn) for (const [x0, y0] of [[-3, -12.5], [4.2, -13]]) { const [x, v] = cyl(x0); if (v > 0.3) ink(ctx, [[x, y0 + fy], [cyl(x0 + 1.6)[0], y0 + fy - 0.4]], 0.55, '#ffffff', 0.55 * P.sweat); }
}
// ---------- hair ----------
function capShape(pts, X, fy, vol, hl) {
  const idx = [13, 14, 15, 16, 17, 0, 1, 2, 3, 4];
  const outer = idx.map((i) => { const [x, y] = pts[i], dx = x, dy = y + 1, d = Math.hypot(dx, dy) || 1, v = vol * (y < 0 ? 1 : 0.35); return [x + (dx / d) * v, y + (dy / d) * v]; });
  const inner = hl.map(([x, y]) => [X(x), y + fy * 0.6]).reverse();
  return { outer, inner, shape: curve([...outer, ...inner], true, 0.5) };
}
function drawHair(ctx, L, F, pts, X, fy, hatOn, far) {
  const st = L.hair, hc = L.hairC;
  if (st === 'bald' || st === 'none') return;
  ctx.save();
  if (hatOn) { const p = new Path2D(); p.rect(-40, -11.2, 80, 60); ctx.clip(p); }
  const RR = RNG('hair', st, hc);
  const strokeStrands = (clipSh, n, len, col) => { if (far) return; ctx.save(); ctx.clip(clipSh.p); for (let i = 0; i < n; i++) { const x = RR.r(-12, 12), y = RR.r(-17, -6); ink(ctx, [[x, y], [x + RR.r(1, 2.6), y + RR.r(-0.4, 1.4) + len * 0.2], [x + RR.r(1.5, 3.8), y + len]], 0.32, col, 0.6); } ctx.restore(); };
  // a lock of hair: a tapered curved strand from root to a pointed tip
  const lock = (root, mid, tip, w, col, hiA = 0.55) => {
    // S-curved strand: bends one way near the root and back near the tip; widest a quarter of the way down
    const dx0 = tip[0] - root[0], dy0 = tip[1] - root[1], L0 = Math.hypot(dx0, dy0) || 1, px = -dy0 / L0, py = dx0 / L0;
    const bendK = ((mid[0] - (root[0] + tip[0]) / 2) * px + (mid[1] - (root[1] + tip[1]) / 2) * py) * 1.5;
    const lp = bez(root, [root[0] + dx0 * 0.33 + px * bendK, root[1] + dy0 * 0.33 + py * bendK], [root[0] + dx0 * 0.7 - px * bendK * 0.45, root[1] + dy0 * 0.7 - py * bendK * 0.45], tip, 14), n = lp.length, A = [], Bq = [];
    for (let i = 0; i < n; i++) { const a = lp[Math.max(0, i - 1)], b = lp[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; const u = i / (n - 1), h = (w * (u < 0.25 ? lerp(0.7, 1, u / 0.25) : Math.pow(1 - (u - 0.25) / 0.75, 0.95)) + 0.05) / 2; A.push([lp[i][0] - dy * h, lp[i][1] + dx * h]); Bq.push([lp[i][0] + dy * h, lp[i][1] - dx * h]); }
    const sh = curve([...A, ...[...Bq].reverse()], true, 0.35);
    paint(ctx, sh, { fill: col, ink: 0, shade: 0.22, soft: 0, rim: LIGHT.rimAmt * 0.6 });
    ink(ctx, [...A.slice(2), ...[...Bq].reverse().slice(0, n - 2)], 0.6); // outline the sides + tip, leave the root open so locks melt into the hair mass
    if (!far && hiA > 0) ink(ctx, lp.slice(2, 7).map(([x, y]) => [x - 0.2, y - 0.1]), 0.26, lighten(col, 0.42), hiA);
  };
  if (st === 'curly' || st === 'messy' || st === 'short') {
    const curly = st === 'curly', messy = st === 'messy';
    const cap = capShape(pts, X, fy, curly ? 1.9 : messy ? 1.3 : 1.1, HAIRLINES.short);
    const dk = darken(hc, 0.14);
    // volume locks sticking out of the outer edge (drawn behind the cap)
    if (curly || messy) {
      const n = curly ? 13 : 7;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, f = u * (cap.outer.length - 1), j = Math.min(cap.outer.length - 2, Math.floor(f)), p = lerp2(cap.outer[j], cap.outer[j + 1], f - j);
        if (hatOn && p[1] < -12.5) continue;
        if (messy && p[1] < -13.5) continue; // messy: tufts on the sides only, no horns on top
        const d = Math.hypot(p[0], p[1] + 2) || 1, nx = p[0] / d, ny = (p[1] + 2) / d, len = (curly ? 4.4 : 2.2) * RR.r(0.8, 1.25), side = curly ? RR.sign() : (p[0] > 0 ? 1 : -1), bend = (curly ? 1.9 : 0.8) * side, swp = curly ? 1.2 : 2.6;
        const root = [p[0] - nx * 2.6, p[1] - ny * 2.6], tip = [p[0] + nx * len - ny * side * swp, p[1] + ny * len + nx * side * swp];
        const mid = [(root[0] + tip[0]) / 2 - ny * bend, (root[1] + tip[1]) / 2 + nx * bend];
        if (curly) { const sc = circle(p[0] + nx * 0.6, p[1] + ny * 0.6, 3.3 * RR.r(0.85, 1.15)); paint(ctx, sc, { fill: i % 2 ? dk : darken(hc, 0.06), ink: INK * 0.6, shade: 0.3, soft: 0, rim: LIGHT.rimAmt * 0.8 }); if (!far) ink(ctx, thru([p[0] - 1.6, p[1] + 0.4], [p[0], p[1] - 1.4], [p[0] + 1.4, p[1] + 0.2], 6), 0.3, lighten(hc, 0.3), 0.6); }
        else lock(root, mid, tip, 4.0 * RR.r(0.85, 1.15), i % 2 ? dk : darken(hc, 0.06), 0.4);
      }
    }
    paint(ctx, cap.shape, { fill: hc, ink: 0, shade: 0.28, soft: 0, rim: LIGHT.rimAmt });
    ink(ctx, cap.outer, 0.85);
    if (curly && !far) { ctx.save(); ctx.clip(cap.shape.p); for (let i = 0; i < 16; i++) { const x = RR.r(-11, 11), y = RR.r(-17, -9); ink(ctx, thru([x, y], [x + 1.2, y - 1.1], [x + 2.0, y + 0.4], 6), 0.32, i % 2 ? darken(hc, 0.4) : lighten(hc, 0.3), 0.7); } ctx.restore(); }
    if (!curly && !messy && !far) strokeStrands(cap.shape, 8, 3, darken(hc, 0.35));
    // fringe + temple locks
    const FR = messy ? [[-10.6, -7.4, -0.9, 7.2, 3.0, -1], [10.6, -7.4, 0.9, 7.2, 3.0, 1], [-9.2, -10.4, 0.4, 6.0, 3.0, -1], [-6.6, -12.0, 2.0, 6.6, 3.2, 1], [-3.6, -12.6, 2.6, 6.9, 3.3, -1], [-0.6, -12.8, 3.0, 7.0, 3.3, 1], [2.6, -12.6, 3.2, 6.4, 3.2, -1], [5.4, -12.0, 3.0, 5.9, 3.1, 1], [8.0, -10.8, 2.2, 5.6, 3.0, 1], [-1.8, -13.2, -1.6, 5.2, 2.8, -1]]
      : curly ? [[-10.8, -7.0, -1.0, 7.6, 4.0, -1], [10.8, -7.0, 1.0, 7.6, 4.0, 1], [-8.6, -10.6, -1.2, 4.6, 4.6, -1], [-4.6, -12.3, -0.4, 4.9, 5.0, 1], [-0.4, -12.7, 0.6, 5.1, 5.2, -1], [3.8, -12.3, 1.2, 4.7, 5.0, 1], [7.8, -10.7, 1.6, 4.3, 4.6, 1]]
      : [[-8.6, -10.4, -0.6, 2.4, 3.1, -1], [-5.0, -11.4, -0.2, 2.6, 3.3, 1], [-1.4, -11.8, 0.4, 2.7, 3.3, -1], [2.2, -11.7, 0.6, 2.6, 3.3, 1], [5.8, -11.2, 0.8, 2.4, 3.1, 1], [8.8, -9.8, 0.8, 2.2, 2.9, 1]];
    FR.forEach(([rx, ry, dx, dy, w, b], i) => {
      const [x0, v0] = cyl2(X, rx), [x1] = cyl2(X, rx + dx); if (v0 < 0.08) return;
      const root = [x0, ry + fy * 0.6], tip = [x1, ry + dy + fy * 0.6], mid = [(root[0] + tip[0]) / 2 + b * (curly ? 1.5 : 0.9), (root[1] + tip[1]) / 2 - (curly ? 0.6 : 0.2)];
      lock(root, mid, tip, w, i % 2 ? lighten(hc, 0.07) : hc, curly ? 0.45 : 0.6);
      if (curly && !far) ink(ctx, thru(tip, [tip[0] - b * 1.0, tip[1] - 0.9], [tip[0] - b * 0.4, tip[1] - 1.9], 6), 0.35, darken(hc, 0.35), 0.8);
    });
  } else if (st === 'sidepart') {
    const cap = capShape(pts, X, fy, 1.6, HAIRLINES.part);
    paint(ctx, cap.shape, { fill: hc, ink: INK * 0.9, shade: 0.35, soft: far ? 0 : 0.4 * SOFTK, rim: LIGHT.rimAmt, gloss: 0.4 });
    if (!far) {
      ctx.save(); ctx.clip(cap.shape.p);
      for (let i = 0; i < 9; i++) { const x0 = -4 + i * 1.7; ink(ctx, thru([X(-4.2 + i * 0.25), -16.5 + i * 0.3], [X(x0 + 1.5), -13.2 + i * 0.25], [X(x0 + 4), -9.4 + i * 0.12], 8), 0.3, darken(hc, 0.4), 0.7); }
      ink(ctx, thru([X(-2), -14.5], [X(3), -13.2], [X(8.5), -9.8], 8), 0.9, lighten(hc, 0.45), 0.55);
      ctx.restore();
      ink(ctx, [[X(-4.0), -12.4 + fy * 0.6], [X(-3.6), -15], [X(-3.0), -17.2]], 0.45, darken(hc, 0.5), 0.8);
    }
  } else if (st === 'buzz') {
    const cap = capShape(pts, X, fy, 0.3, HAIRLINES.short);
    solid(ctx, cap.shape, hc, 0.55); if (!far) strokeStrands(cap.shape, 0, 0, hc);
  } else if (st === 'long' || st === 'bun') {
    const cap = capShape(pts, X, fy, st === 'bun' ? 0.8 : 1.6, st === 'bun' ? HAIRLINES.high : HAIRLINES.part);
    paint(ctx, cap.shape, { fill: hc, ink: INK * 0.9, shade: 0.35, soft: far ? 0 : 0.4 * SOFTK, rim: LIGHT.rimAmt, gloss: 0.3 });
    strokeStrands(cap.shape, 12, 5, darken(hc, 0.35));
    if (st === 'long') for (const s of [-1, 1]) { const x = X(s * 11.2); const strand = curve([[x - s * 0.5, -6], [x + s * 1.6, 2], [x + s * 1.8, 11], [x + s * 0.4, 18.5], [x - s * 1.6, 14], [x - s * 0.9, 4]], true, 0.5); paint(ctx, strand, { fill: hc, ink: INK * 0.8, shade: 0.35, soft: 0, rim: LIGHT.rimAmt }); }
    if (st === 'bun' && !hatOn) { const b = blob(X(0) * 0.6, -19.5, 5.2, 4.6, 7, 9, 0.1); paint(ctx, b, { fill: hc, ink: INK * 0.9, shade: 0.35, soft: 0, rim: LIGHT.rimAmt }); }
  }
  ctx.restore();
}
// map a front-view x to the turned view and also return a visibility (X only gives x)
const cyl2 = (X, x0) => { const x = X(x0), x2 = X(x0 + 0.3); return [x, clamp((x2 - x) / 0.3 * 1.2, 0, 1)]; };
function drawHairBack(ctx, L, F) {
  const hc = L.hairC, sh = curve([[-13, -8], [-15.8, 6], [-16.6, 22], [-13, 33], [0, 35.5], [13, 33], [16.6, 22], [15.8, 6], [13, -8], [8, -17], [0, -18.6], [-8, -17]], true, 0.5);
  paint(ctx, sh, { fill: darken(hc, 0.12), ink: INK * 0.9, shade: 0.4, soft: 0, rim: LIGHT.rimAmt });
}
// hats in head units (also usable as a prop in a hand: drawHat(ctx, 'brim', '#6b5035'))
export function drawHat(ctx, kind, color = '#6b5035', o = {}) {
  const x = o.x || 0, far = o.far;
  ctx.save(); ctx.translate(x, 0); if (o.tilt) ctx.rotate(o.tilt * D2R);
  if (kind === 'top') {
    const brim = ellipse(0, -11, 14.5, 2.6);
    paint(ctx, brim, { fill: darken(color, 0.1), ink: INK, shade: 0.3, soft: 0 });
    const crown = curve([[-9.6, -11], [-10, -22], [-10.2, -33], [0, -33.6], [10.2, -33], [10, -22], [9.6, -11], [0, -10.2]], true, 0.3);
    paint(ctx, crown, { fill: color, ink: INK, shade: 0.4, soft: 0, rim: LIGHT.rimAmt, gloss: 0.35 });
    solid(ctx, rrect(-9.8, -15.2, 19.6, 3.6, 0.5), darken(color, 0.35));
    if (!far) solid(ctx, ellipse(0, -33.1, 9.6, 1.2), lighten(color, 0.15), 0.8);
  } else if (kind === 'cap') {
    const crown = curve([[-11.8, -9.5], [-10.5, -17], [0, -19.8], [10.5, -17], [11.8, -9.5]], true, 0.4);
    paint(ctx, crown, { fill: color, ink: INK, shade: 0.35, soft: 0, rim: LIGHT.rimAmt });
    const peak = curve([[-9, -10], [9, -10], [12, -7.2], [0, -6.4], [-12, -7.2]], true, 0.4); paint(ctx, peak, { fill: darken(color, 0.12), ink: INK, shade: 0.3, soft: 0 });
  } else { // 'brim': wide-brim felt hat
    const back = new Path2D(); back.ellipse(0, -10.8, 19.5, 3.4, 0, Math.PI, Math.PI * 2);
    const crown = curve([[-11.6, -10.8], [-10.8, -19], [-9.8, -24.6], [-3, -25.2], [0, -23.6], [3, -25.2], [9.8, -24.6], [10.8, -19], [11.6, -10.8], [0, -10.2]], true, 0.4);
    const brim = ellipse(0, -10.8, 19.5, 3.4);
    paint(ctx, brim, { fill: darken(color, 0.08), ink: INK, shade: 0.3, soft: 0, rim: LIGHT.rimAmt });
    paint(ctx, crown, { fill: color, ink: INK, shade: 0.4, soft: far ? 0 : 0.3 * SOFTK, rim: LIGHT.rimAmt });
    ctx.save(); ctx.clip(crown.p); solid(ctx, rrect(-13, -14.8, 26, 3.6, 0), darken(color, 0.45)); ctx.restore();
    // front half of the brim over the crown base
    const front = new Path2D(); front.ellipse(0, -10.8, 19.5, 3.4, 0, 0, Math.PI); front.lineTo(-19.5, -10.8 + 0.01); front.closePath();
    const fs = new core.Shape(front, -19.5, -10.8, 19.5, -7.4);
    paint(ctx, fs, { fill: color, ink: INK, shade: 0.25, soft: 0, rim: LIGHT.rimAmt });
    if (!far) ink(ctx, [[-17.5, -9.8], [0, -8.0], [17.5, -9.8]], 0.3, lighten(color, 0.25), 0.6);
  }
  ctx.restore();
}

// ---------- POV hands: big forearms + hands entering from the bottom of the frame ----------
// S.char({ kind: 'hands', pose: 'hold' | 'reach' | 'write' | 'one' | 'rest', size: 0.22, skin, outfit/sleeve, poseOpts })
// Positions are fractions of the frame (x 0..1 left to right, y 0..1 top to bottom), so the hands stay put while the camera moves.
export const POV_POSES = {
  hold: (op = {}) => ({ L: { x: 0.5 - (op.w ?? 0.21), y: op.y ?? 0.68, ha: op.ha ?? 188, hand: op.hand || 'grip', bx: 0.04 }, R: { x: 0.5 + (op.w ?? 0.21), y: op.y ?? 0.68, ha: op.ha ?? 188, hand: op.hand || 'grip', bx: 0.96 } }),
  reach: (op = {}) => ({ L: { x: 0.12, y: 1.25, ha: 180, hand: 'relaxed', bx: 0.1, show: 0 }, R: { x: op.x ?? 0.6, y: op.y ?? 0.46, ha: op.ha ?? 176, hand: op.hand || 'open', bx: 0.78 } }),
  one: (op = {}) => ({ L: { x: 0.12, y: 1.25, ha: 180, hand: 'relaxed', bx: 0.1, show: 0 }, R: { x: op.x ?? 0.58, y: op.y ?? 0.6, ha: op.ha ?? 172, hand: op.hand || 'grip', bx: 0.8 } }),
  write: (op = {}) => ({ L: { x: 0.28, y: 0.8, ha: 120, hand: 'flat', bx: 0.12 }, R: { x: op.x ?? 0.58, y: op.y ?? 0.64, ha: 196, hand: 'pinch', bx: 0.86, write: 1 } }),
  rest: () => ({ L: { x: 0.3, y: 1.3, ha: 180, hand: 'relaxed', bx: 0.25, show: 0 }, R: { x: 0.7, y: 1.3, ha: 180, hand: 'relaxed', bx: 0.75, show: 0 } }),
};
function makePovHands(S, o) {
  const outfit = { ...(OUTFITS[o.outfit || 'farmer1840'] || OUTFITS.farmer1840), ...(o.colors || {}) };
  const skin = o.skin ? SKIN[o.skin] || o.skin : SKIN.fair;
  const A = { o, hidden: false, alpha: 1, items: [] };
  const flat = (P) => { const out = {}; for (const sd of ['L', 'R']) { const a = P[sd], H = HANDS[a.hand] || HANDS.relaxed; out[sd + 'x'] = a.x; out[sd + 'y'] = a.y; out[sd + 'ha'] = a.ha; out[sd + 'bx'] = a.bx; out[sd + 'show'] = a.show ?? 1; out[sd + 'write'] = a.write || 0; for (let i = 0; i < 4; i++) out[sd + 'c' + i] = H.c[i]; out[sd + 'sp'] = H.sp; out[sd + 'th'] = H.th; out[sd + 'pm'] = H.pm; } return out; };
  const tr = track({ name: o.pose || 'hold', op: o.poseOpts || {} });
  A.pose = (name, at = 0, blend = 0.35, op = {}) => { tr.add(S.tt(at), { name, op }, blend); return A; };
  // hold(): same options as a person's hold(); POV props adapt to the hands (info.span, info.unit = cm per hand unit)
  A.hold = (draw, ho = {}) => { const hand = ho.hand || 'both', grip = ho.grip || (hand === 'both' ? 'pinch' : 'wrap'); const it = { draw, hand, grip, t0: S.tt(ho.at, -1e9), t1: S.tt(ho.until, 1e9), anchor: ho.anchor || [0, 0], anchors: ho.anchors || null, axis: ho.axis ?? -90, tilt: ho.tilt || 0, ha: ho.ha ?? null, upright: ho.upright ?? !!(GRIPS[grip] || {}).upright, swing: ho.swing ?? 1, rotate: ho.rotate ?? true, dx: ho.dx || 0, dy: ho.dy || 0, mirror: !!ho.mirror, box: ho.box || null, crop: !!ho.crop, hidden: false, name: ho.name || 'prop' }; A.items.push(it); return it; };
  A.isActor = true; A.pov = true; A.depth = o.depth ?? 1;
  A.draw = (ctx, t, part = 'all') => {
    if (A.hidden || A.alpha <= 0) return;
    const P = tr.at(t, (v) => flat((POV_POSES[v.name] || POV_POSES.hold)(v.op || {})));
    // hands that hold something close into the grip's hand shape (and take the prop's hand angle)
    const held = A.items.filter((it) => itemK(it, t) > 0), grip = { L: null, R: null };
    for (const it of held) { const k = itemK(it, t), H = HANDS[(GRIPS[it.grip] || GRIPS.wrap).hand]; for (const sd of (it.hand === 'both' ? ['L', 'R'] : [it.hand])) { grip[sd] = it.grip; for (let i = 0; i < 4; i++) P[sd + 'c' + i] = lerp(P[sd + 'c' + i], H.c[i], k); P[sd + 'sp'] = lerp(P[sd + 'sp'], H.sp, k); P[sd + 'th'] = lerp(P[sd + 'th'], H.th, k); P[sd + 'pm'] = lerp(P[sd + 'pm'], H.pm, k); if (it.ha != null) P[sd + 'ha'] = lerp(P[sd + 'ha'], it.ha, k); } }
    // the frame rectangle in canvas pixels (a probe canvas can be padded around the frame: ctx.__frame)
    const m = ctx.getTransform().inverse(), fr = ctx.__frame || { x: 0, y: 0, w: ctx.canvas.width, h: ctx.canvas.height };
    const W = (fx, fy) => { const p = m.transformPoint(new DOMPoint(fr.x + fx * fr.w, fr.y + fy * fr.h)); return [p.x, p.y]; };
    const top = W(0.5, 0), bot = W(0.5, 1), frameH = Math.hypot(bot[0] - top[0], bot[1] - top[1]);
    const hl = (o.size ?? 0.26) * frameH, sc = hl / 19;
    ctx.save(); if (A.alpha < 1) ctx.globalAlpha *= A.alpha;
    const hands = {};
    const breath = Math.sin(t * 1.6) * 0.004;
    for (const sd of ['L', 'R']) {
      const s = sd === 'L' ? -1 : 1, g = (k) => P[sd + k];
      if (g('show') < 0.05) { hands[sd] = { hide: 1, s: 0, x: 0, y: 0, rot: 0, fx: 1 }; continue; }
      let fx = g('x'), fy = g('y') + breath + (o.sway === false ? 0 : noise1(t * 0.5, 'pv' + sd) * 0.006);
      if (g('write') > 0) { fx += Math.sin(t * 9) * 0.008 * g('write'); fy += Math.sin(t * 23) * 0.003 * g('write'); }
      const Wr = W(fx, fy), Bs = W(g('bx') + (g('bx') < 0.5 ? -0.08 : 0.08), 1.1);
      const r2 = hl * 0.2, r0 = hl * 0.36;
      const arm = capsule(Bs[0], Bs[1], Wr[0], Wr[1], r0, r2);
      if (typeof part !== 'object') { sil(ctx, [arm], 1.1); fill(ctx, arm, skin, { rim: LIGHT.rimAmt }); }
      const sl = typeof part === 'object' ? 0 : outfit.sleeves === 'rolled' ? 0.45 : outfit.sleeves === 'short' ? 0.1 : 0.82;
      if (sl > 0.12) {
        const e = lerp2(Bs, Wr, sl), dl = Math.hypot(Wr[0] - Bs[0], Wr[1] - Bs[1]) || 1, ux = (Wr[0] - Bs[0]) / dl, uy = (Wr[1] - Bs[1]) / dl, re = lerp(r0, r2, sl) * 1.14, rb = r0 * 1.14;
        const quad = (p, q, ra, rb2) => poly([[p[0] - uy * ra, p[1] + ux * ra], [p[0] + uy * ra, p[1] - ux * ra], [q[0] + uy * rb2, q[1] - ux * rb2], [q[0] - uy * rb2, q[1] + ux * rb2]], true);
        paint(ctx, quad(Bs, e, rb, re), { fill: outfit.coat && outfit.sleeves === 'coat' ? outfit.coat : outfit.shirt, ink: INK * 1.1, shade: 0.35, soft: 0, rim: LIGHT.rimAmt });
        if (outfit.sleeves === 'rolled') { const c0 = lerp2(Bs, Wr, sl - 0.05), c2 = lerp2(Bs, Wr, sl + 0.03); paint(ctx, quad(c0, c2, re * 1.08, re * 1.05), { fill: lighten(outfit.shirt, 0.06), ink: INK * 0.9, shade: 0.3, soft: 0 }); }
      }
      const rot = -s * g('ha') * D2R, flip = (s * Math.cos(rot)) < 0 ? -1 : 1;
      hands[sd] = { x: Wr[0], y: Wr[1], rot, fx: flip, s: sc, c0: g('c0'), c1: g('c1'), c2: g('c2'), c3: g('c3'), sp: g('sp'), th: g('th'), pm: g('pm'), hide: 0, skin };
    }
    const F = { mirror: false, phase: 0, walk: 0, idle: 1, seed: 'pov', held }, placed = held.map((it) => itemPlace(F, it, hands, t)).filter(Boolean);
    for (const p of placed) p.unit = sc;
    if (typeof part === 'object') { if (part.hand && !(hands[part.hand]?.hide > 0.5)) drawHandWhole(ctx, hands[part.hand]); if (part.item) { const p = placed.find((q) => q.it === part.item); if (p) drawPlaced(ctx, F, p, t); } ctx.restore(); return; }
    drawHands(ctx, F, ['L', 'R'].filter((sd) => !(hands[sd].hide > 0.5)), hands, placed, t);
    ctx.restore();
  };
  return A;
}

// ---------- far crowd: many small simplified people (mining camp, market, street) ----------
// S.char({ kind: 'crowd', n: 40, x0: -400, x1: 400, y: 0, spread: 120, far: 0.45, scale: 1, seed, actions: ['dig','pan','walk','stand','carry'] })
function makeCrowd(S, o) {
  const R = RNG('crowd', o.seed ?? 1), n = o.n ?? 40, people = [];
  const shirts = o.shirts || ['#9d3a2e', '#e3d8c3', '#4b6a8a', '#6d5a3a', '#7a7f5a', '#c9b48a', '#3f4a5c', '#8a4f3a'];
  const pants = o.pants || ['#4a4038', '#3d3f4a', '#5a4a3a', '#2f3440'];
  const hats = o.hats || ['#5a4630', '#6b5035', '#3d3328', '#7a6448', '#2e2a26'];
  const acts = o.actions || ['dig', 'dig', 'pan', 'walk', 'stand', 'carry'];
  for (let i = 0; i < n; i++) {
    const k = Math.pow(R.f(), 0.8);
    people.push({ x: lerp(o.x0 ?? -400, o.x1 ?? 400, R.f()), y: (o.y ?? 0) - k * (o.spread ?? 120), s: (o.scale ?? 1) * lerp(1, o.far ?? 0.45, k), shirt: R.pick(shirts), pant: R.pick(pants), hat: R.f() < (o.hatChance ?? 0.88) ? R.pick(hats) : null, skin: R.pick([SKIN.light, SKIN.fair, SKIN.tan, SKIN.olive, SKIN.brown]), beard: R.f() < 0.5, hair: R.pick([HAIR.dark, HAIR.brown, HAIR.black, HAIR.auburn, HAIR.gray]), act: R.pick(acts), ph: R.r(0, 10), face: R.sign(), k, walkDir: R.sign() });
  }
  people.sort((a, b) => a.y - b.y);
  const A = { o, hidden: false, alpha: 1, people };
  A.draw = (ctx, t) => {
    if (A.hidden || A.alpha <= 0) return;
    ctx.save(); if (A.alpha < 1) ctx.globalAlpha *= A.alpha;
    for (const p of people) {
      ctx.save();
      let x = p.x; if (p.act === 'walk') x += ((t * 45 * p.walkDir + p.ph * 50) % 160) - 80;
      ctx.translate(x, p.y); ctx.scale(p.s * p.face, p.s);
      if (p.k > 0.55) { const hz = core.LOOK && core.LOOK.haze; if (hz) ctx.globalAlpha *= 1; }
      crowdFigure(ctx, p, t);
      ctx.restore();
    }
    ctx.restore();
  };
  return A;
}
function crowdFigure(ctx, p, t) {
  const o = { ink: INK * 0.8, soft: 0, shade: 0.34, key: 0.1, rim: LIGHT.rimAmt * 0.6 };
  const crouch = p.act === 'pan', dig = p.act === 'dig';
  const sw = p.act === 'walk' ? Math.sin(t * 7 + p.ph) : 0;
  const hipY = crouch ? -40 : -80, lean = dig ? 9 + Math.max(0, Math.sin(t * 2.6 + p.ph)) * 5 : crouch ? 12 : 0;
  const shY = crouch ? -92 : -132, sx = lean, hx = sx + 3, hy = shY - 15;
  // legs (far one darker)
  const legs = crouch ? [[[-5, hipY, 14, -58, 7, 6], [14, -58, 9, -3, 6, 5]], [[5, hipY, -6, -54, 7, 6], [-6, -54, -9, -3, 6, 5]]]
    : [[[-5, hipY, -5 + sw * 11, -3, 7, 5]], [[5, hipY, 5 - sw * 11, -3, 7, 5]]];
  legs.forEach((lg, i) => { for (const l of lg) paint(ctx, capsule(...l), { fill: i ? darken(p.pant, 0.12) : p.pant, ...o }); const f = lg[lg.length - 1]; paint(ctx, ellipse(f[2] + 3, -2.5, 8, 4), { fill: '#3a281c', ...o }); });
  // torso: shoulders wider than the waist
  const torso = curve([[sx - 14, shY + 3], [sx - 6, shY - 1.5], [sx + 6, shY - 1.5], [sx + 14, shY + 3], [sx + 12.5, shY + 22], [12, hipY + 3], [-12, hipY + 3], [sx - 12.5, shY + 22]], true, 0.4);
  const arm = (x0, y0, x1, y1) => paint(ctx, capsule(x0, y0, x1, y1, 4.6, 3.9), { fill: p.shirt, ...o });
  const hand = (x, y) => paint(ctx, circle(x, y, 3.6), { fill: p.skin, ...o });
  // back arm
  if (!dig && !crouch && p.act !== 'carry') { arm(sx - 10, shY + 5, sx - 12 - sw * 9, shY + 46); hand(sx - 12 - sw * 9, shY + 49); }
  paint(ctx, torso, { fill: p.shirt, ...o });
  if (p.belt !== false) solid(ctx, rrect(-12.4, hipY - 2, 24.8, 3.4, 1), darken(p.pant, 0.3), 0.9);
  // head + hat
  paint(ctx, rrect(hx - 4, hy + 6, 8, 8, 3), { fill: p.skin, ...o });
  paint(ctx, ellipse(hx, hy, 11, 12.5), { fill: p.skin, ...o });
  if (p.beard) paint(ctx, curve([[hx - 10.6, hy + 1], [hx + 10.6, hy + 1], [hx + 8.5, hy + 9.5], [hx, hy + 13.5], [hx - 8.5, hy + 9.5]], true, 0.5), { fill: p.hair, ...o, ink: INK * 0.4 });
  solid(ctx, ellipse(hx + 5, hy - 1.5, 1.5, 2.1), '#1d1310'); solid(ctx, ellipse(hx - 1.5, hy - 1.5, 1.3, 2.0), '#1d1310');
  paint(ctx, ellipse(hx + 11, hy + 1, 2.2, 2.6), { fill: p.skin, ...o, ink: INK * 0.5 });
  if (p.hat) { ctx.save(); ctx.translate(hx, hy + 1); ctx.scale(0.66, 0.66); drawHat(ctx, 'brim', p.hat, { far: true }); ctx.restore(); }
  else paint(ctx, curve([[hx - 11.2, hy], [hx - 9.5, hy - 10], [hx, hy - 13.5], [hx + 9.5, hy - 10], [hx + 11.4, hy - 3], [hx + 4, hy - 8.5], [hx - 5, hy - 8]], true, 0.5), { fill: p.hair, ...o });
  // front arm + tool
  if (dig) {
    const a = -0.5 + Math.max(0, Math.sin(t * 2.6 + p.ph)) * 1.6, hd = [sx + 6 + 22 * Math.cos(a), shY + 8 + 22 * Math.sin(a)];
    const t0 = [hd[0] - 26 * Math.cos(a + 0.35), hd[1] - 26 * Math.sin(a + 0.35)], t1 = [hd[0] + 30 * Math.cos(a + 0.35), hd[1] + 30 * Math.sin(a + 0.35)];
    ink(ctx, [t0, t1], 2.4, '#6b4a2c', 1, false);
    const bl = ribbon([[t1[0] - 9 * Math.sin(a + 0.35), t1[1] + 9 * Math.cos(a + 0.35)], t1, [t1[0] + 9 * Math.sin(a + 0.35), t1[1] - 9 * Math.cos(a + 0.35)]], (u) => 4.2 * (1 - Math.abs(u - 0.5)));
    paint(ctx, bl, { fill: '#8d9096', ...o });
    arm(sx + 9, shY + 5, hd[0], hd[1]); hand(hd[0], hd[1]);
  } else if (crouch) {
    const py = -50 + Math.sin(t * 5 + p.ph) * 1.2;
    paint(ctx, ellipse(sx + 28, py + 2, 15, 4), { fill: '#6d6152', ...o });
    arm(sx + 9, shY + 5, sx + 18, py); hand(sx + 18, py);
  } else if (p.act === 'carry') {
    paint(ctx, blob(sx - 4, shY - 4, 15, 10, (p.ph * 10) | 0, 8, 0.12), { fill: '#c9b48a', ...o });
    arm(sx + 9, shY + 5, sx + 4, shY - 6); hand(sx + 4, shY - 6);
  } else { arm(sx + 10, shY + 5, sx + 12 + sw * 9, shY + 46); hand(sx + 12 + sw * 9, shY + 49); }
}

/* ---------- API ----------
S.char(o) -> actor (person). o:
  x, y (feet; cm), scale, depth, blur, flip (mirror), seed / name (blink + texture seeds)
  body: 'slim' | 'average' | 'heavy' | 'muscular';  height (cm, default 176, fem 166);  headScale (1 = default; 1.3 for a big-head close-up look)
  fem: true (lashes, lips, softer jaw, button nose, long hair by default)
  skin: core.SKIN key ('pale','light','fair','tan','olive','brown','deep') or a colour;  eyes: 'brown','hazel','green','blue','gray','dark','amber' or a colour
  hair: 'short' | 'messy' | 'curly' | 'sidepart' | 'bald' | 'buzz' | 'long' | 'bun';  hairColor: core.HAIR key or colour;  part (sidepart side)
  beard: 'none' | 'stubble' | 'full' | 'mustache' | 'chin' | 'goatee' | 'merchant' (= mustache + chin beard);  beardColor
  nose: 'button' | 'round' | 'big' | 'long';  jaw: 'round' | 'narrow' | 'heavy' | 'square' | 'soft';  brows (thickness, 1 default);  blush (0..1)
  outfit: 'farmer1840' | 'farmerVest' | 'miner1849' | 'merchant1840' | 'hoodie' | 'tee' | 'shirt' | 'apron' | 'dress' | 'blouse';  colors: { shirt, pants, vest, coat, ... }
  hat: 'brim' | 'top' | 'cap' | null (default from the outfit: farmers wear 'brim');  hatColor
  expr, pose, poseOpts, stance ('stand' | 'sit' | 'crouch'), turn (-1..1; 0 front, 0.5 three-quarter, 1 profile facing right), headTurn, gaze [gx, gy], tilt, nod
actor methods (at = seconds into the shot or a spoken word; blend = seconds):
  expr(name, at, blend)   neutral smile grin smirk smug sad cry worried tired exhausted shock surprised awe hope determined angry disappointed disgust laugh sick sleep (or a params object)
  pose(name, at, blend, opts)   down hips crossed shrug chest point({dx,dy}) wave reach({dx,dy,hand,fore}) hold-both({w,y,ha,swirl}) hold-one({dx,y,ha,hand}) facepalm cheer count think rub run write fist carry hands-up
  stance(name, at, blend)  stand | sit | crouch
  look(gx, gy, at, blend)  iris direction -1..1;  turn(v, at, blend);  turnHead(v, at, blend);  head({ tilt, nod }, at, blend)
  move({ to: [x, y], from, t0, t1, ease, gait: 'walk' | 'run' });  place(x, y);  talk(t0, t1)
  hold(draw(ctx, t, info), { hand: 'R' | 'L' | 'both', at, until, rotate, dx, dy }) -> item (set item.hidden). draw() runs at the grip point (both: midway between the hands, info.span = distance between them)
  headPos(t) -> world [x, y] of the eye line (for aiming cameras)
  fields: x, y, scale, alpha, hidden, rot
S.char({ kind: 'hands', pose: 'hold' | 'reach' | 'one' | 'write' | 'rest', poseOpts, size: 0.22 (hand length / frame height), skin, outfit }) -> POV hands from the frame bottom; .pose(), .hold() as above (info.unit = cm per hand unit)
S.char({ kind: 'crowd', n, x0, x1, y, spread, far, scale, seed, actions, shirts, hats }) -> many small simplified people
Exports: makeChar, drawHat(ctx, kind, color), EXPRS, POSES, HANDS, OUTFITS, BODIES, IRIS, POV_POSES
*/
