// toon-pov sets: painted backgrounds built from layers. SETS[name](S, o) registers its layers with S.layer and returns
// anchor points (where the floor is, where the table top is, where the lamp flame is ...) so a story can place people
// and props. World units are cm, y down; interiors: the floor line (wall meets floor) is y = 0; outdoors: the far edge of
// the walkable ground is near y = 0 and the land rises behind it.
//
// Every set takes:
//   look   one of core.LOOKS (day, morning, golden, dusk, night, lamp, fridge, storm, indoor). Same as calling S.look()
//          first; the set picks its palette from it (night walls, a moon or a sunrise in the window, a lit or cold lamp).
//   blur   depth of field for the back layer in reference px: 'auto' (default: none in wide shots, up to ~5 px in
//          close-ups, read from the camera each frame) or a number (0 = sharp).
//   depth  parallax of the back layer (default 0.94 inside, lower for skies and hills outside).
// Layers are drawn far to near by depth; the subject plane is depth 1. Sets put furniture that must cover a character
// (a table or counter in front of someone) at depth 1.001 and light pools at 1.01; give a character depth 1.002 to stand
// in front of those.
import * as core from './core.js';
import { put, pp, fp, grain, sparkle, twinkle, flame, contact, WOOD, METAL, GOLD, SERIF } from './props.js';
import { FX } from './fx.js';
const { paint, flat, line, glow, vgrad, ellipse, circle, rect, rrect, poly, curve, capsule, blob, custom, RNG, noise1, clamp, lerp, mix, darken, lighten, rgba, LIGHT, inkW, DEG } = core;

const BIG = 5000;
export const SETS = {};

// ---------- shared helpers ----------
function moodOf(S, o) { if (o.look) S.look(o.look); const n = S.lookName || 'day'; return { n, night: /night|lamp|fridge|storm/.test(n), warm: /morning|golden|dusk/.test(n), storm: n === 'storm', dawn: n === 'morning', lamp: n === 'lamp' }; }
// depth of field: 'auto' reads the camera every frame (wide = sharp, close = soft)
function dof(S, L, o, max = 5) {
  const b = o.blur ?? 'auto';
  if (b === 'auto') S.every((t) => { const h = S.cam.get(t).h, v = max * clamp((360 - h) / 240); L.blur = v < 0.6 ? 0 : v; });
  else L.blur = b * (max / 5);
  return L;
}
// static layers: the still part of a set is painted once per shot into an offscreen canvas that covers everything the
// camera sees during the shot (sampled from the camera, so it does not depend on which frame is rendered first), then
// each frame is one drawImage. o.live(ctx, t, k) draws the moving bits on top; o.layer = extra S.layer options.
function layerView(S, t, d) { const c = S.cam.get(t), c0 = S.cam0 || S.cam.get(0), s0 = S.H / c0.h, s = S.H / c.h; return { sd: s0 * Math.pow(s / s0, d), cx: c0.x + (c.x - c0.x) * d, cy: c0.y + (c.y - c0.y) * d, rot: c.rot || 0 }; }
export function staticLayer(S, depth, drawStatic, o = {}) {
  let cache = null;
  const build = () => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, smax = 0;
    for (let i = 0; i <= 12; i++) { const v = layerView(S, (i / 12) * S.dur, depth), r = Math.abs(v.rot) > 0.01 ? 1.3 : 1, hw = (S.W / 2 / v.sd) * r, hh = (S.H / 2 / v.sd) * r; x0 = Math.min(x0, v.cx - hw); x1 = Math.max(x1, v.cx + hw); y0 = Math.min(y0, v.cy - hh); y1 = Math.max(y1, v.cy + hh); smax = Math.max(smax, v.sd); }
    const mx = (x1 - x0) * 0.06 + 24 / smax, my = (y1 - y0) * 0.06 + 24 / smax; x0 -= mx; x1 += mx; y0 -= my; y1 += my;
    const sc = Math.min(smax * (o.res ?? 1), 4096 / (x1 - x0), 4096 / (y1 - y0));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil((x1 - x0) * sc)); c.height = Math.max(1, Math.ceil((y1 - y0) * sc));
    const g = c.getContext('2d'); g.scale(sc, sc); g.translate(-x0, -y0); drawStatic(g, 0);
    let img = c; const bake = o.dof && !o.live ? dofAmount(S, o.dof, o.blur) : 0;
    if (bake > 0) { img = document.createElement('canvas'); img.width = c.width; img.height = c.height; const g2 = img.getContext('2d'); g2.filter = `blur(${(bake * core.VIEW.px * sc / smax).toFixed(2)}px)`; g2.drawImage(c, 0, 0); }
    cache = { c: img, x0, y0, w: c.width / sc, h: c.height / sc };
  };
  const L = S.layer(depth, (ctx, t, k) => { if (!cache) build(); ctx.drawImage(cache.c, cache.x0, cache.y0, cache.w, cache.h); if (o.live) o.live(ctx, t, k); }, o.layer || {});
  if (o.dof && o.live) dof(S, L, { blur: o.blur }, o.dof);
  return L;
}
// depth of field for a whole shot, baked into static layers: from the average camera height (or a fixed blur)
function dofAmount(S, max, blur = 'auto') { if (blur !== 'auto') return blur * (max / 5); let hs = 0; for (let i = 0; i <= 4; i++) hs += S.cam.get((i / 4) * S.dur).h; const v = max * clamp((360 - hs / 5) / 240); return v < 0.6 ? 0 : v; }
// soft contact darkness where a wall meets the ceiling and the floor
function occlude(ctx, y0, y1, a = 0.4) { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, rgba('#05030a', a)); g.addColorStop(0.28, rgba('#05030a', 0)); g.addColorStop(0.82, rgba('#05030a', 0)); g.addColorStop(1, rgba('#05030a', a * 0.8)); ctx.fillStyle = g; ctx.fillRect(-BIG, y0, BIG * 2, y1 - y0); }
// a painterly brush texture (seeded, cached per context) laid over big flat areas
const TEX = new Map();
function brushPattern(ctx, kind = 'brush') {
  const key = kind; let c = TEX.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), R = RNG('brushtex', kind);
    g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); g.lineCap = 'round';
    for (let i = 0; i < 420; i++) { const x = R.r(-20, 276), y = R.r(-20, 276), l = R.r(8, 40), a = R.r(-0.5, 0.5) + (kind === 'grain' ? Math.PI / 2 : 0), v = R.f() < 0.5 ? 255 : 0; g.strokeStyle = `rgba(${v},${v},${v},${R.r(0.04, 0.12)})`; g.lineWidth = R.r(2, 7); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    TEX.set(key, c);
  }
  return c;
}
const PAT = new WeakMap();
export function texture(ctx, sh, amt = 0.5, kind = 'brush', scale = 1) {
  let m = PAT.get(ctx); if (!m) { m = {}; PAT.set(ctx, m); }
  if (!m[kind]) m[kind] = ctx.createPattern(brushPattern(ctx, kind), 'repeat');
  const p = m[kind]; p.setTransform(new DOMMatrix().scaleSelf(scale, scale));
  ctx.save(); ctx.clip(sh.p); ctx.globalAlpha *= amt; ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = p; ctx.fillRect(sh.x0, sh.y0, sh.w, sh.h); ctx.restore();
}
// perspective floor boards from y0 (the wall) to y1, converging to (vx, vy)
function floorBoards(ctx, o) {
  const y0 = o.y0 ?? 0, y1 = o.y1 ?? 1200, vx = o.vx ?? 0, vy = o.vy ?? -140, bw = o.bw ?? 17, col = o.color || WOOD.mid, R = RNG('floor', o.seed || 0), f = (y1 - vy) / (y0 - vy), span = o.span ?? 1500;
  const g = ctx.createLinearGradient(0, y0, 0, y0 + 500); g.addColorStop(0, darken(col, 0.18)); g.addColorStop(0.4, col); g.addColorStop(1, darken(col, 0.12));
  ctx.fillStyle = g; ctx.fillRect(-BIG, y0, BIG * 2, y1 - y0);
  for (let x = -span; x < span; x += bw) { const k = R.r(-0.08, 0.08); if (Math.abs(k) < 0.03) continue; ctx.fillStyle = k > 0 ? rgba('#ffffff', k * 0.7) : rgba('#000000', -k); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + bw, y0); ctx.lineTo(vx + (x + bw - vx) * f, y1); ctx.lineTo(vx + (x - vx) * f, y1); ctx.closePath(); ctx.fill(); }
  ctx.strokeStyle = rgba(darken(col, 0.55), 0.55); ctx.lineWidth = inkW(ctx, 0.28); ctx.beginPath();
  for (let x = -span; x <= span; x += bw) { ctx.moveTo(x, y0); ctx.lineTo(vx + (x - vx) * f, y1); }
  ctx.stroke();
  // board ends: short seams, further apart toward the camera
  ctx.beginPath(); for (let row = 1; row < 26; row++) { const yy = y0 + 6 * row ** 1.55; if (yy > y1) break; const s = (yy - vy) / (y0 - vy); for (let x = -span; x < span; x += bw) if (R.f() < 0.18) { const xa = vx + (x - vx) * s, xb = vx + (x + bw - vx) * s; ctx.moveTo(xa, yy); ctx.lineTo(xb, yy); } } ctx.stroke();
  ctx.fillStyle = rgba('#000', 0.22); ctx.fillRect(-BIG, y0, BIG * 2, 4);
}
// horizontal log wall (cabins)
function logWall(ctx, x0, x1, y0, y1, col, seed) {
  const R = RNG('logs', seed), lh = 23;
  for (let y = y1; y > y0 - lh; y -= lh) {
    const c = mix(col, R.f() < 0.5 ? '#000' : '#fff', R.r(0, 0.08)), g = ctx.createLinearGradient(0, y - lh, 0, y);
    g.addColorStop(0, lighten(c, 0.1)); g.addColorStop(0.35, c); g.addColorStop(1, darken(c, 0.32)); ctx.fillStyle = g; ctx.fillRect(x0, y - lh, x1 - x0, lh);
    ctx.fillStyle = rgba('#d8c7a6', core.LOOK_NAME === 'night' || core.LOOK_NAME === 'lamp' ? 0.22 : 0.5); ctx.fillRect(x0, y - 2.2, x1 - x0, 2.2);
    ctx.strokeStyle = rgba(darken(col, 0.6), 0.6); ctx.lineWidth = inkW(ctx, 0.3); ctx.beginPath(); ctx.moveTo(x0, y - lh); ctx.lineTo(x1, y - lh); ctx.stroke();
    ctx.strokeStyle = rgba(darken(col, 0.5), 0.35); ctx.lineWidth = 0.6; ctx.beginPath(); for (let i = 0; i < 9; i++) { const xx = R.r(x0, x1), ll = R.r(30, 120); ctx.moveTo(xx, y - lh * R.r(0.3, 0.7)); ctx.quadraticCurveTo(xx + ll / 2, y - lh * R.r(0.3, 0.7), xx + ll, y - lh * R.r(0.3, 0.7)); } ctx.stroke();
    for (let i = 0; i < 2; i++) { const xx = R.r(x0, x1); fp(ctx, ellipse(xx, y - lh * 0.5, 2.6, 2), darken(c, 0.35), { ink: 0.2 }); }
  }
}
// vertical (or horizontal) plank wall
function plankWall(ctx, x0, x1, y0, y1, col, seed, bw = 22) {
  const R = RNG('planks', seed);
  ctx.fillStyle = col; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let x = x0; x < x1; x += bw) { const k = R.r(-0.1, 0.1); ctx.fillStyle = k > 0 ? rgba('#fff', k * 0.6) : rgba('#000', -k); ctx.fillRect(x, y0, bw, y1 - y0); }
  ctx.strokeStyle = rgba(darken(col, 0.6), 0.55); ctx.lineWidth = inkW(ctx, 0.28); ctx.beginPath(); for (let x = x0; x <= x1; x += bw) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); } ctx.stroke();
  ctx.strokeStyle = rgba(darken(col, 0.45), 0.3); ctx.lineWidth = 0.5; ctx.beginPath(); for (let x = x0; x < x1; x += bw) for (let i = 0; i < 2; i++) { const xx = x + R.r(4, bw - 4), ya = R.r(y0, y1), l = R.r(40, 120); ctx.moveTo(xx, ya); ctx.quadraticCurveTo(xx + R.r(-2, 2), ya + l / 2, xx + R.r(-1.5, 1.5), ya + l); } ctx.stroke();
}
// sky with sun / moon / stars and soft painted clouds. o: { horizon, sunX, sunY, clouds, stars, drift }
function skyLayer(S, o = {}, M) {
  const R = RNG('sky', o.seed || 0), hz = o.horizon ?? 0;
  const clouds = Array.from({ length: o.clouds ?? (M.storm ? 9 : 5) }, () => ({ x: R.r(-2200, 2200), y: hz - R.r(250, 900), s: R.r(0.7, 1.6) * (M.storm ? 1.6 : 1), n: R.i(4, 7), seed: R.i(0, 999) }));
  const stars = Array.from({ length: 120 }, () => [R.r(-2500, 2500), hz - R.r(80, 1500), R.r(0.6, 2.2), R.r(0, 9)]);
  const live = M.storm || o.drift;
  const draw = (ctx, t) => {
    const L = core.LOOK, sky = L.sky || ['#7fb6e6', '#d9ecf5'], top = hz - 900;
    ctx.fillStyle = sky[0]; ctx.fillRect(-BIG, -BIG, BIG * 2, BIG + top + 2);
    vgrad(ctx, -BIG, top, BIG * 2, hz - top + 400, [[0, sky[0]], [0.68, sky[1]], [1, mix(sky[1], L.haze || sky[1], 0.6)]]);
    if (M.night && !M.storm) { ctx.fillStyle = '#ffffff'; for (const [x, y, s, ph] of stars) { ctx.globalAlpha = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2 + ph)); ctx.fillRect(x, y, s, s); } ctx.globalAlpha = 1;
      const mx = o.moonX ?? 380, my = o.moonY ?? hz - 620; glow(ctx, mx, my, 420, '#a9c4ff', 0.35); fp(ctx, circle(mx, my, 34), '#f2f1e6', { ink: 0, key: 0.2 }); ctx.fillStyle = rgba('#c9c6b8', 0.5); for (const [dx, dy, r] of [[-10, -8, 7], [9, 6, 5], [4, -14, 4]]) { ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2); ctx.fill(); } }
    if (M.warm || o.sun) { const sx = o.sunX ?? 260, sy = o.sunY ?? hz - (M.n === 'golden' ? 230 : M.n === 'dusk' ? 120 : 330); glow(ctx, sx, sy, 1100, '#ffd28a', 0.55); glow(ctx, sx, sy, 260, '#fff2cf', 0.8); fp(ctx, circle(sx, sy, 46), '#fff6dc', { ink: 0, shade: 0 }); }
    else if (!M.night && !M.storm) glow(ctx, o.sunX ?? 500, hz - 900, 900, '#ffffff', 0.35);
    for (const c of clouds) {
      const x = c.x + t * (o.drift ?? (M.storm ? 30 : 8)), cr = M.storm ? ['#55607a', '#262d3d'] : M.night ? ['#2f3c66', '#151d3a'] : M.warm ? ['#ffe1b0', '#c4808a'] : ['#ffffff', '#b9c8dc'];
      const Rc = RNG('cloud', c.seed), sh = []; for (let i = 0; i < c.n; i++) sh.push(ellipse(x + (i - c.n / 2) * 70 * c.s + Rc.r(-20, 20), c.y - Rc.r(0, 50) * c.s, Rc.r(70, 130) * c.s, Rc.r(40, 70) * c.s));
      const g = ctx.createLinearGradient(0, c.y - 110 * c.s, 0, c.y + 60 * c.s); g.addColorStop(0, cr[0]); g.addColorStop(1, cr[1]);
      ctx.save(); ctx.globalAlpha = M.storm ? 0.95 : 0.85; ctx.fillStyle = g; for (const s of sh) ctx.fill(s.p); ctx.restore();
    }
  };
  return live ? S.layer(o.depth ?? 0.05, draw) : staticLayer(S, o.depth ?? 0.05, (ctx) => draw(ctx, 0));
}
// a mountain ridge (sharp-ish peaks) filled with a gradient that fades into the haze at its foot
function ridge(ctx, seed, base, peak, col, haze, o = {}) {
  const x0 = o.x0 ?? -4000, x1 = o.x1 ?? 4000, step = o.step ?? 40, sc = o.scale ?? 1, pts = [];
  for (let x = x0; x <= x1; x += step) { const k = 0.58 * (0.5 + 0.5 * noise1(x / (1300 * sc), seed)) + 0.34 * (1 - Math.abs(noise1(x / (420 * sc), seed + 'b'))) + 0.08 * noise1(x / (90 * sc), seed + 'c'); pts.push([x, lerp(base, peak, clamp(k * 1.1 - 0.08))]); }
  const top = poly(pts, false), sh = custom((p) => { p.addPath(top.p); p.lineTo(x1, base + 600); p.lineTo(x0, base + 600); p.closePath(); }, [x0, peak, x1, base + 600]);
  const g = ctx.createLinearGradient(0, peak, 0, base); g.addColorStop(0, col); g.addColorStop(1, haze); ctx.fillStyle = g; ctx.fill(sh.p);
  if (o.snow) { ctx.save(); ctx.clip(sh.p); const g2 = ctx.createLinearGradient(0, peak, 0, peak + (base - peak) * 0.3); g2.addColorStop(0, rgba('#ffffff', 0.55)); g2.addColorStop(1, rgba('#ffffff', 0)); ctx.fillStyle = g2; ctx.fillRect(x0, peak - 50, x1 - x0, (base - peak) * 0.35); ctx.restore(); }
  // shade the slopes that face away from the light: darker where the ridge line falls toward the sun side
  ctx.save(); ctx.clip(sh.p); const sg = ctx.createLinearGradient(0, peak, 0, base); sg.addColorStop(0, rgba(o.shadow || '#1a1630', o.shadowAmt ?? 0.22)); sg.addColorStop(1, rgba(o.shadow || '#1a1630', 0)); ctx.fillStyle = sg; ctx.beginPath(); const dir = (LIGHT.dx || 0) >= 0 ? 1 : -1;
  for (let i = 1; i < pts.length; i++) { const [xa, ya] = pts[i - 1], [xb, yb] = pts[i]; if ((yb - ya) * dir < 0) { ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.lineTo(xb + dir * (base - yb) * 0.35, base); ctx.lineTo(xa + dir * (base - ya) * 0.35, base); ctx.closePath(); } } ctx.fill(); ctx.restore();
  if (o.rim) { ctx.save(); ctx.strokeStyle = rgba(o.rim, 0.5); ctx.lineWidth = inkW(ctx, 0.6); ctx.stroke(top.p); ctx.restore(); }
}
// rolling hills crowded with pine silhouettes (one path per colour, fast)
function pineHills(ctx, seed, y, col, o = {}) {
  const R = RNG('hills', seed), x0 = o.x0 ?? -4000, x1 = o.x1 ?? 4000, pts = [];
  for (let x = x0; x <= x1; x += 260) pts.push([x, y + R.r(-50, 30)]);
  const hill = curve(pts, false, 0.5), sh = custom((p) => { p.addPath(hill.p); p.lineTo(x1, y + 700); p.lineTo(x0, y + 700); p.closePath(); }, [x0, y - 60, x1, y + 700]);
  ctx.fillStyle = col; ctx.fill(sh.p);
  if (o.rim) { ctx.save(); ctx.strokeStyle = rgba(o.rim, 0.35); ctx.lineWidth = inkW(ctx, 0.5); ctx.stroke(hill.p); ctx.restore(); }
  const yAt = (x) => { const i = clamp(Math.floor((x - x0) / 260), 0, pts.length - 2), k = (x - pts[i][0]) / 260; return lerp(pts[i][1], pts[i + 1][1], core.smooth(k)); };
  const shades = [darken(col, 0.12), col, lighten(col, 0.06)], paths = shades.map(() => new Path2D());
  for (let x = x0; x < x1; x += R.r(18, 46) * (o.size ?? 1)) { const h = R.r(55, 150) * (o.size ?? 1), w = h * 0.34, b = yAt(x) + R.r(5, 30), p = paths[R.i(0, 2)]; for (let k = 0; k < 3; k++) { const yy = b - h * k * 0.3, ww = w * (1 - k * 0.28); p.moveTo(x, yy - h * 0.48); p.lineTo(x + ww, yy); p.lineTo(x - ww, yy); p.closePath(); } }
  paths.forEach((p, i) => { ctx.fillStyle = shades[i]; ctx.fill(p); });
}
// small stock for shelves (fast finish): jars, crocks, bottles, tins, plates
function shelfStock(ctx, x0, x1, y, seed, kinds = ['jar', 'crock', 'bottle', 'tin', 'plate']) {
  const R = RNG('stock', seed); let x = x0 + R.r(2, 8);
  while (x < x1 - 10) {
    const k = R.pick(kinds), c = R.pick(['#8a4b32', '#c79a4a', '#5e7a4a', '#a8a08c', '#46607a', '#b5643c', '#7a6a58']);
    if (k === 'jar') { const w = R.r(9, 13), h = R.r(13, 19); fp(ctx, rrect(x, y - h, w, h, 2.5), mix(c, '#d8e2e0', 0.35), { ink: 0.3 }); fp(ctx, rect(x - 0.5, y - h - 2.5, w + 1, 3), darken(c, 0.2), { ink: 0.25 }); x += w + R.r(2, 6); }
    else if (k === 'crock') { const w = R.r(13, 18), h = R.r(14, 20); fp(ctx, custom((p) => { p.moveTo(x + w * 0.2, y - h); p.lineTo(x + w * 0.8, y - h); p.quadraticCurveTo(x + w * 1.05, y - h * 0.5, x + w * 0.85, y); p.lineTo(x + w * 0.15, y); p.quadraticCurveTo(x - w * 0.05, y - h * 0.5, x + w * 0.2, y - h); p.closePath(); }, [x, y - h, x + w, y]), '#cdbf9e', { ink: 0.3 }); ctx.fillStyle = rgba('#5a6f8a', 0.7); ctx.fillRect(x + w * 0.15, y - h * 0.55, w * 0.7, 1.4); x += w + R.r(2, 6); }
    else if (k === 'bottle') { const w = R.r(5, 7), h = R.r(20, 28); fp(ctx, custom((p) => { p.moveTo(x, y); p.lineTo(x, y - h * 0.6); p.quadraticCurveTo(x + w * 0.1, y - h * 0.75, x + w * 0.35, y - h * 0.8); p.lineTo(x + w * 0.35, y - h); p.lineTo(x + w * 0.65, y - h); p.lineTo(x + w * 0.65, y - h * 0.8); p.quadraticCurveTo(x + w * 0.9, y - h * 0.75, x + w, y - h * 0.6); p.lineTo(x + w, y); p.closePath(); }, [x, y - h, x + w, y]), mix(c, '#2f4a3a', 0.5), { ink: 0.3, key: 0.5 }); x += w + R.r(2, 5); }
    else if (k === 'tin') { const w = R.r(8, 11), h = R.r(10, 14); fp(ctx, rect(x, y - h, w, h), c, { ink: 0.3 }); ctx.fillStyle = rgba('#efe4c8', 0.85); ctx.fillRect(x, y - h * 0.65, w, h * 0.3); x += w + R.r(1, 4); }
    else { const r = R.r(9, 12); fp(ctx, ellipse(x + r * 0.35, y - r, r * 0.35, r), '#e6e0d0', { ink: 0.3 }); x += r * 0.7 + R.r(1, 3); }
  }
}
function shelfBoard(ctx, x0, x1, y, col) { fp(ctx, rect(x0, y, x1 - x0, 4), col, { ink: 0.35 }); ctx.fillStyle = rgba('#000', 0.22); ctx.fillRect(x0, y + 4, x1 - x0, 5); for (const x of [x0 + 10, x1 - 14]) fp(ctx, poly([[x, y + 4], [x + 4, y + 4], [x + 4, y + 16]]), darken(col, 0.2), { ink: 0.25 }); }

// ---------- CABIN: 1840s farmhouse room ----------
// o: window (x, default -130; false = none), lamp (true), table (true | { x, y, w } | false), chair (false | true),
//    fireplace (false | x), shelves (x, default 150; false), hang (true: pots and herbs on the beam), wall ('logs' | 'planks')
// returns { floorY: 0, table: { x, y, top, left, right }, lamp: { x, y }, window: { x, y, w, h }, seat: { x, y }, fire }
SETS.cabin = (S, o = {}) => {
  const M = moodOf(S, o), night = M.night, R = RNG('cabin', o.seed || 0);
  const wallC = o.wallColor || (night ? '#45342e' : '#8e6a4a'), floorC = night ? '#3e3029' : '#7d5a3e', wx = o.window === false ? null : o.window ?? -130, sx = o.shelves === false ? null : o.shelves ?? 150, fx = o.fireplace === undefined || o.fireplace === false ? null : o.fireplace;
  const tb = o.table === false ? null : { x: 60, y: 40, w: 140, ...(typeof o.table === 'object' ? o.table : {}) }, tableTop = tb ? tb.y - 76 - 10 : null;
  const lamp = o.lamp !== false && tb ? { x: tb.x + tb.w * 0.3, y: tableTop } : null, lampLit = lamp && (o.lampLit ?? night);
  const back = staticLayer(S, o.depth ?? 0.94, (ctx, t) => {
    // ceiling: dark boards and a beam
    ctx.fillStyle = darken(wallC, 0.55); ctx.fillRect(-BIG, -BIG, BIG * 2, BIG - 270);
    ctx.strokeStyle = rgba('#000', 0.35); ctx.lineWidth = inkW(ctx, 0.3); ctx.beginPath(); for (let x = -1600; x < 1600; x += 60) { ctx.moveTo(x, -270); ctx.lineTo(x * 1.4, -700); } ctx.stroke();
    if ((o.wall || 'logs') === 'logs') logWall(ctx, -1600, 1600, -270, 0, wallC, 'cw' + (o.seed || 0)); else plankWall(ctx, -1600, 1600, -270, 0, wallC, 'cw' + (o.seed || 0));
    texture(ctx, rect(-1600, -270, 3200, 270), 0.35, 'brush', 0.9); occlude(ctx, -270, 0, 0.45);
    pp(ctx, rect(-1600, -290, 3200, 24), darken(wallC, 0.25), { soft: 0, shade: 0.2, ink: 0.35 }); grain(ctx, rect(-1600, -290, 3200, 24), wallC, 'beam', 3, { vertical: false });
    for (const px of [-520, 520]) { pp(ctx, rect(px - 11, -290, 22, 290), darken(wallC, 0.18), { soft: 0, ink: 0.35 }); }
    floorBoards(ctx, { color: floorC, seed: 'cf', vy: -150 });
    if (wx != null) {
      put(ctx, 'window', { x: wx, y: -95, w: 72, height: 88, frame: night ? '#4e3826' : '#6e4e32', city: false, curtains: o.curtains ?? '#8c5a3a', seed: 'cabwin' }, t, S);
    }
    if (fx != null) {
      const fw = 150; ctx.save(); for (let yy = -6; yy > -190; yy -= 16) for (let xx = fx - fw / 2 + ((yy / 16) % 2 ? 0 : 10); xx < fx + fw / 2; xx += 24) fp(ctx, rrect(xx, yy - 15, 22, 15, 5), mix('#8b8378', '#5a524a', RNG('stone', xx, yy).f()), { ink: 0.3 }); ctx.restore();
      fp(ctx, rect(fx - fw / 2 - 10, -200, fw + 20, 12), darken(WOOD.mid, 0.2), { ink: 0.4 });
      const arch = custom((p) => { p.moveTo(fx - 45, 0); p.lineTo(fx - 45, -70); p.quadraticCurveTo(fx, -105, fx + 45, -70); p.lineTo(fx + 45, 0); p.closePath(); }, [fx - 45, -105, fx + 45, 0]); ctx.fillStyle = '#140d0b'; ctx.fill(arch.p);
    }
    if (sx != null) {
      for (const [yy, kinds] of [[-150, ['jar', 'crock', 'bottle', 'jar']], [-195, ['plate', 'crock', 'jar', 'plate', 'tin']]]) { shelfBoard(ctx, sx - 65, sx + 65, yy, WOOD.mid); shelfStock(ctx, sx - 60, sx + 60, yy, 'cs' + yy + (o.seed || ''), kinds); }
    }
    if (o.hang !== false) {
      const hx = wx != null ? wx + 120 : -40; line(ctx, [[hx, -268], [hx, -246]], { k: 0.3 }); pp(ctx, custom((p) => { p.ellipse(hx, -232, 14, 14, 0, 0, Math.PI * 2); }, [hx - 14, -246, hx + 14, -218]), '#3b3a3c', { gloss: 0.3, soft: 0 }); fp(ctx, capsule(hx + 12, -232, hx + 30, -238, 2, 1.6), '#3b3a3c', { ink: 0.3 });
      for (let i = 0; i < 3; i++) { const bx = (sx ?? 150) - 50 + i * 22; line(ctx, [[bx, -268], [bx, -255]], { k: 0.25 }); fp(ctx, custom((p) => { p.moveTo(bx - 2, -255); p.lineTo(bx + 2, -255); p.lineTo(bx + 6, -228); p.lineTo(bx - 6, -228); p.closePath(); }, [bx - 6, -255, bx + 6, -228]), ['#7a8a4a', '#8c7a3a', '#6a7a3e'][i], { ink: 0.3 }); }
    }
    if (o.door) put(ctx, 'door', { x: o.door.x ?? -300, y: 0, open: o.door.open ?? 0, color: '#7a5636', spill: night ? '#ffb45a' : '#fff1cf' }, t, S);
    if (o.extra) o.extra(ctx, t);
  }, { dof: 5, blur: o.blur, live: fx == null && !o.live ? null : (ctx, t) => {
    if (fx != null) {
      const arch = custom((p) => { p.moveTo(fx - 45, 0); p.lineTo(fx - 45, -70); p.quadraticCurveTo(fx, -105, fx + 45, -70); p.lineTo(fx + 45, 0); p.closePath(); }, [fx - 45, -105, fx + 45, 0]);
      ctx.save(); ctx.clip(arch.p); glow(ctx, fx, -10, 120, '#ff7a2a', 0.6); flame(ctx, fx - 12, -8, 22, 46, t, 'fp1', { glowR: 1 }); flame(ctx, fx + 10, -8, 20, 38, t + 0.5, 'fp2', { glowR: 1 }); pp(ctx, capsule(fx - 30, -6, fx + 30, -9, 5, 5), WOOD.dark); ctx.restore();
      glow(ctx, fx, -40, 260, '#ff8a3a', 0.25 * (1 + noise1(t * 5, 'fpg') * 0.1));
      for (const dx of [-55, 50]) put(ctx, 'candle', { x: fx + dx, y: -200, height: 12, lit: night, seed: 'mc' + dx }, t, S);
    }
    if (o.live) o.live(ctx, t);
  } });
  if (o.chair) S.layer(0.999, (ctx, t) => put(ctx, 'chair', { x: (tb ? tb.x : 0) - (o.chair.dx ?? 20), y: (tb ? tb.y : 30) - 22 }, t, S));
  if (tb) S.layer(o.tableDepth ?? 1.001, (ctx, t) => {
    put(ctx, 'table', { x: tb.x, y: tb.y, w: tb.w, top: 20 }, t, S);
    if (o.onTable) o.onTable(ctx, t, { x: tb.x, y: tableTop });
    if (lamp) put(ctx, 'oillamp', { x: lamp.x, y: lamp.y, lit: lampLit, seed: 'cab' }, t, S);
  });
  if (lampLit) FX.light(S, { x: lamp.x, y: lamp.y - 31, r: o.lightR ?? 330, amt: 0.62, dark: o.dark ?? 0.8, darkColor: '#070a1c', color: '#ffae55', post: true });
  else if (night) FX.light(S, { x: wx ?? 0, y: -140, r: 500, amt: 0.12, color: '#9fbfff', dark: 0.45 });
  if (wx != null && (M.warm || M.n === 'day')) FX.shafts(S, { x: wx, y: -140, angle: o.shaftAngle ?? 28, w: 70, len: 420, amt: M.warm ? 0.32 : 0.18, color: M.warm ? '#ffd796' : '#fff6e0' });
  if (wx != null && night && !lampLit) FX.shafts(S, { x: wx, y: -140, angle: 24, w: 60, len: 360, amt: 0.12, color: '#a8c6ff' });
  if (o.dust !== false && (lampLit || M.warm)) FX.dust(S, lampLit ? { area: [lamp.x - 160, lamp.y - 220, lamp.x + 160, lamp.y + 40], light: { x: lamp.x, y: lamp.y - 30, r: 170 }, count: 30 } : { area: [wx - 60, -200, wx + 250, 40], count: 40 });
  return { floorY: 0, table: tb ? { x: tb.x, y: tb.y, top: tableTop, left: tb.x - tb.w / 2, right: tb.x + tb.w / 2 } : null, lamp: lamp ? { x: lamp.x, y: lamp.y - 31 } : null, window: wx != null ? { x: wx, y: -139, w: 72, h: 88 } : null, seat: tb ? { x: tb.x - 20, y: tb.y - 22 } : { x: 0, y: 20 }, fire: fx != null ? { x: fx, y: -30 } : null, back };
};

// ---------- RIVER: Sierra foothills river (golden by default) ----------
// o: look (golden), sunX, water ([top, bottom], default [10, 120]), tents (count on the far bank), rocks (true), fg (foreground rocks, true)
// returns { water: { top, bottom }, bank (where people stand, = bottom + 40), edge (= bottom), sun: { x, y }, horizon }
SETS.river = (S, o = {}) => {
  if (!o.look && S.lookName === 'day' && o.keepLook !== true) S.look('golden');
  const M = moodOf(S, o), [wt, wb] = o.water || [10, 120], sunX = o.sunX ?? 220, R = RNG('river', o.seed || 0);
  const sunY = M.n === 'golden' ? -230 : M.n === 'dusk' ? -120 : -330;
  skyLayer(S, { horizon: -60, sunX, sunY, seed: 'rv' + (o.seed || '') }, M);
  const far = staticLayer(S, o.depth ?? 0.2, (ctx) => {
    const hz = core.LOOK.haze || '#cfe0ee', w = M.night ? '#24305a' : M.warm ? '#8a7fa6' : '#7f95b8';
    ridge(ctx, 'r1' + (o.seed || ''), -40, -430, mix(w, hz, 0.35), hz, { snow: o.snow ?? M.n !== 'golden', scale: 1.2 });
    ridge(ctx, 'r2' + (o.seed || ''), -20, -300, mix(darken(w, 0.15), hz, 0.15), mix(hz, w, 0.3), { rim: M.warm ? '#ffd39a' : null, scale: 0.8 });
    pineHills(ctx, 'h1' + (o.seed || ''), -90, mix(M.night ? '#18243a' : '#3d5a46', hz, 0.35), { rim: M.warm ? '#ffcf8a' : null, size: 0.8 });
  }, { dof: 6, blur: o.blur });
  const rocks = o.rocks === false ? [] : [[-260, wt + 40, 46, 1], [140, wt + 70, 60, 2], [420, wt + 30, 38, 3], [-520, wt + 80, 70, 4]];
  const mid = staticLayer(S, 0.6, (ctx, t) => {
    const hz = core.LOOK.haze || '#cfe0ee', sky = core.LOOK.sky || ['#7fb6e6', '#d9ecf5'];
    pineHills(ctx, 'h2' + (o.seed || ''), -20, mix(M.night ? '#121c30' : '#2f4a38', hz, 0.12), { size: 1.4, rim: M.warm ? '#ffbf6a' : null });
    // far bank (a sandy strip) and the water
    fp(ctx, custom((p) => { p.moveTo(-BIG, wt + 4); for (let x = -3000; x <= 3000; x += 250) p.lineTo(x, wt - 10 + Math.sin(x * 0.004) * 6); p.lineTo(BIG, wt + 4); p.lineTo(BIG, wt + 12); p.lineTo(-BIG, wt + 12); p.closePath(); }, [-BIG, wt - 16, BIG, wt + 12]), M.night ? '#3a3a48' : '#b49a72', { ink: 0.25 });
    const wg = ctx.createLinearGradient(0, wt, 0, wb); wg.addColorStop(0, mix(sky[1], hz, 0.3)); wg.addColorStop(0.35, mix(sky[1], M.night ? '#0f1b33' : '#2f6f80', 0.55)); wg.addColorStop(1, M.night ? '#0b1428' : M.warm ? '#2c5966' : '#2b6a7e');
    ctx.fillStyle = wg; ctx.fillRect(-BIG, wt + 6, BIG * 2, wb - wt + 20);
    { const rc = mix(M.night ? '#121c30' : '#2f4a38', hz, 0.2), rg = ctx.createLinearGradient(0, wt + 4, 0, wt + 4 + (wb - wt) * 0.45); rg.addColorStop(0, rgba(rc, 0.55)); rg.addColorStop(1, rgba(rc, 0)); ctx.fillStyle = rg; ctx.fillRect(-BIG, wt + 4, BIG * 2, (wb - wt) * 0.45); ctx.strokeStyle = rgba('#ffffff', 0.12); ctx.lineWidth = 1; ctx.beginPath(); const Rf = RNG('refl', o.seed || 0); for (let i = 0; i < 90; i++) { const x = Rf.r(-2500, 2500), y = wt + 8 + Rf.f() * (wb - wt) * 0.4, l = Rf.r(20, 80); ctx.moveTo(x, y); ctx.lineTo(x + l, y); } ctx.stroke(); }
    for (const [rx, ry, rw, seed] of rocks) put(ctx, 'rock', { x: rx, y: ry, w: rw, height: rw * 0.55, seed: 'wr' + seed, color: M.night ? '#4a4c5a' : '#7b776e' }, t, S);
    if (o.tents) for (let i = 0; i < o.tents; i++) put(ctx, 'tent', { x: -700 + i * (1400 / Math.max(1, o.tents - 1)) + RNG('rtent', i, o.seed || 0).r(-40, 40), y: wt - 12, scale: 0.42, lit: M.night, color: mix('#e2d5b6', core.LOOK.haze || '#ccc', 0.25) }, t, S);
  }, { live: (ctx, t) => {
    // sun path: glittering strokes under the sun
    if (M.warm || M.n === 'day') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 70; i++) { const Rr = RNG('glit', i), k = Rr.f(), y = lerp(wt + 8, wb, k ** 1.3), w = lerp(10, 46, k) * Rr.r(0.5, 1.2), x = sunX * 0.6 + Rr.r(-1, 1) * lerp(30, 140, k) + ((t * 18 * (0.5 + k)) % 40), a = (0.25 + 0.75 * twinkle(t, 'sp' + i, 1.8)) * (M.warm ? 0.8 : 0.5); ctx.fillStyle = rgba(M.warm ? '#ffe0a0' : '#ffffff', a); ctx.fillRect(x - w / 2, y, w, lerp(0.8, 2.6, k)); } ctx.restore(); }
    // ripples: light and dark strokes drifting with the current, wider toward the camera
    ctx.save(); ctx.lineCap = 'round';
    for (let row = 0; row < 16; row++) { const k = row / 15, y = lerp(wt + 10, wb - 4, k ** 1.2), Rr = RNG('rip', row), n = 14; for (let i = 0; i < n; i++) { const span = 2400, x = ((Rr.r(-1, 1) * span + t * lerp(10, 40, k) * (o.flow ?? 1)) % (span * 2) + span * 3) % (span * 2) - span, w = lerp(14, 70, k) * Rr.r(0.6, 1.3); ctx.strokeStyle = i % 3 ? rgba('#ffffff', lerp(0.18, 0.32, k) * (0.6 + 0.4 * Math.sin(t * 2 + i))) : rgba('#06202a', 0.28); ctx.lineWidth = lerp(0.8, 2.4, k); ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.quadraticCurveTo(x, y - lerp(0.5, 2, k), x + w / 2, y); ctx.stroke(); } }
    ctx.restore();
    // foam rings around the rocks in the water
    for (const [rx, ry, rw] of rocks) { ctx.save(); ctx.strokeStyle = rgba('#ffffff', 0.55); ctx.lineWidth = 1.4; ctx.lineCap = 'round'; for (let k = 0; k < 3; k++) { const ph = (t * 1.2 + k / 3) % 1; ctx.globalAlpha = 1 - ph; ctx.beginPath(); ctx.ellipse(rx, ry - 2, rw * (0.55 + ph * 0.25), 3 + ph * 3, 0, 0.1, Math.PI - 0.1); ctx.stroke(); } ctx.restore(); }
  }, dof: 3, blur: o.blur });
  // near bank: sand and gravel, wet edge, pebbles, grass tufts
  staticLayer(S, 1, (ctx, t) => {
    const sand = M.night ? '#4a4652' : M.warm ? '#c9a87a' : '#b9a588', edge = custom((p) => { p.moveTo(-BIG, wb + 6); for (let x = -3000; x <= 3000; x += 120) p.lineTo(x, wb + Math.sin(x * 0.006) * 8 + Math.sin(x * 0.017) * 4); p.lineTo(BIG, wb); p.lineTo(BIG, 4000); p.lineTo(-BIG, 4000); p.closePath(); }, [-BIG, wb - 12, BIG, 4000]);
    const g = ctx.createLinearGradient(0, wb, 0, wb + 500); g.addColorStop(0, darken(sand, 0.3)); g.addColorStop(0.06, darken(sand, 0.1)); g.addColorStop(0.2, sand); g.addColorStop(1, darken(sand, 0.25)); ctx.fillStyle = g; ctx.fill(edge.p);
    texture(ctx, rect(-3000, wb - 10, 6000, 900), 0.5, 'brush', 0.7);
    const Rp = RNG('pebbles', o.seed || 0); for (let i = 0; i < 140; i++) { const y = wb + 14 + Rp.f() ** 1.4 * 480, s = lerp(1.5, 7, (y - wb) / 480) * Rp.r(0.5, 1.2); fp(ctx, ellipse(Rp.r(-1400, 1400), y, s * 1.3, s * 0.7), mix(sand, Rp.pick(['#6b6560', '#8d8578', '#a09080', '#5a5048']), 0.6), { ink: 0.2 }); }
    if (o.bankRocks !== false) for (const [rx, ry, rw, s] of [[-420, wb + 60, 90, 11], [520, wb + 40, 70, 12], [-900, wb + 120, 140, 13], [880, wb + 150, 120, 14]]) put(ctx, 'rock', { x: rx, y: ry, w: rw, height: rw * 0.5, seed: 'br' + s, moss: !M.night, color: M.night ? '#4a4a55' : '#8a857b' }, t, S);
    ctx.save(); ctx.strokeStyle = M.night ? '#2a3a3a' : '#6d7f3a'; ctx.lineCap = 'round'; const Rg = RNG('grass', o.seed || 0); for (let i = 0; i < 40; i++) { const gx = Rg.f() < 0.5 ? Rg.r(-1400, -300) : Rg.r(300, 1400), gy = wb + Rg.r(30, 300), hh = Rg.r(14, 34); ctx.lineWidth = 1.2; ctx.beginPath(); for (let b = 0; b < 6; b++) { ctx.moveTo(gx + b * 1.6, gy); ctx.quadraticCurveTo(gx + b * 1.6 + Rg.r(-6, 6), gy - hh * 0.6, gx + b * 1.6 + Rg.r(-10, 10), gy - hh); } ctx.stroke(); } ctx.restore();
  }, { live: (ctx, t) => { ctx.save(); ctx.strokeStyle = rgba('#ffffff', 0.4); ctx.lineWidth = 1.2; ctx.beginPath(); for (let x = -3000; x <= 3000; x += 120) { const y = wb + Math.sin(x * 0.006) * 8 + Math.sin(x * 0.017) * 4 - 2 + Math.sin(t * 1.5 + x * 0.01) * 1.5; x === -3000 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); ctx.restore(); } });
  if (o.fg !== false) staticLayer(S, 1.4, (ctx, t) => { for (const [rx, ry, rw, s] of [[-330, wb + 340, 260, 21], [360, wb + 380, 300, 22]]) put(ctx, 'rock', { x: rx, y: ry, w: rw, height: rw * 0.45, seed: 'fg' + s, color: M.night ? '#23242c' : '#4f4a44' }, t, S); }, { layer: { blur: 6 } });
  if (M.warm) FX.flare(S, { x: sunX, y: sunY, depth: 0.05, amt: o.flare ?? 0.35 });
  return { water: { top: wt, bottom: wb }, edge: wb, bank: wb + 40, sun: { x: sunX, y: sunY }, horizon: -60 };
};

// ---------- SEA: an ocean voyage (storm by default) ----------
// o: look (storm), ship (true | { x, y, scale }), roll (deg, default 3 in a storm), rain (true in a storm), lightning ([times or words] | false),
//    deck (true = you are on deck: rail and planks in front, the sea rolls), horizon (-40)
// returns { horizon, ship: handle-like { x, y, scale } , deckY (where people stand on deck), lightning (fx handle) }
SETS.sea = (S, o = {}) => {
  if (!o.look && S.lookName === 'day' && o.keepLook !== true) S.look('storm');
  const M = moodOf(S, o), hz = o.horizon ?? -40, rough = o.waves ?? (M.storm ? 'rough' : 'calm'), rollA = (o.roll ?? (M.storm ? 3 : 1)) * DEG, amp = rough === 'rough' ? 1 : 0.4;
  const roll = (t) => (Math.sin(t * 0.9) * 0.8 + Math.sin(t * 0.37 + 1) * 0.2) * rollA;
  const rot = (ctx, t, d) => { if (!rollA) return; ctx.translate(0, hz); ctx.rotate(roll(t) * (o.deck ? 1 : 0.15) * d); ctx.translate(0, -hz); };
  const sky = skyLayer(S, { horizon: hz, seed: 'sea' + (o.seed || ''), clouds: M.storm ? 11 : 5, depth: 0.05 }, M);
  const seaC = M.storm ? ['#2c3c48', '#14232c'] : M.night ? ['#1a2846', '#0a1224'] : M.warm ? ['#6f6a80', '#2c4a5c'] : ['#4f86a8', '#1d4a66'];
  const ship = o.ship === false || (o.deck && !o.ship) ? null : { x: 0, y: hz + 70, scale: 0.1, ...(typeof o.ship === 'object' ? o.ship : {}) };
  const waveRow = (ctx, t, y, A, len, col, crest, seed, speed) => {
    const sh = custom((p) => { p.moveTo(-BIG, y + 400); const span = o.span ?? 2200; for (let x = -span; x <= span; x += len / 4) { const ph = (x / len) * Math.PI * 2 + t * speed + seed; p.lineTo(x, y - A * (Math.sin(ph) * 0.6 + Math.sin(ph * 2.1 + seed) * 0.25 + Math.pow(Math.max(0, Math.sin(ph)), 6) * 0.6)); } p.lineTo(o.span ?? 2200, y + 400); p.closePath(); }, [-(o.span ?? 2200), y - A * 1.5, o.span ?? 2200, y + 400]);
    const g = ctx.createLinearGradient(0, y - A * 1.4, 0, y + 120); g.addColorStop(0, crest); g.addColorStop(0.3, col); g.addColorStop(1, darken(col, 0.3)); ctx.fillStyle = g; ctx.fill(sh.p);
    ctx.save(); ctx.clip(sh.p); ctx.strokeStyle = rgba('#e8f0f4', M.storm ? 0.55 : 0.35); ctx.lineCap = 'round'; ctx.lineWidth = A * 0.07 + 0.8; ctx.beginPath(); for (let x = -2200; x <= 2200; x += len) { const ph0 = t * speed + seed, cx = x - ((ph0 / (Math.PI * 2)) * len) % len + len * 0.25; ctx.moveTo(cx - len * 0.18, y - A * 0.75); ctx.quadraticCurveTo(cx, y - A * 1.25, cx + len * 0.16, y - A * 0.6); } ctx.stroke(); ctx.restore();
    if (A > 8) { ctx.save(); ctx.strokeStyle = rgba('#000000', 0.25); ctx.lineWidth = inkW(ctx, 0.3); ctx.stroke(sh.p); ctx.restore(); }
  };
  S.layer(0.25, (ctx, t) => { ctx.save(); rot(ctx, t, 0.6); const g = ctx.createLinearGradient(0, hz, 0, hz + 300); g.addColorStop(0, mix(seaC[0], core.LOOK.haze || '#888', 0.35)); g.addColorStop(1, seaC[1]); ctx.fillStyle = g; ctx.fillRect(-BIG, hz, BIG * 2, BIG); for (let r = 0; r < 4; r++) waveRow(ctx, t, hz + 8 + r * 14, (3 + r * 3) * amp, 140 + r * 40, mix(seaC[0], seaC[1], 0.3 + r * 0.1), mix(seaC[0], '#c8d6de', 0.3), r * 1.3, 0.8 + r * 0.2); ctx.restore(); });
  if (ship) {
    const sh = { ...ship };
    S.layer(0.5, (ctx, t) => { ctx.save(); rot(ctx, t, 0.8); const pitch = Math.sin(t * 0.9) * (M.storm ? 6 : 2), bob = Math.sin(t * 0.9 + 1.2) * (M.storm ? 14 : 5); put(ctx, 'ship', { x: sh.x + t * (o.shipSpeed ?? 6), y: sh.y + bob, scale: sh.scale, rot: pitch, reef: M.storm, sails: M.storm ? 0.7 : 1, lamps: M.night || M.storm }, t, S);
      for (let r = 0; r < 3; r++) waveRow(ctx, t, ship.y + 6 + r * 22, (9 + r * 6) * amp, 220 + r * 60, mix(seaC[0], seaC[1], 0.45 + r * 0.12), mix(seaC[0], '#d6e2e8', 0.35), 3 + r, 1.1 + r * 0.25); ctx.restore(); });
  }
  S.layer(o.deck ? 0.8 : 1, (ctx, t) => { ctx.save(); rot(ctx, t, 1); for (let r = 0; r < 3; r++) waveRow(ctx, t, (ship ? ship.y + 80 : hz + 60) + r * 60, (24 + r * 16) * amp, 420 + r * 160, mix(seaC[0], seaC[1], 0.6 + r * 0.15), mix(seaC[0], '#dfe9ee', 0.4), 7 + r * 2, 1.2 + r * 0.3); ctx.restore(); });
  let deckY = null;
  if (o.deck) {
    deckY = o.deckY ?? 60;
    S.layer(1, (ctx, t) => {
      floorBoards(ctx, { y0: deckY - 30, y1: 1400, vy: -160, color: '#6b5038', bw: 20, seed: 'deck' });
      const ry = deckY - 30; for (let x = -1400; x <= 1400; x += 110) pp(ctx, rect(x - 5, ry - 100, 10, 100), '#5a4030', { soft: 0, ink: 0.4 });
      pp(ctx, rrect(-1500, ry - 108, 3000, 12, 4), '#6e4f36', { soft: 0, ink: 0.45 }); pp(ctx, rect(-1500, ry - 12, 3000, 12), '#4a3426', { soft: 0, ink: 0.4 });
      if (o.mast !== false) { pp(ctx, rect(o.mastX ?? 260, -2000, 34, 2000 + ry), '#6a4a30', { ink: 0.5, soft: 0 }); ctx.save(); ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = inkW(ctx, 0.4); for (const dx of [-500, -300, 520]) { ctx.beginPath(); ctx.moveTo((o.mastX ?? 260) + 17, -900); ctx.lineTo((o.mastX ?? 260) + dx, ry - 100); ctx.stroke(); } ctx.restore(); }
      for (let i = 0; i < 3; i++) fp(ctx, ellipse(-360 + i * 8, deckY + 20 - i * 3, 46 - i * 9, 12 - i * 2), '#b89a6a', { ink: 0.35 });
    });
  }
  let bolt = null;
  if (o.rain ?? M.storm) FX.rain(S, { amt: o.rainAmt ?? 0.5, angle: 16 });
  if (o.lightning) bolt = FX.lightning(S, { at: o.lightning, x: o.boltX, y0: hz - 900, y1: hz - 10 });
  return { horizon: hz, ship, deckY, lightning: bolt, roll };
};

// ---------- CAMP: a gold rush mining camp by a river ----------
// o: look (golden), tents (count, 10), fire ({ x, y } | false), river (true), clear ([x0, x1] kept free for people, default [-160, 160])
// returns { ground (where people stand, 70), fire: { x, y }, lane: [x0, x1], tents: [{ x, y, scale }...] }
SETS.camp = (S, o = {}) => {
  if (!o.look && S.lookName === 'day' && o.keepLook !== true) S.look('golden');
  const M = moodOf(S, o), R = RNG('camp', o.seed || 0), n = o.tents ?? 10, clear = o.clear || [-170, 170], fire = o.fire === false ? null : { x: -230, y: 110, ...(o.fire || {}) };
  skyLayer(S, { horizon: -60, sunX: o.sunX ?? -320, seed: 'camp' + (o.seed || '') }, M);
  const far = staticLayer(S, 0.2, (ctx) => { const hz = core.LOOK.haze || '#cfe0ee', w = M.night ? '#24305a' : M.warm ? '#8a7fa6' : '#7f95b8'; ridge(ctx, 'c1' + (o.seed || ''), -30, -380, mix(w, hz, 0.35), hz, { scale: 1.1, snow: !M.warm }); pineHills(ctx, 'ch' + (o.seed || ''), -70, mix(M.night ? '#18243a' : '#3d5a46', hz, 0.3), { rim: M.warm ? '#ffcf8a' : null, size: 0.9 }); }, { dof: 6, blur: o.blur });
  const tents = [];
  for (let i = 0; i < n; i++) { const row = i % 3, x = -900 + R.r(0, 1800), y = -10 + row * 22 + R.r(-4, 4); if (x > clear[0] - 60 && x < clear[1] + 60 && row > 0) continue; tents.push({ x, y, scale: 0.45 + row * 0.1, lit: M.night && R.f() < 0.6, seed: i }); }
  tents.sort((a, b) => a.y - b.y);
  const mid = staticLayer(S, 0.55, (ctx, t) => {
    const hz = core.LOOK.haze || '#cfe0ee', sky = core.LOOK.sky || ['#7fb6e6', '#d9ecf5'], Ro = RNG('campopen', o.seed || 0);
    if (o.river !== false) { const g = ctx.createLinearGradient(0, -40, 0, -14); g.addColorStop(0, mix(sky[1], hz, 0.4)); g.addColorStop(1, M.night ? '#0d1830' : '#3c6f7c'); ctx.fillStyle = g; ctx.fillRect(-BIG, -42, BIG * 2, 30); }
    const gc = M.night ? '#3a3440' : M.warm ? '#9c7a55' : '#8a7458'; ctx.fillStyle = mix(gc, hz, 0.2); ctx.fillRect(-BIG, -14, BIG * 2, 600);
    for (const tn of tents) put(ctx, 'tent', { x: tn.x, y: tn.y, scale: tn.scale, lit: tn.lit, open: Ro.r(0.2, 0.7), color: mix('#e4d7b8', hz, 0.3 - tn.scale * 0.3) }, t, S);
  }, { live: (ctx, t) => { if (o.river !== false) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 40; i++) { const Rr = RNG('cr', i); ctx.fillStyle = rgba('#ffe4a8', 0.5 * twinkle(t, 'cr' + i, 1.5)); ctx.fillRect(Rr.r(-1500, 1500) + (t * 12) % 50, Rr.r(-38, -16), Rr.r(8, 24), 1.2); } ctx.restore(); } }, dof: 3, blur: o.blur });
  tents.filter((tn, i) => i % 4 === 1).slice(0, 3).forEach((tn, i) => FX.smoke(S, { x: tn.x + 30, y: tn.y - 60, depth: 0.55, amt: 0.22, size: 22, rise: 300, seed: 'ts' + i }));
  staticLayer(S, 1, (ctx, t) => {
    const mud = M.night ? '#3a3036' : M.warm ? '#8a6a48' : '#7c6650', g = ctx.createLinearGradient(0, 20, 0, 600); g.addColorStop(0, mix(mud, core.LOOK.haze || '#aaa', 0.15)); g.addColorStop(0.3, mud); g.addColorStop(1, darken(mud, 0.3)); ctx.fillStyle = g; ctx.fillRect(-BIG, 20, BIG * 2, 4000);
    texture(ctx, rect(-3000, 20, 6000, 1200), 0.6, 'brush', 0.7);
    const sky = core.LOOK.sky || ['#7fb6e6', '#d9ecf5'], Rp = RNG('puddle', o.seed || 0);
    for (let i = 0; i < 7; i++) { const x = Rp.r(-900, 900), y = Rp.r(60, 380), w = lerp(40, 140, (y - 60) / 320); ctx.save(); const pg = ctx.createLinearGradient(0, y - 8, 0, y + 8); pg.addColorStop(0, mix(sky[1], '#ffffff', 0.2)); pg.addColorStop(1, mix(sky[0], mud, 0.4)); ctx.fillStyle = pg; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.12, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    const Rs = RNG('campstones', o.seed || 0); for (let i = 0; i < 70; i++) { const y = 30 + Rs.f() ** 1.3 * 500, sz = lerp(1.5, 6, (y - 30) / 500) * Rs.r(0.5, 1.2); fp(ctx, ellipse(Rs.r(-1400, 1400), y, sz * 1.4, sz * 0.7), mix(mud, Rs.pick(['#6b6560', '#8d8578', '#5a5048']), 0.55), { ink: 0.2 }); }
    ctx.save(); ctx.strokeStyle = M.night ? '#2a3a3a' : '#7d8a3e'; ctx.lineCap = 'round'; ctx.lineWidth = 1.3; ctx.beginPath(); for (let i = 0; i < 30; i++) { const gx = Rs.f() < 0.5 ? Rs.r(-1400, -350) : Rs.r(350, 1400), gy = Rs.r(40, 320), hh = Rs.r(12, 30); for (let k = 0; k < 5; k++) { ctx.moveTo(gx + k * 1.8, gy); ctx.quadraticCurveTo(gx + k * 1.8 + Rs.r(-5, 5), gy - hh * 0.6, gx + k * 1.8 + Rs.r(-9, 9), gy - hh); } } ctx.stroke(); ctx.restore();
    ctx.save(); ctx.strokeStyle = rgba('#2a1c12', 0.35); ctx.lineWidth = 3; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 40, 30); ctx.quadraticCurveTo(s * 90, 200, s * 260, 900); ctx.stroke(); } ctx.restore();
    const items = o.items !== false ? [['barrel', -520, 70, 1], ['crate', -440, 90, 1, { label: 'FLOUR' }], ['sack', 470, 80, 1, { label: 'BEANS' }], ['shovel', 560, 90, 1, { rot: 12 }], ['bucket', 380, 120, 1], ['pickaxe', -620, 110, 1, { rot: -20 }]] : [];
    for (const [nm, x, y, s, extra] of items) if (x < clear[0] || x > clear[1]) put(ctx, nm, { x, y, scale: s, ...(extra || {}) }, t, S);
    if (o.sluice !== false) { const x0 = 220, y0 = 40; pp(ctx, poly([[x0, y0 - 30], [x0 + 260, y0 - 6], [x0 + 260, y0 + 10], [x0, y0 - 14]]), '#8a6040', { soft: 0, ink: 0.4 }); for (const lx of [x0 + 20, x0 + 230]) fp(ctx, rect(lx, y0 - 20 + (lx - x0) * 0.09, 5, 30), '#5a3e28', { ink: 0.3 }); }
  }, { live: (ctx, t) => { if (fire) put(ctx, 'campfire', { x: fire.x, y: fire.y, size: 0.9, lit: true }, t, S); } });
  if (fire) { FX.embers(S, { x: fire.x, y: fire.y - 20, w: 30, h: 160 }); FX.smoke(S, { x: fire.x, y: fire.y - 60, depth: 1.0, amt: 0.25, size: 26, rise: 380, wind: 70, seed: 'cfire' }); if (M.night || M.n === 'dusk') FX.light(S, { x: fire.x, y: fire.y - 30, r: 420, amt: 0.4, dark: M.night ? 0.55 : 0.25, post: true }); }
  if (o.fg !== false) staticLayer(S, 1.4, (ctx, t) => { put(ctx, 'barrel', { x: 420, y: 520, scale: 1.6 }, t, S); put(ctx, 'crate', { x: -470, y: 540, scale: 1.8 }, t, S); }, { layer: { blur: 7 } });
  return { ground: 70, fire: fire ? { x: fire.x, y: fire.y - 30 } : null, lane: clear, tents };
};

// ---------- STORE: a general store, shelves of goods, tools on the wall, a counter ----------
// o: look ('lamp' default), counter (true | { y, w } | false), prices (['EGGS  $1 EACH', ...] on a chalkboard), scale (true),
//    lantern (true)
// returns { counter: { x, y, top, left, right }, keeper: { x, y } (behind the counter), customer: { x, y } (in front: give
//   that character depth 1.002), lantern: { x, y } }
SETS.store = (S, o = {}) => {
  if (!o.look && S.lookName === 'day' && o.keepLook !== true) S.look('lamp');
  const M = moodOf(S, o), night = M.night, wall = night ? '#5a4232' : '#8e6c4c', R = RNG('store', o.seed || 0);
  const ct = o.counter === false ? null : { x: 0, y: 70, w: 520, h: 95, ...(typeof o.counter === 'object' ? o.counter : {}) };
  const lan = o.lantern === false ? null : { x: o.lanternX ?? 120, y: -215 };
  const back = staticLayer(S, o.depth ?? 0.94, (ctx, t) => {
    ctx.fillStyle = darken(wall, 0.55); ctx.fillRect(-BIG, -BIG, BIG * 2, BIG - 280);
    plankWall(ctx, -1600, 1600, -290, 0, wall, 'sw' + (o.seed || ''), 24); texture(ctx, rect(-1600, -290, 3200, 290), 0.35, 'brush', 0.9); occlude(ctx, -290, 0, 0.45);
    pp(ctx, rect(-1600, -300, 3200, 18), darken(wall, 0.3), { soft: 0, ink: 0.35 });
    floorBoards(ctx, { color: night ? '#4e3c2e' : '#7a5a3c', seed: 'sf', vy: -150 });
    // shelves of goods (left and centre)
    for (const [yy, kinds] of [[-100, ['tin', 'jar', 'tin', 'bottle']], [-155, ['jar', 'crock', 'bottle', 'tin']], [-210, ['crock', 'jar', 'plate', 'tin']]]) { shelfBoard(ctx, -620, 60, yy, WOOD.mid); shelfStock(ctx, -612, 52, yy, 'ss' + yy + (o.seed || ''), kinds); }
    // tools hanging on pegs (right)
    for (let i = 0; i < 4; i++) { const tx = 160 + i * 42; fp(ctx, rect(tx - 2, -262, 4, 5), WOOD.dark, { ink: 0.2 }); put(ctx, 'shovel', { x: tx, y: -128, scale: 0.98, rot: 180, len: 128 }, t, S); }
    for (let i = 0; i < 3; i++) { const tx = 345 + i * 70; fp(ctx, rect(tx - 2, -247, 4, 5), WOOD.dark, { ink: 0.2 }); put(ctx, 'pickaxe', { x: tx, y: -160, scale: 0.85, len: 90 }, t, S); }
    // gold pans hanging in a column (far right) and a stack on the floor
    for (let i = 0; i < 3; i++) put(ctx, 'goldpan', { x: 560, y: -170 + i * 48, d: 40, view: 'top', water: 0, flakes: 0, swirl: 0, glint: 0 }, t, S);
    // chalkboard price list
    if (o.prices !== false) { const bx = -330, by = -280, bw = 200, bh = 70; pp(ctx, rect(bx - 6, by - 6, bw + 12, bh + 12), WOOD.mid, { soft: 0, ink: 0.4 }); ctx.fillStyle = '#26302a'; ctx.fillRect(bx, by, bw, bh); const pr = o.prices || ['SHOVEL   $10', 'EGGS   $1 EACH', 'FLOUR   $40']; pr.slice(0, 4).forEach((s, i) => core.text(ctx, s, bx + bw / 2, by + (i + 0.7) * (bh / Math.max(3, pr.length)), { size: Math.min(15, bh / Math.max(3, pr.length) * 0.7), color: rgba('#f2efe6', 0.9), font: '"Ink Free", "Comic Sans MS", cursive', weight: 700, maxW: bw * 0.9 })); }
    // barrels and sacks along the wall
    put(ctx, 'barrel', { x: -540, y: 10, label: 'NAILS' }, t, S); put(ctx, 'barrel', { x: -470, y: 16, label: 'PORK' }, t, S); put(ctx, 'sack', { x: 380, y: 14, label: 'FLOUR' }, t, S); put(ctx, 'sack', { x: 430, y: 20, label: 'COFFEE', color: '#b89a74' }, t, S); put(ctx, 'crate', { x: 520, y: 18, label: 'TOOLS' }, t, S);
    if (o.extra) o.extra(ctx, t);
  }, { dof: 5, blur: o.blur });
  if (lan) S.layer(0.97, (ctx, t) => { line(ctx, [[lan.x, -300], [lan.x, lan.y - 30]], { k: 0.35 }); put(ctx, 'oillamp', { x: lan.x, y: lan.y + 20, lit: true, glowR: 90, seed: 'lan' }, t, S); });
  if (ct) staticLayer(S, o.counterDepth ?? 1.001, (ctx, t) => {
    const top = ct.y - ct.h, x0 = ct.x - ct.w / 2, x1 = ct.x + ct.w / 2;
    contact(ctx, ct.w * 1.1, 0.4, 0.06);
    pp(ctx, poly([[x0 + 8, top - 22], [x1 - 8, top - 22], [x1, top], [x0, top]]), lighten(WOOD.mid, 0.15), { soft: 0, shade: 0.15, ink: 0.45 }); grain(ctx, rect(x0, top - 22, ct.w, 22), WOOD.mid, 'ctop', 6, { vertical: false });
    const front = rect(x0, top, ct.w, ct.h); pp(ctx, front, WOOD.mid, { soft: 0, ink: 0.45 });
    ctx.save(); ctx.clip(front.p); ctx.strokeStyle = rgba(darken(WOOD.mid, 0.55), 0.55); ctx.lineWidth = inkW(ctx, 0.3); for (let x = x0 + 60; x < x1; x += 60) { ctx.strokeRect(x - 50, top + 16, 40, ct.h - 30); } ctx.restore();
    fp(ctx, rect(x0 - 4, top - 2, ct.w + 8, 7), darken(WOOD.mid, 0.1), { ink: 0.4 });
    fp(ctx, poly([[ct.x - 170, top - 12], [ct.x - 110, top - 12], [ct.x - 104, top - 4], [ct.x - 176, top - 4]]), '#7a2e24', { ink: 0.4 });
  }, { live: (ctx, t) => {
    const top = ct.y - ct.h;
    if (o.scale !== false) put(ctx, 'scale', { x: ct.x + 120, y: top - 10, load: 'gold', tilt: o.tilt ?? 0.25 * Math.sin(t * 1.2) }, t, S);
    put(ctx, 'coins', { x: ct.x - 30, y: top - 8, stacks: 2, count: 6 }, t, S);
    if (o.onCounter) o.onCounter(ctx, t, { x: ct.x, y: top - 10 });
  } });
  if (lan) FX.light(S, { x: lan.x, y: lan.y - 11, r: o.lightR ?? 480, amt: 0.42, dark: o.dark ?? (night ? 0.7 : 0.45), darkColor: '#0a0c1e', post: true });
  FX.dust(S, { area: [-400, -260, 400, 40], count: 26, light: lan ? { x: lan.x, y: lan.y, r: 300 } : null });
  return { counter: ct ? { x: ct.x, y: ct.y, top: ct.y - ct.h - 10, left: ct.x - ct.w / 2, right: ct.x + ct.w / 2 } : null, keeper: ct ? { x: ct.x - 60, y: ct.y - 40 } : { x: 0, y: 20 }, customer: ct ? { x: ct.x + 40, y: ct.y + 60 } : { x: 0, y: 60 }, lantern: lan ? { x: lan.x, y: lan.y - 11 } : null, back };
};

// ---------- STUDIO: a soft backdrop for close-ups ----------
// o: look, color ([top, bottom] override), bokeh (true), spot ({ x, y } glow behind the subject, default { x: 0, y: -150 })
// returns { spot }
SETS.studio = (S, o = {}) => {
  const M = moodOf(S, o), spot = { x: 0, y: -150, ...(o.spot || {}) };
  const pal = o.color || (M.night ? ['#0b1430', '#26345e'] : M.n === 'lamp' ? ['#1f1517', '#5a3e30'] : M.warm ? ['#7a3c2a', '#d98d54'] : M.n === 'fridge' ? ['#0d2240', '#3d6e98'] : ['#6f88a6', '#c9d6e0']);
  S.layer(o.depth ?? 0.3, (ctx) => { vgrad(ctx, -BIG, -700, BIG * 2, 900, pal); ctx.fillStyle = pal[0]; ctx.fillRect(-BIG, -BIG, BIG * 2, BIG - 698); ctx.fillStyle = pal[1]; ctx.fillRect(-BIG, 198, BIG * 2, BIG); glow(ctx, spot.x, spot.y, 420, mix(pal[1], '#ffffff', 0.4), 0.55, 'screen'); });
  if (o.bokeh !== false) FX.bokeh(S, { area: o.area, count: 14, colors: M.night ? ['#7aa2ff', '#c3d4ff', '#ffcf8a'] : M.warm ? ['#ffe0a0', '#ffc074', '#fff4d6'] : ['#ffffff', '#ffe9c8', '#d8e8ff'], amt: o.bokehAmt ?? 0.7, depth: 0.32, blur: 4 });
  return { spot };
};

// ---------- KITCHEN (modern): cabinets, a window over the sink, a fridge ----------
// o: look ('night' | 'morning' | 'day' | 'fridge'), window (x, -60), fridge (x, 230; false), fridgeOpen (0..1), table (true | { x, y, w } | false),
//    clutter (true: notes, a mug, a notebook on the table), door (false | { x, open }) with warm light spill at night
// returns { floorY: 0, table: { x, y, top }, window, fridge: { x, y }, counterTop: -92 }
SETS.kitchen = (S, o = {}) => {
  const M = moodOf(S, o), night = M.night, wall = night ? '#2f3c5e' : '#ece2cf', cab = night ? '#3b4a70' : '#f2ede4', top = night ? '#56607c' : '#cdbfa6', wx = o.window ?? -60, frx = o.fridge === false ? null : o.fridge ?? 240;
  const tb = o.table === false ? null : { x: -20, y: 70, w: 160, ...(typeof o.table === 'object' ? o.table : {}) }, open = o.fridgeOpen ?? (M.n === 'fridge' ? 1 : 0);
  const back = staticLayer(S, o.depth ?? 0.94, (ctx, t) => {
    ctx.fillStyle = lighten(wall, 0.05); ctx.fillRect(-BIG, -BIG, BIG * 2, BIG - 270); ctx.fillStyle = wall; ctx.fillRect(-BIG, -270, BIG * 2, 270);
    texture(ctx, rect(-1600, -600, 3200, 600), 0.25, 'brush', 1.2); occlude(ctx, -280, 0, night ? 0.5 : 0.25);
    // upper cabinets
    for (let x = -560; x < 460; x += 62) { if (Math.abs(x + 31 - wx) < 70) continue; if (frx != null && Math.abs(x + 31 - frx) < 60) continue; pp(ctx, rect(x, -250, 60, 85), cab, { soft: 0, shade: 0.2, ink: 0.35 }); fp(ctx, rect(x + 6, -244, 48, 73), lighten(cab, 0.04), { ink: 0.25 }); fp(ctx, rrect(x + (x % 124 ? 50 : 6), -180, 3, 12, 1.5), night ? '#8a94b0' : '#b9b2a6', { ink: 0.15 }); }
    // backsplash tiles
    ctx.save(); ctx.fillStyle = night ? '#35446a' : '#f6f2ea'; ctx.fillRect(-1600, -165, 3200, 73); ctx.strokeStyle = rgba(night ? '#22304e' : '#c9c0b0', 0.6); ctx.lineWidth = inkW(ctx, 0.2); ctx.beginPath(); for (let y = -165; y < -92; y += 12) { ctx.moveTo(-1600, y); ctx.lineTo(1600, y); } for (let x = -1600; x < 1600; x += 24) for (let y = -165, r = 0; y < -92; y += 12, r++) { ctx.moveTo(x + (r % 2) * 12, y); ctx.lineTo(x + (r % 2) * 12, y + 12); } ctx.stroke(); ctx.restore();
    if (wx != null) put(ctx, 'window', { x: wx, y: -100, w: 110, height: 120, frame: night ? '#4a5878' : '#ffffff', city: true, seed: 'kw' }, t, S);
    // lower cabinets + counter top
    for (let x = -600; x < 500; x += 62) { if (frx != null && Math.abs(x + 31 - frx) < 60) continue; pp(ctx, rect(x, -88, 60, 80), cab, { soft: 0, shade: 0.25, ink: 0.35 }); fp(ctx, rrect(x + 26, -78, 8, 3, 1.5), night ? '#8a94b0' : '#b9b2a6', { ink: 0.15 }); }
    fp(ctx, rect(-1600, -8, 3200, 8), darken(cab, 0.3), { ink: 0.2 });
    pp(ctx, rect(-620, -96, 1140, 8), top, { soft: 0, shade: 0.15, ink: 0.35 });
    if (wx != null) { fp(ctx, rect(wx - 34, -97, 68, 4), '#9aa2ae', { ink: 0.3 }); pp(ctx, custom((p) => { p.moveTo(wx - 2, -96); p.lineTo(wx - 2, -128); p.quadraticCurveTo(wx - 2, -136, wx + 10, -136); p.lineTo(wx + 14, -136); p.lineTo(wx + 14, -132); p.lineTo(wx + 10, -132); p.quadraticCurveTo(wx + 2, -132, wx + 2, -126); p.lineTo(wx + 2, -96); p.closePath(); }, [wx - 2, -136, wx + 14, -96]), '#c0c6ce', { gloss: 0.6 }); }
    put(ctx, 'plant', { x: wx != null ? wx + 85 : 100, y: -96, tall: 34, scale: 0.8, seed: 'kp' }, t, S);
    put(ctx, 'mug', { x: -320, y: -96, steam: false, band: night ? '#c94b3c' : '#2c3f7c' }, t, S);
    fp(ctx, rrect(-430, -128, 52, 32, 3), night ? '#2a2f3c' : '#3d424c', { ink: 0.35 }); fp(ctx, rect(-424, -122, 30, 20), night ? '#151a24' : '#20252e', { ink: 0.2 });
    floorBoards(ctx, { color: night ? '#3f3a44' : '#b58a5e', seed: 'kf', vy: -150, bw: 15 });
    if (o.door) put(ctx, 'door', { x: o.door.x ?? -480, y: 0, open: o.door.open ?? 0.6, color: night ? '#4a5878' : '#e8e1d4', spill: '#ffad55' }, t, S);
    if (o.extra) o.extra(ctx, t);
  }, { dof: 5, blur: o.blur });
  if (frx != null) staticLayer(S, 0.97, (ctx, t) => put(ctx, 'fridge', { x: frx, y: 0, open, color: night ? '#9aa6bc' : '#e3e8ec' }, t, S));
  if (tb) staticLayer(S, o.tableDepth ?? 1.001, (ctx, t) => {
    put(ctx, 'table', { x: tb.x, y: tb.y, w: tb.w, top: 30, wood: night ? '#6a5a50' : '#c9a57a' }, t, S);
    const ty = tb.y - 76 - 14;
    if (o.clutter !== false) { const Rr = RNG('clutter', o.seed || 0); for (let i = 0; i < 7; i++) put(ctx, 'sticky', { x: tb.x + Rr.r(-tb.w * 0.42, tb.w * 0.42), y: ty + Rr.r(-8, 8), flat: true, rot: Rr.r(-12, 12), seed: i, color: Rr.pick(['#f4df73', '#f6e58a', '#f0d35c']) }, t, S); put(ctx, 'notebook', { x: tb.x - 20, y: ty + 10, seed: 1 }, t, S); }
  }, { live: (ctx, t) => {
    const ty = tb.y - 76 - 14;
    if (o.clutter !== false) put(ctx, 'mug', { x: tb.x + 50, y: ty + 2 }, t, S);
    if (o.onTable) o.onTable(ctx, t, { x: tb.x, y: ty });
  } });
  if (open > 0 && frx != null) { FX.light(S, { x: frx, y: -100, r: 380, amt: 0.28 * open, dark: 0.6, color: '#bfe4ff', post: true }); FX.shafts(S, { x: frx, y: -120, angle: -50, w: 140, len: 380, amt: 0.1 * open, color: '#cfeaff', count: 4 }); }
  else if (night && o.door) FX.light(S, { x: o.door.x ?? -480, y: -90, r: 420, amt: 0.35, dark: 0.45, color: '#ffad55', post: true });
  else if (night) FX.light(S, { x: wx, y: -150, r: 480, amt: 0.1, dark: 0.4, color: '#9fbfff' });
  if (M.warm && wx != null) { FX.shafts(S, { x: wx, y: -160, angle: o.shaftAngle ?? 32, w: 100, len: 520, amt: 0.3 }); FX.dust(S, { area: [wx - 40, -220, wx + 330, 60], count: 34 }); }
  return { floorY: 0, table: tb ? { x: tb.x, y: tb.y, top: tb.y - 90, left: tb.x - tb.w / 2, right: tb.x + tb.w / 2 } : null, window: wx != null ? { x: wx, y: -160, w: 110, h: 120 } : null, fridge: frx != null ? { x: frx, y: 0 } : null, counterTop: -96, back };
};

// ---------- BEDROOM (modern): bed, nightstand with a phone and a lamp, window with curtains ----------
// o: look ('night' | 'morning'), bed ({ x, y } default { x: -40, y: 30 }), window (x, 170), phone ('alarm' | 'off' | ...), cover (true:
//    the blanket is also drawn in front of characters lying in the bed), art (true)
// returns { floorY: 0, bed: { x, y, pillow: { x, y } }, nightstand: { x, y, top }, phone: { x, y }, window }
SETS.bedroom = (S, o = {}) => {
  const M = moodOf(S, o), night = M.night, wall = night ? '#2b3456' : '#eadcc4', wx = o.window ?? 150, bd = { x: -40, y: 30, ...(o.bed || {}) }, ns = { x: bd.x + 140, y: bd.y - 10 };
  const back = staticLayer(S, o.depth ?? 0.94, (ctx, t) => {
    ctx.fillStyle = wall; ctx.fillRect(-BIG, -BIG, BIG * 2, BIG); texture(ctx, rect(-1600, -600, 3200, 600), 0.28, 'brush', 1.2); occlude(ctx, -300, 0, night ? 0.5 : 0.22);
    fp(ctx, rect(-1600, -14, 3200, 14), night ? '#3a4466' : '#f4efe6', { ink: 0.25 });
    if (wx != null) put(ctx, 'window', { x: wx, y: -90, w: 100, height: 130, frame: night ? '#4a5880' : '#fbf8f2', curtains: night ? '#3a4a78' : '#d9c6a2', city: true, seed: 'bw' }, t, S);
    if (o.art !== false) { const ax = bd.x - 10; pp(ctx, rect(ax - 46, -250, 92, 64), night ? '#2a2a34' : '#5a4636', { soft: 0, ink: 0.4 }); ctx.fillStyle = night ? '#3c5070' : '#9fb7c9'; ctx.fillRect(ax - 40, -244, 80, 52); ctx.fillStyle = night ? '#2a3a50' : '#6f8f6a'; ctx.beginPath(); ctx.moveTo(ax - 40, -200); ctx.lineTo(ax - 10, -226); ctx.lineTo(ax + 12, -208); ctx.lineTo(ax + 40, -230); ctx.lineTo(ax + 40, -192); ctx.lineTo(ax - 40, -192); ctx.fill(); }
    floorBoards(ctx, { color: night ? '#3c3846' : '#b98d62', seed: 'bf', vy: -150, bw: 15 });
    if (o.extra) o.extra(ctx, t);
  }, { dof: 5, blur: o.blur });
  staticLayer(S, 0.995, (ctx, t) => {
    put(ctx, 'bed', { x: bd.x, y: bd.y, blanket: night ? '#3f4b6a' : '#6d7f56', sheet: night ? '#9aa6c4' : '#efe9de', headboard: night ? '#4a3c44' : WOOD.mid, messy: true }, t, S);
    pp(ctx, rect(ns.x - 26, ns.y - 58, 52, 58), night ? '#4a3c44' : WOOD.mid, { soft: 0, ink: 0.4 }); fp(ctx, rect(ns.x - 22, ns.y - 50, 44, 18), darken(night ? '#4a3c44' : WOOD.mid, 0.1), { ink: 0.3 }); pp(ctx, poly([[ns.x - 26, ns.y - 58], [ns.x + 26, ns.y - 58], [ns.x + 22, ns.y - 66], [ns.x - 22, ns.y - 66]]), lighten(night ? '#4a3c44' : WOOD.mid, 0.1), { soft: 0, ink: 0.35 });
    // bedside lamp
    const lx = ns.x + 12, ly = ns.y - 62; pp(ctx, rect(lx - 2, ly - 22, 4, 22), METAL.brass, { soft: 0 }); pp(ctx, poly([[lx - 12, ly - 22], [lx + 12, ly - 22], [lx + 8, ly - 40], [lx - 8, ly - 40]]), night && o.lampOn ? '#ffe2b0' : '#efe3cc', { soft: 0, shade: 0.2 });
    if (night && o.lampOn) glow(ctx, lx, ly - 30, 140, '#ffbe6e', 0.5);
  }, { live: (ctx, t) => put(ctx, 'phone', { x: ns.x - 8, y: ns.y - 60, flat: true, screen: o.phone || (M.dawn ? 'alarm' : 'off'), time: o.time || '7:00' }, t, S) });
  if (o.cover) S.layer(1.001, (ctx, t) => { ctx.save(); ctx.beginPath(); ctx.rect(bd.x - 50, -400, 400, 800); ctx.clip(); put(ctx, 'bed', { x: bd.x, y: bd.y, blanket: night ? '#3f4b6a' : '#6d7f56', sheet: 'rgba(0,0,0,0)', messy: true }, t, S); ctx.restore(); });
  if (M.warm && wx != null) { FX.shafts(S, { x: wx, y: -160, angle: o.shaftAngle ?? -34, w: 100, len: 520, amt: 0.32 }); FX.dust(S, { area: [wx - 300, -220, wx + 40, 60], count: 34 }); }
  if (night) FX.light(S, o.lampOn ? { x: ns.x + 12, y: ns.y - 92, r: 360, amt: 0.4, dark: 0.55, post: true } : { x: wx ?? 0, y: -160, r: 460, amt: 0.1, dark: 0.45, color: '#9fbfff' });
  if (M.dawn && (o.phone || 'alarm') === 'alarm') FX.glints(S, { pts: [[ns.x - 8, ns.y - 64]], size: 6, rate: 2.4, color: '#b6ffd2', amt: 0.5 });
  return { floorY: 0, bed: { x: bd.x, y: bd.y, pillow: { x: bd.x - 72, y: bd.y - 58 } }, nightstand: { x: ns.x, y: ns.y, top: ns.y - 60 }, phone: { x: ns.x - 8, y: ns.y - 60 }, window: wx != null ? { x: wx, y: -155, w: 100, h: 130 } : null, back };
};
