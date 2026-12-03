// toon-pov core: seeded randomness, easing, colour maths, shapes, and paint(): the one finish every
// character, set and prop uses, so the whole frame reads as one 2D painted cartoon.
//
// CONVENTIONS (every kit file follows these)
// - World units are centimetres. y points DOWN (canvas). A set's floor line (where the back wall meets
//   the floor) is y = 0, so a standing 175 cm person whose feet are on that line has the top of the head
//   at y = -175. Things nearer the camera stand lower on the floor (y > 0) and are drawn bigger with
//   their own scale. Outdoor sets use y = 0 as the horizon/ground line the same way.
// - Every draw function gets a CanvasRenderingContext2D whose transform already maps world units to
//   pixels. Draw inside ctx.save()/ctx.restore(); never call setTransform/resetTransform in a draw.
// - Deterministic: never Math.random() or Date. Use RNG(...keys) with stable keys, and the shot time t.
//   Module-level caches must be keyed by EVERYTHING that changes their output (colour, size, seed).
// - paint(ctx, shape, o) gives a shape the house finish: a soft gradient body lit from the key light,
//   a cel shadow with a soft edge on the side away from the light, an optional rim light, and a warm
//   dark ink outline whose pixel width grows with the square root of the zoom (thin in wide shots,
//   bold in close-ups, like a hand-drawn frame).
// - The current light is LIGHT. The runtime calls setLook(name) for each shot and setLight() each
//   frame, so draw code just reads LIGHT (or passes o.light to override for one shape).

// ---------- numbers ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
export const DEG = Math.PI / 180;
export const EASE = {
  linear: (k) => clamp(k),
  in: (k) => clamp(k) ** 2,
  out: (k) => 1 - (1 - clamp(k)) ** 2,
  inOut: (k) => smooth(k),
  out3: (k) => 1 - (1 - clamp(k)) ** 3,
  in3: (k) => clamp(k) ** 3,
  inOut3: (k) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; },
  back: (k) => { k = clamp(k); const c = 1.70158; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; },
  pop: (k) => { k = clamp(k); return k < 1 ? 1 - Math.cos(k * Math.PI * 0.5) * Math.exp(-k * 1.2) * (1 - k) : 1; },
};
// eased 0..1 progress of t between t0 and t1
export const span = (t, t0, t1, ease = 'inOut') => (EASE[ease] || EASE.inOut)((t - t0) / Math.max(1e-6, t1 - t0));
// 0 -> 1 -> 0 bump between t0 and t1 with soft edges of length e
export const bump = (t, t0, t1, e = 0.15) => smooth((t - t0) / e) * smooth((t1 - t) / e);

// ---------- seeded randomness ----------
export function hash(str) { let h = 2166136261 >>> 0; str = String(str); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function RNG(...keys) {
  let a = hash(keys.join('|')) || 1;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return {
    f,
    r: (lo = 0, hi = 1) => lo + (hi - lo) * f(),
    i: (lo, hi) => Math.floor(lo + (hi - lo + 1) * f()),
    pick: (arr) => arr[Math.floor(f() * arr.length)],
    sign: () => (f() < 0.5 ? -1 : 1),
    n: () => (f() + f() + f() - 1.5) / 1.5, // roughly -1..1, bell shaped
  };
}
// smooth value noise in 1D (seeded), range about -1..1: idle sway, breathing, flicker
export function noise1(x, seed = 0) {
  const i = Math.floor(x), k = x - i, s = smooth(k);
  const v = (n) => { const h = hash(`${seed}:${n}`); return (h / 4294967296) * 2 - 1; };
  return lerp(v(i), v(i + 1), s);
}

// ---------- colour ----------
const CACHE_RGB = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = CACHE_RGB.get(c); if (v) return v;
  let s = String(c).trim();
  if (s[0] === '#') { if (s.length === 4) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]; v = [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)]; }
  else { const m = s.match(/rgba?\(([^)]+)\)/); v = m ? m[1].split(',').slice(0, 3).map(Number) : [128, 128, 128]; }
  CACHE_RGB.set(c, v); return v;
}
const h2 = (n) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');
export const hex = (a) => `#${h2(a[0])}${h2(a[1])}${h2(a[2])}`;
export const mix = (a, b, k) => { const A = rgb(a), B = rgb(b); return hex([lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)]); };
export const darken = (c, k = 0.2) => mix(c, '#000000', k);
export const lighten = (c, k = 0.2) => mix(c, '#ffffff', k);
export const rgba = (c, a) => { const [r, g, b] = rgb(c); return `rgba(${r | 0},${g | 0},${b | 0},${a})`; };
export const multiply = (a, b) => { const A = rgb(a), B = rgb(b); return hex([A[0] * B[0] / 255, A[1] * B[1] / 255, A[2] * B[2] / 255]); };
export const screen = (a, b) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => 255 - (255 - v) * (255 - B[i]) / 255)); };
// skin tones and hair colours shared by characters and crowds
export const SKIN = { pale: '#f6d7c3', light: '#efc3a4', fair: '#e8b48f', tan: '#cf9467', olive: '#b98454', brown: '#9a6440', deep: '#6e4329' };
export const HAIR = { black: '#231a17', dark: '#3b2619', brown: '#6b3f22', auburn: '#8a4423', ginger: '#b5622c', blond: '#d8a95a', gray: '#9a958f', white: '#e9e4dc' };

// ---------- light + looks ----------
// LIGHT.dx/dy = unit direction TOWARD the key light in screen space (upper-left = (-0.6, -0.8)).
const LIGHT0 = { dx: -0.55, dy: -0.83, key: '#fff3dc', keyAmt: 0.18, shadow: '#5b4c86', shade: 0.42, soft: 0.55, rim: '#ffe2b0', rdx: 0.85, rdy: -0.5, rimAmt: 0, ink: '#2a1b15', inkAmt: 1 };
export const LIGHT = { ...LIGHT0 };
export function setLight(o = {}) { for (const k in LIGHT) delete LIGHT[k]; Object.assign(LIGHT, LIGHT0, o); return LIGHT; }
// A look = light + colour grade + haze for one kind of shot. Sets, fx and the runtime all read the same look.
//   light: overrides for LIGHT; grade: { tint, amt, mode } screen-space wash; bloom: 0..1 glow on bright areas;
//   haze: colour that far layers fade toward; sky: [top, bottom] for outdoor sets.
export const LOOKS = {
  day:     { light: { dx: -0.5, dy: -0.86, key: '#fff8ec', keyAmt: 0.16, shadow: '#5d6488', shade: 0.38, rim: '#ffffff', rimAmt: 0.15 }, grade: null, bloom: 0.1, haze: '#cfe0ee', sky: ['#7fb6e6', '#d9ecf5'] },
  morning: { light: { dx: 0.62, dy: -0.78, key: '#ffe3a6', keyAmt: 0.3, shadow: '#7b5a62', shade: 0.42, rim: '#fff0c4', rdx: 0.7, rdy: -0.7, rimAmt: 0.65 }, grade: { tint: '#ffb14d', amt: 0.18, mode: 'soft-light' }, bloom: 0.35, haze: '#f5d7a2', sky: ['#f6c77d', '#fde9c2'] },
  golden:  { light: { dx: 0.75, dy: -0.6, key: '#ffcf7a', keyAmt: 0.34, shadow: '#7a4f5e', shade: 0.46, rim: '#ffd27d', rdx: 0.8, rdy: -0.55, rimAmt: 0.8 }, grade: { tint: '#ff9a2e', amt: 0.24, mode: 'soft-light' }, bloom: 0.45, haze: '#f3b46c', sky: ['#f0a45a', '#fbd99b'] },
  dusk:    { light: { dx: 0.8, dy: -0.4, key: '#ff9e6e', keyAmt: 0.28, shadow: '#4d3c6e', shade: 0.5, rim: '#ffb27a', rimAmt: 0.6 }, grade: { tint: '#ff6f4a', amt: 0.18, mode: 'soft-light' }, bloom: 0.3, haze: '#c9879a', sky: ['#5a5a9a', '#f3a27a'] },
  night:   { light: { dx: 0.5, dy: -0.6, key: '#a9c6ff', keyAmt: 0.1, shadow: '#1f2a58', shade: 0.55, rim: '#8db8ff', rdx: -0.8, rdy: -0.4, rimAmt: 0.55, ink: '#120f1c' }, grade: { tint: '#1b2a5c', amt: 0.42, mode: 'multiply' }, bloom: 0.2, haze: '#132042', sky: ['#070d22', '#1b2c55'] },
  lamp:    { light: { dx: 0.7, dy: -0.35, key: '#ffc27a', keyAmt: 0.3, shadow: '#26305e', shade: 0.55, rim: '#7ea8ff', rdx: -0.85, rdy: -0.3, rimAmt: 0.5, ink: '#1a1218' }, grade: { tint: '#1d2a5a', amt: 0.3, mode: 'multiply' }, bloom: 0.22, haze: '#1a2348', sky: ['#070d22', '#1b2c55'] },
  fridge:  { light: { dx: 0, dy: -0.2, key: '#d6f0ff', keyAmt: 0.32, shadow: '#1e2c5a', shade: 0.5, rim: '#9fd6ff', rimAmt: 0.6, ink: '#101624' }, grade: { tint: '#1a3a6a', amt: 0.32, mode: 'multiply' }, bloom: 0.3, haze: '#13284a', sky: ['#070d22', '#1b2c55'] },
  storm:   { light: { dx: -0.3, dy: -0.95, key: '#c3cfe0', keyAmt: 0.12, shadow: '#27304a', shade: 0.55, rim: '#d6e4ff', rimAmt: 0.35, ink: '#141820' }, grade: { tint: '#2c3d5c', amt: 0.35, mode: 'multiply' }, bloom: 0.15, haze: '#3d4a60', sky: ['#1d2533', '#4a5568'] },
  indoor:  { light: { dx: -0.45, dy: -0.89, key: '#fff1dc', keyAmt: 0.18, shadow: '#6a5878', shade: 0.4, rim: '#fff4e0', rimAmt: 0.2 }, grade: { tint: '#ffd9a0', amt: 0.06, mode: 'soft-light' }, bloom: 0.15, haze: '#d9c7b0', sky: ['#9cc4e4', '#e8f1f5'] },
};
export let LOOK = LOOKS.day, LOOK_NAME = 'day';
export function setLook(name, over = {}) { LOOK_NAME = typeof name === 'string' ? name : 'custom'; const base = typeof name === 'string' ? LOOKS[name] || LOOKS.day : name; LOOK = { ...base, ...over, light: { ...(base.light || {}), ...(over.light || {}) } }; setLight(LOOK.light); return LOOK; }

// ---------- view scale (set by the runtime) ----------
// VIEW.px = output pixels per "reference pixel" (min(W, H) / 1080), so line widths look the same at any output size.
export const VIEW = { px: 1, W: 1080, H: 1920 };
export function setView(W, H) { VIEW.W = W; VIEW.H = H; VIEW.px = Math.min(W, H) / 1080; }
// pixels per world unit at the current transform
export const zoomOf = (ctx) => { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) || 1; };
// ink width in WORLD units for weight k (1 = default outline). Pixel width = 3.4 * k * sqrt(zoom) (reference px).
export function inkW(ctx, k = 1) { const s = zoomOf(ctx), sr = s / VIEW.px; return (k * 3.4 * VIEW.px * Math.sqrt(Math.max(0.05, sr))) / s; }

// ---------- shapes ----------
// A Shape is { p: Path2D, x0, y0, x1, y1 } (bounding box in world units). paint() needs the box for its gradients.
export class Shape {
  constructor(p, x0, y0, x1, y1) { this.p = p; this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1; }
  get w() { return this.x1 - this.x0; } get h() { return this.y1 - this.y0; }
  get cx() { return (this.x0 + this.x1) / 2; } get cy() { return (this.y0 + this.y1) / 2; }
  get r() { return Math.hypot(this.w, this.h) / 2; }
}
const boxOf = (pts) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
export const ellipse = (x, y, rx, ry, rot = 0) => { const p = new Path2D(); p.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, Math.PI * 2); const R = Math.max(rx, ry); return new Shape(p, x - R, y - R, x + R, y + R); };
export const circle = (x, y, r) => ellipse(x, y, r, r);
export const rect = (x, y, w, h) => { const p = new Path2D(); p.rect(x, y, w, h); return new Shape(p, x, y, x + w, y + h); };
export const rrect = (x, y, w, h, r) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return new Shape(p, x, y, x + w, y + h); };
export function poly(pts, closed = true) { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (closed) p.closePath(); return new Shape(p, ...boxOf(pts)); }
// smooth closed (or open) curve through points (Catmull-Rom converted to cubic Beziers). tension 0..1.
export function curve(pts, closed = true, tension = 0.5) {
  const p = new Path2D(), n = pts.length; if (n < 2) return poly(pts, closed);
  const P = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]), k = tension / 3;
  p.moveTo(pts[0][0], pts[0][1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) { const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); p.bezierCurveTo(b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k, c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k, c[0], c[1]); }
  if (closed) p.closePath();
  return new Shape(p, ...boxOf(pts));
}
// a tapered limb from (x1,y1) radius r1 to (x2,y2) radius r2 (arms, legs, fingers, bottles)
export function capsule(x1, y1, x2, y2, r1, r2 = r1) {
  const p = new Path2D(), a = Math.atan2(y2 - y1, x2 - x1), d = Math.hypot(x2 - x1, y2 - y1);
  const s = clamp((r1 - r2) / Math.max(1e-6, d), -0.99, 0.99), b = Math.acos(s); // tangent angle
  p.arc(x1, y1, r1, a + b, a - b + Math.PI * 2, false);
  p.arc(x2, y2, r2, a - b, a + b, false);
  p.closePath();
  return new Shape(p, Math.min(x1 - r1, x2 - r2), Math.min(y1 - r1, y2 - r2), Math.max(x1 + r1, x2 + r2), Math.max(y1 + r1, y2 + r2));
}
// an irregular round blob (hair curls, bushes, clouds, rocks). Seeded, so the same seed = the same blob.
export function blob(cx, cy, rx, ry, seed = 0, n = 9, wobble = 0.18) {
  const R = RNG('blob', seed), pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = 1 + (R.f() - 0.5) * 2 * wobble; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
  return curve(pts, true, 0.55);
}
// combine several shapes into one (painted as one surface)
export function union(...shapes) { const p = new Path2D(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const s of shapes) { p.addPath(s.p); x0 = Math.min(x0, s.x0); y0 = Math.min(y0, s.y0); x1 = Math.max(x1, s.x1); y1 = Math.max(y1, s.y1); } return new Shape(p, x0, y0, x1, y1); }
// a custom path: fn(p: Path2D) draws it, box = [x0, y0, x1, y1]
export function custom(fn, box) { const p = new Path2D(); fn(p); return new Shape(p, ...box); }

// ---------- paint ----------
// paint(ctx, shape, o)
//   fill       base colour (required)
//   shade      0..1 strength of the cel shadow (default LIGHT.shade; false/0 = none)
//   shadeOff   how far the lit part shifts toward the light, as a fraction of the shape size (default 0.16)
//   soft       0..1 softness of the shadow edge (default LIGHT.soft; 0 = crisp cel edge, faster)
//   key        0..1 how much the key light warms the lit side (default LIGHT.keyAmt)
//   rim        0..1 rim light on the edge facing the back light (default LIGHT.rimAmt)
//   ink        outline weight (1 = default, 0 = none). inkColor overrides LIGHT.ink.
//   light      { dx, dy, ... } override the light for this shape (e.g. a lamp beside it)
//   alpha      overall opacity
//   gloss      0..1 small specular highlight (glass, phones, eyes, bald heads)
export function paint(ctx, sh, o = {}) {
  const L = o.light ? { ...LIGHT, ...o.light } : LIGHT;
  const base = o.fill || '#c8c8c8', p = sh.p;
  const w = Math.max(1e-3, sh.w), h = Math.max(1e-3, sh.h), R = Math.max(w, h) / 2, cx = sh.cx, cy = sh.cy;
  const shadeAmt = o.shade === false ? 0 : o.shade ?? L.shade, keyAmt = o.key ?? L.keyAmt, rimAmt = o.rim ?? L.rimAmt;
  const lit = keyAmt > 0 ? mix(base, screen(base, L.key), keyAmt * 2.2) : base;
  const shadowC = mix(base, multiply(multiply(base, L.shadow), '#e0e0e0'), shadeAmt);
  ctx.save();
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  // 1) body: gradient along the light
  const g = ctx.createLinearGradient(cx + L.dx * R, cy + L.dy * R, cx - L.dx * R, cy - L.dy * R);
  g.addColorStop(0, lit); g.addColorStop(0.55, base); g.addColorStop(1, mix(base, shadowC, 0.35));
  ctx.fillStyle = g; ctx.fill(p);
  // 2) cel shadow on the far side: fill with the shadow colour, then lay the lit body back over it, shifted toward the light
  if (shadeAmt > 0.01) {
    ctx.save(); ctx.clip(p);
    ctx.fillStyle = shadowC; ctx.fillRect(sh.x0 - 2, sh.y0 - 2, w + 4, h + 4);
    const off = (o.shadeOff ?? 0.16) * Math.min(w, h) + 0.02 * R;
    ctx.translate(L.dx * off, L.dy * off);
    const soft = o.soft ?? L.soft;
    if (soft > 0) { ctx.shadowColor = mix(base, shadowC, 0.45); ctx.shadowBlur = soft * off * 1.6 * zoomOf(ctx); }
    ctx.fillStyle = g; ctx.fill(p);
    ctx.restore();
  }
  // 3) rim light: a bright edge on the side facing the back light
  if (rimAmt > 0.01) {
    ctx.save(); ctx.clip(p);
    const rg = ctx.createLinearGradient(cx + L.rdx * R, cy + L.rdy * R, cx, cy);
    rg.addColorStop(0, rgba(L.rim, clamp(rimAmt))); rg.addColorStop(0.45, rgba(L.rim, 0));
    ctx.globalCompositeOperation = 'screen'; ctx.lineWidth = Math.min(w, h) * 0.09; ctx.strokeStyle = rg; ctx.stroke(p);
    ctx.restore();
  }
  // 4) gloss highlight
  if (o.gloss) {
    ctx.save(); ctx.clip(p); ctx.globalCompositeOperation = 'screen';
    const hx = cx + L.dx * R * 0.45, hy = cy + L.dy * R * 0.45, gr = ctx.createRadialGradient(hx, hy, 0, hx, hy, R * 0.5);
    gr.addColorStop(0, rgba('#ffffff', 0.55 * o.gloss)); gr.addColorStop(1, rgba('#ffffff', 0));
    ctx.fillStyle = gr; ctx.fillRect(sh.x0, sh.y0, w, h); ctx.restore();
  }
  // 5) ink outline
  const ink = o.ink ?? 1;
  if (ink > 0) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = inkW(ctx, ink * (L.inkAmt ?? 1)); ctx.strokeStyle = o.inkColor || L.ink; ctx.stroke(p); }
  ctx.restore();
  return sh;
}
// flat fill, no shading (far background shapes, silhouettes, screens)
export function flat(ctx, sh, fill, o = {}) { ctx.save(); if (o.alpha != null) ctx.globalAlpha *= o.alpha; ctx.fillStyle = fill; ctx.fill(sh.p); if (o.ink) { ctx.lineJoin = 'round'; ctx.lineWidth = inkW(ctx, o.ink); ctx.strokeStyle = o.inkColor || LIGHT.ink; ctx.stroke(sh.p); } ctx.restore(); return sh; }
// an ink line (open path): details like eyebrows, mouths, folds, wood grain. k = weight, taper not needed.
export function line(ctx, pts, o = {}) {
  ctx.save(); if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  const sh = o.smooth === false ? poly(pts, false) : curve(pts, false, o.tension ?? 0.5);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = o.width != null ? o.width : inkW(ctx, o.k ?? 0.8); ctx.strokeStyle = o.color || LIGHT.ink; ctx.stroke(sh.p);
  ctx.restore();
}
// soft glow (lamps, screens, sun): additive radial gradient
export function glow(ctx, x, y, r, color = '#ffd27a', a = 0.6, mode = 'lighter') {
  ctx.save(); ctx.globalCompositeOperation = mode;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(color, a)); g.addColorStop(0.35, rgba(color, a * 0.45)); g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}
// a vertical gradient fill over a rectangle (skies, walls, floors)
export function vgrad(ctx, x, y, w, h, stops) { const g = ctx.createLinearGradient(0, y, 0, y + h); stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / Math.max(1, stops.length - 1), s))); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); }
// text in world units (signs, newspapers, phone screens). Fonts: 'ToonHead' (bundled Montserrat ExtraBold),
// or system serif via font: 'Georgia, "Times New Roman", serif'.
export function text(ctx, str, x, y, o = {}) {
  ctx.save(); const size = o.size ?? 10;
  ctx.font = `${o.weight ?? 800} ${size}px ${o.font || 'ToonHead, Arial, sans-serif'}`; ctx.textAlign = o.align || 'center'; ctx.textBaseline = o.baseline || 'middle';
  if (o.maxW) { const m = ctx.measureText(str).width; if (m > o.maxW) { const s2 = size * o.maxW / m; ctx.font = `${o.weight ?? 800} ${s2}px ${o.font || 'ToonHead, Arial, sans-serif'}`; } }
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  if (o.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = o.strokeW ?? size * 0.12; ctx.strokeStyle = o.stroke; ctx.strokeText(str, x, y); }
  ctx.fillStyle = o.color || '#222'; ctx.fillText(str, x, y); ctx.restore();
}
