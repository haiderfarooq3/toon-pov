// toon-pov effects: light, weather and transitions. FX[name](S, o) registers its own layer(s) and returns a handle
// (change handle fields in S.every to animate: h.amt, h.hidden, h.x ...). World effects use world units (cm, y down)
// at a parallax depth; screen effects (rain, snow, speed, flash, flare) are drawn in pixels over the whole frame.
// Times (at, from, until) take seconds into the shot or a spoken word, like S.callout.
// Glowing practicals pass { post: true } to their layers: if the runtime draws post layers after the colour grade,
// lamps and fires keep their full warmth at night; otherwise the flag is ignored and they are drawn as usual.
import * as core from './core.js';
import { sparkle, twinkle, wisps } from './props.js';
const { glow, RNG, noise1, clamp, lerp, mix, rgba, DEG, EASE } = core;

// world point -> output pixel for a layer at depth d (same maths as the runtime's layer transform)
export function toScreen(S, t, x, y, d = 1) {
  const c = S.cam.get(t), c0 = S.cam0 || S.cam.get(0);
  const s0 = S.H / c0.h, s = S.H / c.h, sd = s0 * Math.pow(s / s0, d);
  const cx = c0.x + (c.x - c0.x) * d, cy = c0.y + (c.y - c0.y) * d;
  let px = (x - cx) * sd, py = (y - cy) * sd;
  if (c.rot) { const a = c.rot * DEG * Math.min(1, d), ca = Math.cos(a), sa = Math.sin(a); [px, py] = [px * ca - py * sa, px * sa + py * ca]; }
  return [S.W / 2 + px, S.H / 2 + py, sd];
}
const tt = (S, v, d) => (typeof v === 'string' ? S.at(v) : v ?? d);
const ref = (S) => Math.min(S.W, S.H) / 1080;

export const FX = {};

// light: a practical's pool of light. Darkens the frame away from (x, y) (dark 0..1, darkColor) and warms it near it.
// Put it in front of the characters (default depth 1.01) so faces near the lamp get the warm light too.
FX.light = (S, o = {}) => {
  const h = { x: o.x ?? 0, y: o.y ?? -100, r: o.r ?? 320, amt: o.amt ?? 0.42, dark: o.dark ?? 0.5, color: o.color || '#ffb45c', darkColor: o.darkColor || '#0b1233', flicker: o.flicker ?? 1, hidden: false };
  S.layer(o.depth ?? 1.01, (ctx, t) => {
    if (h.hidden) return;
    const f = 1 + noise1(t * 6, 'lf' + o.seed) * 0.05 * h.flicker, r = h.r * f;
    ctx.save();
    if (h.dark > 0) { ctx.globalCompositeOperation = 'multiply'; const g = ctx.createRadialGradient(h.x, h.y, r * 0.1, h.x, h.y, r * 1.15); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, mix('#ffffff', h.darkColor, h.dark * 0.45)); g.addColorStop(1, mix('#ffffff', h.darkColor, h.dark)); ctx.fillStyle = g; ctx.fillRect(h.x - 30000, h.y - 30000, 60000, 60000); }
    if (h.amt > 0) { ctx.globalCompositeOperation = 'screen'; const g2 = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, r * 0.8); g2.addColorStop(0, rgba(h.color, h.amt)); g2.addColorStop(0.45, rgba(h.color, h.amt * 0.38)); g2.addColorStop(1, rgba(h.color, 0)); ctx.fillStyle = g2; ctx.fillRect(h.x - r, h.y - r, 2 * r, 2 * r); }
    ctx.restore();
  }, { post: o.post });
  return h;
};

// shafts: god rays from a window or a gap. (x, y) = source, angle (deg, 0 = straight down, + leans toward +x),
// w (width at the source), len, spread (how much they widen), count, color, amt, blur (default 3)
FX.shafts = (S, o = {}) => {
  const h = { x: o.x ?? -100, y: o.y ?? -180, angle: o.angle ?? 30, len: o.len ?? 520, w: o.w ?? 90, spread: o.spread ?? 0.7, n: o.count ?? 5, color: o.color || '#ffe0a0', amt: o.amt ?? 0.3, hidden: false };
  const R = RNG('shafts', o.seed || 0), rays = Array.from({ length: h.n }, (_, i) => ({ u: (i + 0.5) / h.n - 0.5 + R.r(-0.08, 0.08), ww: R.r(0.45, 1.1), ph: R.r(0, 9) }));
  S.layer(o.depth ?? 1.02, (ctx, t) => {
    if (h.hidden || h.amt <= 0) return;
    ctx.save(); ctx.globalCompositeOperation = o.blend || 'screen'; ctx.translate(h.x, h.y); ctx.rotate(-h.angle * DEG);
    for (const r of rays) {
      const x0 = r.u * h.w, ww = (h.w / h.n) * r.ww, a = h.amt * (0.55 + 0.45 * noise1(t * 0.5 + r.ph, 'shaft')), x1 = x0 * (1 + h.spread), w1 = ww * (1 + h.spread);
      const g = ctx.createLinearGradient(0, 0, 0, h.len); g.addColorStop(0, rgba(h.color, a)); g.addColorStop(0.55, rgba(h.color, a * 0.45)); g.addColorStop(1, rgba(h.color, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0 - ww / 2, 0); ctx.lineTo(x0 + ww / 2, 0); ctx.lineTo(x1 + w1 / 2, h.len); ctx.lineTo(x1 - w1 / 2, h.len); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }, { blur: o.blur ?? 3, post: o.post });
  return h;
};

// dust: motes drifting in the light. area [x0, y0, x1, y1] (world), count, size (cm), color, amt,
// light: { x, y, r } shows motes only inside that pool (a sunbeam or a lamp)
FX.dust = (S, o = {}) => {
  const A = o.area || [-200, -260, 200, 0], n = o.count ?? 45, col = o.color || '#fff0c8', R = RNG('dust', o.seed || 0);
  const ps = Array.from({ length: n }, () => ({ x: R.f(), y: R.f(), s: R.r(0.35, 1) * (o.size ?? 1.1), sp: R.r(0.5, 1.5), ph: R.r(0, 50) }));
  const h = { amt: o.amt ?? 0.85, hidden: false };
  S.layer(o.depth ?? 1.03, (ctx, t) => {
    if (h.hidden) return;
    const w = A[2] - A[0], hh = A[3] - A[1]; ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (const p of ps) {
      const x = A[0] + ((p.x * w + noise1(t * 0.3 * p.sp + p.ph, 'dx') * 25 + t * 3 * p.sp) % w + w) % w, y = A[1] + ((p.y * hh - t * 5 * p.sp + noise1(t * 0.4 + p.ph, 'dy') * 12) % hh + hh) % hh;
      let a = h.amt * (0.35 + 0.65 * (0.5 + 0.5 * noise1(t * 1.3 + p.ph, 'da')));
      if (o.light) { const d = Math.hypot(x - o.light.x, y - o.light.y) / o.light.r; a *= clamp(1 - d); }
      if (a < 0.02) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, p.s * 2.2); g.addColorStop(0, rgba(col, a)); g.addColorStop(0.35, rgba(col, a * 0.5)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(x - p.s * 2.2, y - p.s * 2.2, p.s * 4.4, p.s * 4.4);
    }
    ctx.restore();
  }, { post: o.post });
  return h;
};

// rain: screen-space streaks. count, angle (deg), speed, amt, color, len (fraction of the frame height)
FX.rain = (S, o = {}) => {
  const n = o.count ?? 240, ang = (o.angle ?? 14) * DEG, sp = o.speed ?? 1.9, col = o.color || '#cfdcf0', len = o.len ?? 0.055, R = RNG('rain', o.seed || 0);
  const drops = Array.from({ length: n }, () => ({ x: R.f(), y: R.f(), z: R.r(0.35, 1) }));
  const h = { amt: o.amt ?? 0.5, hidden: false };
  S.layer(o.depth ?? 5, (ctx, t) => {
    if (h.hidden || h.amt <= 0) return;
    const W = S.W, H = S.H, tn = Math.tan(ang), px = ref(S); ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = col;
    for (let b = 0; b < 3; b++) { // three depth buckets, one path each (fast)
      const z0 = 0.35 + b * 0.2167, z1 = z0 + 0.2167, zm = (z0 + z1) / 2; ctx.globalAlpha = h.amt * zm; ctx.lineWidth = (0.8 + 1.8 * zm) * px; ctx.beginPath();
      for (const d of drops) { if (d.z < z0 || d.z >= z1 + (b === 2 ? 1 : 0)) continue; const y = (((d.y + t * sp * (0.6 + d.z * 0.6)) % 1) * (H + 300)) - 150, x = ((((d.x * (W + 600) + y * tn) % (W + 600)) + W + 600) % (W + 600)) - 300, l = len * H * d.z; ctx.moveTo(x, y); ctx.lineTo(x - Math.sin(ang) * l, y - Math.cos(ang) * l); }
      ctx.stroke();
    }
    ctx.restore();
  }, { screen: true });
  return h;
};

// snow: screen-space flakes drifting down. count, speed, size, amt, color
FX.snow = (S, o = {}) => {
  const n = o.count ?? 140, sp = o.speed ?? 0.12, col = o.color || '#ffffff', R = RNG('snow', o.seed || 0);
  const fl = Array.from({ length: n }, () => ({ x: R.f(), y: R.f(), z: R.r(0.3, 1), ph: R.r(0, 9) }));
  const h = { amt: o.amt ?? 0.85, hidden: false };
  S.layer(o.depth ?? 5, (ctx, t) => {
    if (h.hidden) return;
    const W = S.W, H = S.H, px = ref(S); ctx.save(); ctx.fillStyle = col;
    for (const f of fl) { const y = (((f.y + t * sp * (0.5 + f.z)) % 1) * (H + 60)) - 30, x = (((f.x * W + Math.sin(t * 0.8 + f.ph) * 30 * f.z * px) % W) + W) % W, r = (2 + 5 * f.z) * px * (o.size ?? 1); ctx.globalAlpha = h.amt * (0.4 + 0.6 * f.z); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }, { screen: true });
  return h;
};

// glints: sparkles at points ([[x, y], ...]) or scattered in an area [x0, y0, x1, y1]. size (cm), rate, color, amt
FX.glints = (S, o = {}) => {
  const R = RNG('glints', o.seed || 0), pts = o.pts || Array.from({ length: o.count ?? 8 }, () => [lerp(o.area[0], o.area[2], R.f()), lerp(o.area[1], o.area[3], R.f())]);
  const h = { amt: o.amt ?? 1, hidden: false };
  S.layer(o.depth ?? 1.02, (ctx, t) => { if (h.hidden) return; pts.forEach(([x, y], i) => sparkle(ctx, x, y, o.size ?? 4, h.amt * (o.steady ? 1 : twinkle(t, 'gl' + i + (o.seed || ''), o.rate ?? 1.2)), o.color || '#fff4c2')); }, { post: o.post });
  return h;
};

// speed: motion streaks for running, a whoosh or a fast push. dir 'h' (left to right lines) | 'radial' (zoom burst),
// count, amt, color, from / until (local time or word)
FX.speed = (S, o = {}) => {
  const n = o.count ?? 26, R = RNG('speed', o.seed || 0), lines = Array.from({ length: n }, () => ({ y: R.f(), a: R.f() * Math.PI * 2, l: R.r(0.15, 0.45), sp: R.r(0.8, 1.6), ph: R.f(), w: R.r(0.5, 1) }));
  const h = { amt: o.amt ?? 0.55, hidden: false };
  S.layer(o.depth ?? 4, (ctx, t) => {
    if (h.hidden) return;
    const t0 = tt(S, o.from, 0), t1 = tt(S, o.until, S.dur), k = core.bump(t, t0, t1, 0.15) * h.amt; if (k <= 0.01) return;
    const W = S.W, H = S.H, px = ref(S); ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = o.color || '#ffffff';
    for (const L of lines) {
      const ph = (L.ph + t * L.sp * (o.speed ?? 1.6)) % 1;
      if (o.dir === 'radial') { const r0 = (0.25 + ph * 0.6) * Math.hypot(W, H) * 0.5, r1 = r0 + L.l * H * 0.35; ctx.globalAlpha = k * Math.sin(ph * Math.PI); ctx.lineWidth = (2 + 4 * L.w) * px; ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(L.a) * r0, H / 2 + Math.sin(L.a) * r0); ctx.lineTo(W / 2 + Math.cos(L.a) * r1, H / 2 + Math.sin(L.a) * r1); ctx.stroke(); }
      else { const len = L.l * W, x = (o.reverse ? ph : 1 - ph) * (W + len * 2) - len, y = L.y * H; ctx.globalAlpha = k * (0.3 + 0.7 * L.w) * Math.sin(ph * Math.PI); ctx.lineWidth = (1.5 + 5 * L.w) * px; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke(); }
    }
    ctx.restore();
  }, { screen: true });
  return h;
};

// fog: a soft haze band at world height y (thickness h). color (default: the look's haze), amt, drift (cm/s), depth
FX.fog = (S, o = {}) => {
  const R = RNG('fog', o.seed || 0), blobs = Array.from({ length: o.count ?? 7 }, () => ({ x: R.r(-1, 1), y: R.r(-0.5, 0.5), r: R.r(0.6, 1.2), ph: R.r(0, 9) }));
  const h = { y: o.y ?? -40, h: o.h ?? 120, amt: o.amt ?? 0.4, hidden: false };
  S.layer(o.depth ?? 0.95, (ctx, t) => {
    if (h.hidden || h.amt <= 0) return;
    const col = o.color || core.LOOK.haze || '#cfd8e0', span = o.span ?? 3000; ctx.save();
    const g = ctx.createLinearGradient(0, h.y - h.h, 0, h.y + h.h); g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.5, rgba(col, h.amt * 0.7)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(-span, h.y - h.h, span * 2, h.h * 2);
    for (const b of blobs) { const x = ((b.x * span + t * (o.drift ?? 12) + span) % (span * 2)) - span, y = h.y + b.y * h.h, r = b.r * h.h * 1.6; const gg = ctx.createRadialGradient(x, y, 0, x, y, r); gg.addColorStop(0, rgba(col, h.amt * 0.5)); gg.addColorStop(1, rgba(col, 0)); ctx.fillStyle = gg; ctx.save(); ctx.translate(x, y); ctx.scale(2.6, 1); ctx.translate(-x, -y); ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); }
    ctx.restore();
  }, { blur: o.blur, post: o.post });
  return h;
};

// lightning: strikes at the given times or words (at: [..]). A jagged bolt in the sky (world, depth 0.15)
// and a flash over the whole frame. h.k(t) = flash strength now (0..1), handy to light other things.
FX.lightning = (S, o = {}) => {
  const ats = [].concat(o.at ?? [0.4]).map((v) => tt(S, v, 0)), dur = o.dur ?? 0.45, col = o.color || '#dfe9ff';
  const prof = (u) => (u < 0 || u > dur ? 0 : u < 0.06 ? u / 0.06 : u < 0.1 ? 0.45 : u < 0.14 ? 1 : Math.exp(-(u - 0.14) * 9));
  const h = { amt: o.amt ?? 0.75, hidden: false, k: (t) => Math.max(0, ...ats.map((a) => prof(t - a))) };
  if (o.bolt !== false) S.layer(o.boltDepth ?? 0.15, (ctx, t) => {
    if (h.hidden) return;
    ats.forEach((a, i) => { const k = prof(t - a); if (k <= 0.05) return; const R = RNG('bolt', o.seed || 0, i), c0 = S.cam0 || S.cam.get(0), x0 = (o.x ?? c0.x + c0.h * S.W / S.H * 0.25) + R.r(-60, 60), y0 = o.y0 ?? -900, y1 = o.y1 ?? -100, pts = [[x0, y0]]; let x = x0; for (let s = 1; s <= 12; s++) { x += R.r(-40, 40); pts.push([x, lerp(y0, y1, s / 12)]); }
      ctx.save(); ctx.globalAlpha = k; ctx.lineJoin = 'round'; glow(ctx, x0, (y0 + y1) / 2, Math.abs(y1 - y0) * 0.6, col, 0.35 * k); ctx.strokeStyle = rgba(col, 0.6); ctx.lineWidth = 14; ctx.beginPath(); pts.forEach(([px, py], j) => (j ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore(); });
  });
  S.layer(o.depth ?? 6, (ctx, t) => { if (h.hidden) return; const k = h.k(t) * h.amt; if (k <= 0.01) return; ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = rgba(col, clamp(k)); ctx.fillRect(0, 0, S.W, S.H); ctx.restore(); }, { screen: true });
  return h;
};

// steam: wispy ribbons rising from (x, y): w (cm), h (cm), n, amt, color, speed
FX.steam = (S, o = {}) => {
  const h = { x: o.x ?? 0, y: o.y ?? -80, amt: o.amt ?? 0.3, hidden: false };
  S.layer(o.depth ?? 1.02, (ctx, t) => { if (!h.hidden) wisps(ctx, h.x, h.y, o.w ?? 8, o.h ?? 40, t, { n: o.n ?? 3, amt: h.amt, color: o.color, speed: o.speed }); }, { blur: o.blur });
  return h;
};
// smoke: a soft column of puffs (chimneys, campfires, a ship's galley). (x, y) = source, rise (cm), size, color, amt, wind (cm/s)
FX.smoke = (S, o = {}) => {
  const n = o.count ?? 9, h = { x: o.x ?? 0, y: o.y ?? -100, amt: o.amt ?? 0.35, hidden: false };
  S.layer(o.depth ?? 0.9, (ctx, t) => {
    if (h.hidden) return;
    const col = o.color || '#c9c4bd', rise = o.rise ?? 400, sz = o.size ?? 30; ctx.save();
    for (let i = 0; i < n; i++) { const ph = ((t * (o.speed ?? 0.12)) + i / n) % 1, x = h.x + ph * (o.wind ?? 60) + noise1(ph * 3 + i, 'sm' + (o.seed || '')) * sz * 0.6, y = h.y - ph * rise, r = sz * (0.4 + ph * 1.6), a = h.amt * Math.sin(Math.PI * Math.min(1, ph * 1.4)) * (1 - ph * 0.5);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(0.6, rgba(col, a * 0.5)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    ctx.restore();
  }, { blur: o.blur });
  return h;
};
// embers: sparks rising from (x, y) over width w. count, h (rise), color
FX.embers = (S, o = {}) => {
  const n = o.count ?? 14, R = RNG('embers', o.seed || 0), es = Array.from({ length: n }, () => ({ dx: R.r(-0.5, 0.5), sp: R.r(0.35, 0.8), ph: R.f(), s: R.r(0.6, 1.2) }));
  const h = { x: o.x ?? 0, y: o.y ?? -20, amt: o.amt ?? 1, hidden: false };
  S.layer(o.depth ?? 1.02, (ctx, t) => { if (h.hidden) return; for (const [i, e] of es.entries()) { const ph = (t * e.sp + e.ph) % 1; sparkle(ctx, h.x + e.dx * (o.w ?? 40) + Math.sin(ph * 7 + i) * 8, h.y - ph * (o.h ?? 140), (o.size ?? 1.8) * e.s, h.amt * (1 - ph) * (0.5 + 0.5 * Math.sin(t * 13 + i)), o.color || '#ffbf66'); } }, { post: o.post });
  return h;
};
// flare: a lens flare on a bright light at world (x, y) (depth = the light's layer depth): glow, a soft horizontal streak
// and a few ghosts toward the frame centre. color, amt, size (1 = default)
FX.flare = (S, o = {}) => {
  const h = { x: o.x ?? 0, y: o.y ?? -200, amt: o.amt ?? 0.6, hidden: false };
  S.layer(o.layerDepth ?? 7, (ctx, t) => {
    if (h.hidden || h.amt <= 0) return;
    const [px, py] = toScreen(S, t, h.x, h.y, o.depth ?? 1), W = S.W, H = S.H, s = (o.size ?? 1) * Math.min(W, H), col = o.color || '#ffd9a0', a = h.amt * (1 + noise1(t * 3, 'fl') * 0.06);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    glow(ctx, px, py, s * 0.35, col, 0.55 * a, 'screen');
    ctx.save(); ctx.translate(px, py); ctx.scale(1, 0.035); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.9); g.addColorStop(0, rgba('#ffffff', 0.7 * a)); g.addColorStop(0.3, rgba(col, 0.3 * a)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(-s * 0.9, -s * 0.9, s * 1.8, s * 1.8); ctx.restore();
    const vx = W / 2 - px, vy = H / 2 - py;
    for (const [k, r, c] of [[0.6, 0.05, '#9fd0ff'], [1.15, 0.03, '#ffc38a'], [1.5, 0.08, '#b6ffcf'], [1.9, 0.04, '#ffd0f0']]) { const gx = px + vx * k * 1.0, gy = py + vy * k; const gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, s * r); gg.addColorStop(0, rgba(c, 0.16 * a)); gg.addColorStop(0.8, rgba(c, 0.08 * a)); gg.addColorStop(1, rgba(c, 0)); ctx.fillStyle = gg; ctx.fillRect(gx - s * r, gy - s * r, s * r * 2, s * r * 2); }
    ctx.restore();
  }, { screen: true, post: o.post });
  return h;
};
// flash: a quick full-frame flash for cuts and reveals. at (time or word), dur (0.3), color, amt
FX.flash = (S, o = {}) => {
  const h = { amt: o.amt ?? 0.9, hidden: false }, at = tt(S, o.at, 0), dur = o.dur ?? 0.3;
  S.layer(o.depth ?? 8, (ctx, t) => { if (h.hidden) return; const u = t - at; if (u < -0.04 || u > dur) return; const k = (u < 0 ? (u + 0.04) / 0.04 : Math.exp(-u * 7 / dur)) * h.amt; ctx.save(); ctx.fillStyle = rgba(o.color || '#ffffff', clamp(k)); ctx.fillRect(0, 0, S.W, S.H); ctx.restore(); }, { screen: true });
  return h;
};
// bokeh: soft out-of-focus light circles (close-up backgrounds). area [x0, y0, x1, y1], count, size (cm), colors, amt
FX.bokeh = (S, o = {}) => {
  const R = RNG('bokeh', o.seed || 0), cols = o.colors || ['#ffd28a', '#ffb36b', '#fff1c9'];
  const bs = Array.from({ length: o.count ?? 18 }, () => ({ x: R.f(), y: R.f(), r: R.r(0.5, 1.2), c: R.pick(cols), ph: R.r(0, 9) })); let A = null;
  const h = { amt: o.amt ?? 0.5, hidden: false };
  S.layer(o.depth ?? 0.5, (ctx, t) => {
    if (h.hidden) return; if (!A) { if (o.area) A = o.area; else { const c0 = S.cam0 || S.cam.get(0), hw = c0.h * S.W / S.H * 0.75, hh = c0.h * 0.75; A = [c0.x - hw, c0.y - hh, c0.x + hw, c0.y + hh]; } } ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (const b of bs) { const x = lerp(A[0], A[2], b.x) + noise1(t * 0.2 + b.ph, 'bx') * 10, y = lerp(A[1], A[3], b.y), a = h.amt * (0.55 + 0.45 * noise1(t * 0.5 + b.ph, 'ba')); const r = b.r * (o.size ?? (A[2] - A[0]) * 0.09); const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r); g.addColorStop(0, rgba(b.c, a * 0.55)); g.addColorStop(0.85, rgba(b.c, a * 0.75)); g.addColorStop(1, rgba(b.c, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }, { blur: o.blur ?? 6 });
  return h;
};
