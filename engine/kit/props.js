// toon-pov props: things that sit in a set or in a hand. PROPS[name](ctx, o, t, S) draws with its origin at the
// bottom centre (where it rests on the floor or a table), in cm at real-world size, y down.
// S.prop(name, { x, y, scale, rot, flip, depth, blur, ...options }) puts one in its own layer and returns a handle
// (change handle fields in S.every to animate). Sets draw props inside their own layers with put(ctx, name, o, t, S).
// Option names x, y, scale, rot, flip, alpha, hidden, depth and blur belong to the wrapper, so props use w / height.
import * as core from './core.js';
const { paint, flat, line, glow, ellipse, circle, rect, rrect, poly, curve, capsule, blob, custom, RNG, noise1, clamp, lerp, mix, darken, lighten, rgba, LIGHT, inkW, DEG } = core;

export const SERIF = 'Georgia, "Times New Roman", Times, serif';
export const WOOD = { light: '#b5824f', mid: '#8c5b35', dark: '#5f3c23', pine: '#c79c66', grey: '#857a6c', red: '#8a4a32' };
export const METAL = { iron: '#5d636b', steel: '#9aa3ad', brass: '#c99d45', tin: '#b9bec4', copper: '#b8693a' };
export const GOLD = '#f0bd45';

// ---------- finishes ----------
// pp: the prop finish (soft cel shade, dark ink tinted by the fill)
export const pp = (ctx, sh, fill, o = {}) => paint(ctx, sh, { fill, soft: 0.25, ink: 0.55, inkColor: mix(fill, LIGHT.ink, 0.72), ...o });
// fp: fast finish for many small or far things: one gradient along the light + thin tinted ink, no cel pass
export function fp(ctx, sh, fill, o = {}) {
  const L = LIGHT, R = Math.max(sh.w, sh.h) / 2, cx = sh.cx, cy = sh.cy;
  const g = ctx.createLinearGradient(cx + L.dx * R, cy + L.dy * R, cx - L.dx * R, cy - L.dy * R);
  g.addColorStop(0, mix(fill, core.screen(fill, L.key), clamp((o.key ?? L.keyAmt) * 2.2)));
  g.addColorStop(0.5, fill);
  g.addColorStop(1, mix(fill, core.multiply(fill, L.shadow), o.shade ?? 0.5));
  ctx.save(); if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  ctx.fillStyle = g; ctx.fill(sh.p);
  const ink = o.ink ?? 0.35;
  if (ink > 0) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = inkW(ctx, ink); ctx.strokeStyle = o.inkColor || mix(fill, L.ink, 0.6); ctx.stroke(sh.p); }
  ctx.restore(); return sh;
}
// wood grain: a few seeded curves clipped to a shape
export function grain(ctx, sh, color, seed = 0, n = 4, o = {}) {
  ctx.save(); ctx.clip(sh.p); const R = RNG('grain', seed), vert = o.vertical ?? sh.h > sh.w;
  ctx.lineCap = 'round'; ctx.strokeStyle = rgba(darken(color, 0.4), o.a ?? 0.32);
  ctx.lineWidth = o.width ?? Math.max(0.25, Math.min(sh.w, sh.h) * 0.035);
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    if (vert) { const x = sh.x0 + sh.w * R.r(0.12, 0.88), d = sh.w * 0.08; ctx.moveTo(x, sh.y0); ctx.bezierCurveTo(x + R.r(-1, 1) * d, sh.y0 + sh.h * 0.33, x + R.r(-1, 1) * d, sh.y0 + sh.h * 0.66, x + R.r(-1, 1) * d * 0.5, sh.y1); }
    else { const y = sh.y0 + sh.h * R.r(0.15, 0.85), d = sh.h * 0.12; ctx.moveTo(sh.x0, y); ctx.bezierCurveTo(sh.x0 + sh.w * 0.33, y + R.r(-1, 1) * d, sh.x0 + sh.w * 0.66, y + R.r(-1, 1) * d, sh.x1, y + R.r(-1, 1) * d * 0.5); }
    ctx.stroke();
  }
  ctx.restore();
}
// a 4-point star glint with a soft halo (additive)
export function sparkle(ctx, x, y, r, a = 1, color = '#fff4c2') {
  if (a <= 0.02) return;
  ctx.save(); ctx.globalAlpha *= clamp(a);
  glow(ctx, x, y, r * 1.4, color, 0.45);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = color;
  const k = 0.13;
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x, y - r * k); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * k); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * k, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * k, y); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// twinkle: 0..1 pulse that is mostly 0 with short bright peaks (seeded per glint)
export const twinkle = (t, seed, rate = 1.4) => clamp((noise1(t * rate * 3, seed) - 0.25) * 1.6) ** 2;
// a flame (teardrop that flickers) with its own hot glow. (x, y) = base of the flame.
function flameShape(x, y, w, h, sway) {
  return custom((p) => { p.moveTo(x + sway, y - h); p.bezierCurveTo(x + w * 0.62, y - h * 0.42, x + w * 0.62, y, x, y); p.bezierCurveTo(x - w * 0.62, y, x - w * 0.62, y - h * 0.42, x + sway, y - h); p.closePath(); }, [x - w * 0.62, y - h, x + w * 0.62, y]);
}
export function flame(ctx, x, y, w, h, t, seed = 0, o = {}) {
  const amt = o.flicker ?? 1, f = 1 + noise1(t * 9, seed) * 0.14 * amt + noise1(t * 23, seed + 'b') * 0.05 * amt, sway = noise1(t * 4.5, seed + 'w') * w * 0.3 * amt, H = h * f;
  if (o.glow !== false) glow(ctx, x, y - H * 0.45, H * (o.glowR ?? 2.4), o.glowColor || '#ffad4d', 0.5 * (o.glowA ?? 1));
  const outer = flameShape(x, y, w, H, sway), inner = flameShape(x, y - H * 0.03, w * 0.52, H * 0.58, sway * 0.55);
  ctx.save();
  const g = ctx.createLinearGradient(0, y, 0, y - H); g.addColorStop(0, o.base || '#ff7a1f'); g.addColorStop(0.45, '#ffb43c'); g.addColorStop(1, 'rgba(255,214,120,0.85)');
  ctx.fillStyle = g; ctx.fill(outer.p);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,246,214,0.9)'; ctx.fill(inner.p);
  ctx.restore();
}
// steam / smoke wisps rising from (x, y): n ribbons, height h, width w
export function wisps(ctx, x, y, w, h, t, o = {}) {
  const n = o.n ?? 3, col = o.color || '#ffffff', a = o.amt ?? 0.35;
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const ph = (t * (o.speed ?? 0.35) + i / n) % 1, yy = y - ph * h, fade = Math.sin(ph * Math.PI);
    const pts = []; for (let s = 0; s <= 6; s++) { const k = s / 6; pts.push([x + (i - (n - 1) / 2) * w * 0.35 + Math.sin(k * 5 + t * 1.6 + i * 2) * w * 0.25 * (0.4 + k), yy + h * 0.35 - k * h * 0.5]); }
    ctx.globalAlpha = a * fade; ctx.lineWidth = w * (0.22 + ph * 0.25); ctx.strokeStyle = col;
    ctx.stroke(curve(pts, false).p);
  }
  ctx.restore();
}
// draw a prop inside another drawing (sets use this): o = { x, y, scale, rot, flip, ...options }
export function put(ctx, name, o, t, S) {
  const f = PROPS[name]; if (!f) throw new Error(`no prop "${name}"`);
  ctx.save(); ctx.translate(o.x || 0, o.y || 0); if (o.rot) ctx.rotate(o.rot * DEG);
  const s = o.scale ?? 1; ctx.scale(s * (o.flip ? -1 : 1), s); if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  f(ctx, o, t, S); ctx.restore();
}
// a soft contact shadow under things that stand on a floor or table
export function contact(ctx, w, a = 0.35, h = 0.16) { ctx.save(); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2); g.addColorStop(0, `rgba(10,8,20,${a})`); g.addColorStop(1, 'rgba(10,8,20,0)'); ctx.fillStyle = g; ctx.scale(1, h); ctx.beginPath(); ctx.arc(0, 0, w / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
// scribble lines (handwriting / print you can't read): rows inside a box
export function scribble(ctx, x0, y0, w, h, seed, o = {}) {
  const R = RNG('scrib', seed), rows = o.rows ?? Math.max(1, Math.floor(h / (o.gap ?? 2.2)));
  ctx.save(); ctx.strokeStyle = o.color || 'rgba(40,40,60,0.7)'; ctx.lineWidth = o.width ?? 0.35; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let r = 0; r < rows; r++) {
    const y = y0 + (r + 0.5) * (h / rows), len = w * (r === rows - 1 ? R.r(0.3, 0.7) : R.r(0.7, 1));
    ctx.beginPath(); let x = x0; ctx.moveTo(x, y);
    while (x < x0 + len) { const st = R.r(0.5, 1.3); ctx.quadraticCurveTo(x + st * 0.5, y - R.r(0.2, 0.9) * (o.amp ?? 1), x + st, y + R.r(-0.2, 0.2)); x += st; if (R.f() < 0.12) { x += 0.9; ctx.moveTo(x, y); } }
    ctx.stroke();
  }
  ctx.restore();
}
// print lines (newspaper body text from a distance)
function printLines(ctx, x0, y0, w, h, seed, color, lh = 1.1) {
  const R = RNG('print', seed); ctx.save(); ctx.fillStyle = color;
  for (let y = y0; y < y0 + h - lh * 0.4; y += lh) { const para = R.f() < 0.1; const len = para ? w * R.r(0.3, 0.7) : w * R.r(0.9, 1); let x = x0 + (para ? 0 : 0); while (x < x0 + len) { const ww = Math.min(R.r(0.6, 2.4) * lh, x0 + len - x); ctx.fillRect(x, y, ww, lh * 0.42); x += ww + lh * 0.28; } }
  ctx.restore();
}

export const PROPS = {};

// ---------- furniture ----------
// table: o.w (130), o.height (76), o.top (visible depth of the top, 20), o.wood, o.cloth (colour) -> anchor: top at y = -height - top/2
PROPS.table = (ctx, o) => {
  const w = o.w ?? 130, H = o.height ?? 76, tv = o.top ?? 20, wd = o.wood || WOOD.mid;
  contact(ctx, w * 1.15, 0.4, 0.12);
  // back legs (further away: darker, shorter)
  for (const s of [-1, 1]) fp(ctx, rect(s * (w / 2 - 14) - 2.5, -H - tv * 0.6, 5, H + tv * 0.6 - tv * 0.75), darken(wd, 0.35), { ink: 0.3 });
  const topS = poly([[-w / 2 + 5, -H - tv], [w / 2 - 5, -H - tv], [w / 2, -H], [-w / 2, -H]]);
  if (o.cloth) {
    pp(ctx, topS, o.cloth, { shade: 0.2 });
    const drape = custom((p) => { p.moveTo(-w / 2, -H); p.lineTo(w / 2, -H); p.lineTo(w / 2 + 2, -H + 26); for (let i = 6; i >= 0; i--) p.quadraticCurveTo(-w / 2 + (i + 0.5) * w / 6, -H + 31, -w / 2 + i * w / 6, -H + 26); p.closePath(); }, [-w / 2 - 2, -H, w / 2 + 2, -H + 31]);
    for (const s of [-1, 1]) fp(ctx, rect(s * (w / 2 - 9) - 3, -H + 20, 6, H - 20), wd, { ink: 0.4 });
    pp(ctx, drape, darken(o.cloth, 0.06));
    return;
  }
  pp(ctx, topS, lighten(wd, 0.12), { shade: 0.15 }); grain(ctx, topS, wd, 'tt' + w, 5, { vertical: false, a: 0.25 });
  const edge = rect(-w / 2, -H, w, 5); pp(ctx, edge, darken(wd, 0.05));
  fp(ctx, rect(-w / 2 + 6, -H + 5, w - 12, 9), darken(wd, 0.18), { ink: 0.35 });
  for (const s of [-1, 1]) { const leg = poly([[s * (w / 2 - 9) - 3.2, -H + 5], [s * (w / 2 - 9) + 3.2, -H + 5], [s * (w / 2 - 9) + 2.4, 0], [s * (w / 2 - 9) - 2.4, 0]]); pp(ctx, leg, wd); }
};
// chair (ladder-back): o.wood, o.height (95), o.seat (46)
PROPS.chair = (ctx, o) => {
  const wd = o.wood || WOOD.mid, H = o.height ?? 95, sh = o.seat ?? 46, w = 44;
  contact(ctx, w * 1.2, 0.35, 0.14);
  for (const s of [-1, 1]) fp(ctx, rect(s * 17 - 1.8, -H, 3.6, H - 4), darken(wd, 0.25), { ink: 0.35 });
  for (let i = 0; i < 3; i++) { const yy = -H + 10 + i * 13; fp(ctx, rrect(-17, yy, 34, 5, 2), darken(wd, 0.12 + i * 0.04), { ink: 0.35 }); }
  const seat = poly([[-w / 2 + 3, -sh - 8], [w / 2 - 3, -sh - 8], [w / 2, -sh], [-w / 2, -sh]]); pp(ctx, seat, lighten(wd, 0.06), { shade: 0.15 });
  fp(ctx, rect(-w / 2, -sh, w, 3.5), darken(wd, 0.1));
  for (const s of [-1, 1]) pp(ctx, poly([[s * (w / 2 - 3) - 2, -sh + 3], [s * (w / 2 - 3) + 2, -sh + 3], [s * (w / 2 - 2.5) + 1.6, 0], [s * (w / 2 - 2.5) - 1.6, 0]]), wd);
  fp(ctx, rect(-w / 2 + 3, -14, w - 6, 2.2), darken(wd, 0.2), { ink: 0.3 });
};
// stool: o.wood, o.height (48)
PROPS.stool = (ctx, o) => {
  const wd = o.wood || WOOD.light, H = o.height ?? 48;
  contact(ctx, 46, 0.35, 0.14);
  fp(ctx, poly([[-1.6, -H + 2], [1.6, -H + 2], [1.2, -2], [-1.2, -2]]), darken(wd, 0.3), { ink: 0.3 });
  for (const s of [-1, 1]) pp(ctx, poly([[s * 9 - 1.8, -H + 3], [s * 9 + 1.8, -H + 3], [s * 17 + 1.4, 0], [s * 17 - 1.4, 0]]), wd);
  pp(ctx, ellipse(0, -H + 1, 17, 5), lighten(wd, 0.1), { shade: 0.2 }); fp(ctx, rect(-17, -H + 1, 34, 3), darken(wd, 0.1), { ink: 0.3 });
  pp(ctx, ellipse(0, -H, 17, 5), lighten(wd, 0.12), { shade: 0.15 });
};

// ---------- light sources ----------
// oillamp: o.lit (true), o.flicker (1), o.glass (chimney tint), o.oil (font colour), o.glowR (cm) -> flame at (0, -27)
PROPS.oillamp = (ctx, o, t) => {
  const brass = METAL.brass, lit = o.lit !== false;
  contact(ctx, 22, 0.4, 0.18);
  pp(ctx, custom((p) => { p.moveTo(-8, 0); p.quadraticCurveTo(-8, -3, -3.2, -5.5); p.lineTo(3.2, -5.5); p.quadraticCurveTo(8, -3, 8, 0); p.closePath(); }, [-8, -5.5, 8, 0]), brass, { gloss: 0.6 });
  pp(ctx, rect(-1.6, -11, 3.2, 6), darken(brass, 0.1));
  pp(ctx, ellipse(0, -16.5, 8.5, 6.5), o.oil || '#d6a24a', { gloss: 0.9, rim: 0.4, alpha: 0.95 });
  fp(ctx, rrect(-5, -24, 10, 2.6, 1), brass, { ink: 0.45 });
  fp(ctx, rect(-3.4, -27, 6.8, 3.2), darken(brass, 0.15), { ink: 0.4 });
  if (lit) flame(ctx, 0, -26.6, 2.8, 7.5, t, 'lamp' + (o.seed || ''), { flicker: o.flicker ?? 1, glowR: 3.2 });
  // chimney glass
  const ch = custom((p) => { p.moveTo(-4, -26); p.bezierCurveTo(-7.5, -29, -7.5, -36, -3.6, -40); p.lineTo(-3.8, -49); p.lineTo(3.8, -49); p.lineTo(3.6, -40); p.bezierCurveTo(7.5, -36, 7.5, -29, 4, -26); p.closePath(); }, [-7.5, -49, 7.5, -26]);
  ctx.save(); ctx.fillStyle = rgba(o.glass || '#e8f2ff', lit ? 0.16 : 0.22); ctx.fill(ch.p); ctx.lineWidth = inkW(ctx, 0.4); ctx.strokeStyle = rgba('#2a2030', 0.55); ctx.stroke(ch.p);
  ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(-4.6, -30); ctx.quadraticCurveTo(-5.6, -34, -3.4, -38); ctx.stroke(); ctx.restore();
  if (lit) { const fl = 1 + noise1(t * 7, 'lg' + (o.seed || '')) * 0.06 * (o.flicker ?? 1); glow(ctx, 0, -31, (o.glowR ?? 70) * fl, '#ffb661', 0.32); glow(ctx, 0, -31, 16 * fl, '#fff0c8', 0.55); }
};
// candle: o.height (14), o.lit (true), o.wax colour
PROPS.candle = (ctx, o, t) => {
  const H = o.height ?? 14, wax = o.wax || '#efe3c8';
  contact(ctx, 16, 0.35, 0.2);
  pp(ctx, ellipse(0, -1.4, 7.5, 2.2), METAL.tin, { gloss: 0.5 });
  pp(ctx, custom((p) => { p.moveTo(-1.7, -2); p.lineTo(-1.7, -H); p.quadraticCurveTo(0, -H - 0.9, 1.7, -H); p.lineTo(1.7, -H * 0.55); p.quadraticCurveTo(2.3, -H * 0.4, 1.7, -H * 0.3); p.lineTo(1.7, -2); p.closePath(); }, [-1.7, -H - 1, 2.3, -2]), wax, { shade: 0.3 });
  line(ctx, [[0, -H - 0.3], [0.2, -H - 1.4]], { k: 0.4 });
  if (o.lit !== false) { flame(ctx, 0.2, -H - 1.1, 1.8, 4.6, t, 'candle' + (o.seed || ''), { glowR: 3 }); glow(ctx, 0, -H - 3, (o.glowR ?? 40) * (1 + noise1(t * 7, 'cg') * 0.06), '#ffb661', 0.3); }
};

// ---------- paper ----------
// newspaper: o.mode 'held' (upright page) | 'flat' (on a table) | 'folded'; o.title, o.date, o.headline ('\n' for lines),
// o.sub, o.paper colour, o.w (56), o.height (74). Big serif headline you can read in a close-up.
PROPS.newspaper = (ctx, o) => {
  const w = o.w ?? 56, h = o.height ?? 74, mode = o.mode || 'held', paper = o.paper || '#efe4c5', ink = '#2a2118';
  ctx.save();
  if (mode === 'flat') ctx.transform(1, 0, -0.22, 0.42, 0, 0);
  if (mode === 'flat') contact(ctx, w * 1.2, 0.3, 0.3);
  const top = -h, page = custom((p) => { p.moveTo(-w / 2, 0); p.lineTo(-w / 2, top + 2.2); p.quadraticCurveTo(-w / 4, top - 1.2, 0, top + 0.6); p.quadraticCurveTo(w / 4, top - 1.2, w / 2, top + 2.2); p.lineTo(w / 2, 0); p.closePath(); }, [-w / 2, top - 1.2, w / 2, 0]);
  paint(ctx, page, { fill: paper, soft: 0.3, shade: 0.22, key: 0.2, rim: 0.2, ink: 0.5, inkColor: '#5a4a38' });
  ctx.save(); ctx.clip(page.p);
  // fold shading down the middle and a little age at the edges
  const fg = ctx.createLinearGradient(-w * 0.08, 0, w * 0.08, 0); fg.addColorStop(0, 'rgba(90,70,40,0)'); fg.addColorStop(0.5, 'rgba(90,70,40,0.16)'); fg.addColorStop(1, 'rgba(90,70,40,0)'); ctx.fillStyle = fg; ctx.fillRect(-w * 0.08, top - 2, w * 0.16, h + 2);
  const m = w * 0.06, cw = w - 2 * m;
  core.text(ctx, o.title || 'THE WEEKLY HERALD', 0, top + h * 0.075, { size: h * 0.06, font: SERIF, weight: 900, color: ink, maxW: cw });
  ctx.fillStyle = ink; ctx.fillRect(-cw / 2, top + h * 0.115, cw, h * 0.006); ctx.fillRect(-cw / 2, top + h * 0.155, cw, h * 0.003);
  core.text(ctx, o.date || '', 0, top + h * 0.135, { size: h * 0.022, font: SERIF, weight: 700, color: ink, maxW: cw });
  const hl = String(o.headline ?? 'GOLD!').split('\n'), hs = h * (hl.length > 1 ? 0.085 : 0.12);
  hl.forEach((s, i) => core.text(ctx, s, 0, top + h * 0.2 + hs * 0.55 + i * hs * 1.05, { size: hs, font: SERIF, weight: 900, color: ink, maxW: cw }));
  let yy = top + h * 0.2 + hs * 1.1 * hl.length + h * 0.02;
  if (o.sub) { core.text(ctx, o.sub, 0, yy + h * 0.02, { size: h * 0.032, font: SERIF, weight: 700, color: ink, maxW: cw }); yy += h * 0.05; }
  ctx.fillRect(-cw / 2, yy, cw, h * 0.003); yy += h * 0.02;
  const cols = 3, gap = w * 0.025, colW = (cw - gap * (cols - 1)) / cols, bodyH = -yy - h * 0.04;
  for (let c = 0; c < cols; c++) {
    const x0 = -cw / 2 + c * (colW + gap);
    if (c === 1 && o.picture !== false) { // a little engraving: hills and a river
      const ph = bodyH * 0.38; ctx.save(); ctx.strokeStyle = ink; ctx.lineWidth = 0.25; ctx.strokeRect(x0, yy, colW, ph);
      ctx.beginPath(); ctx.moveTo(x0, yy + ph * 0.55); ctx.quadraticCurveTo(x0 + colW * 0.3, yy + ph * 0.2, x0 + colW * 0.55, yy + ph * 0.5); ctx.quadraticCurveTo(x0 + colW * 0.8, yy + ph * 0.3, x0 + colW, yy + ph * 0.45); ctx.stroke();
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(x0 + colW * 0.1, yy + ph * (0.65 + i * 0.045)); ctx.lineTo(x0 + colW * 0.9, yy + ph * (0.65 + i * 0.045)); ctx.stroke(); }
      ctx.restore(); printLines(ctx, x0, yy + ph + h * 0.01, colW, bodyH - ph - h * 0.01, 'np' + c, rgba(ink, 0.55), h * 0.016);
    } else printLines(ctx, x0, yy, colW, bodyH, 'np' + c, rgba(ink, 0.55), h * 0.016);
  }
  ctx.restore();
  ctx.restore();
};
// map: parchment with a coastline, hills, a dashed route (o.progress 0..1), an X. o.mode 'held' | 'flat', o.label
PROPS.map = (ctx, o) => {
  const w = o.w ?? 60, h = o.height ?? 42, pap = o.paper || '#e9d6a8';
  ctx.save(); if (o.mode === 'flat') { ctx.transform(1, 0, -0.2, 0.45, 0, 0); contact(ctx, w * 1.2, 0.3, 0.3); }
  const sheet = rect(-w / 2, -h, w, h); paint(ctx, sheet, { fill: pap, soft: 0.3, shade: 0.25, ink: 0.45, inkColor: '#6b5232' });
  ctx.save(); ctx.clip(sheet.p);
  const eg = ctx.createRadialGradient(0, -h / 2, h * 0.2, 0, -h / 2, w * 0.7); eg.addColorStop(0, 'rgba(120,80,30,0)'); eg.addColorStop(1, 'rgba(120,80,30,0.35)'); ctx.fillStyle = eg; ctx.fillRect(-w / 2, -h, w, h);
  const R = RNG('map', o.seed || 0), coast = []; for (let i = 0; i <= 10; i++) coast.push([-w * 0.1 + R.r(-1, 1) * w * 0.05 - i * w * 0.012, -h + i * h / 10]);
  const sea = custom((p) => { p.moveTo(-w / 2, -h); coast.forEach(([x, y]) => p.lineTo(x, y)); p.lineTo(-w / 2, 0); p.closePath(); }, [-w / 2, -h, 0, 0]);
  ctx.fillStyle = rgba('#7aa0a8', 0.45); ctx.fill(sea.p); ctx.strokeStyle = '#5a4026'; ctx.lineWidth = 0.35; ctx.stroke(curve(coast, false).p);
  for (let i = 0; i < 9; i++) { const x = R.r(0.05, 0.4) * w, y = -h + R.r(0.15, 0.85) * h; ctx.beginPath(); ctx.moveTo(x - 1.6, y); ctx.lineTo(x, y - 2.2); ctx.lineTo(x + 1.6, y); ctx.stroke(); }
  if (o.route !== false) { const k = o.progress ?? 1, pts = [[w * 0.42, -h * 0.2], [w * 0.25, -h * 0.35], [w * 0.1, -h * 0.42], [-w * 0.02, -h * 0.55]]; ctx.save(); ctx.setLineDash([1.2, 0.9]); ctx.strokeStyle = '#8a2a1e'; ctx.lineWidth = 0.55; ctx.beginPath(); const n = Math.max(1, Math.floor(k * 30)); for (let i = 0; i <= n; i++) { const u = (i / 30) * (pts.length - 1), j = Math.min(pts.length - 2, Math.floor(u)), f = u - j; const px = lerp(pts[j][0], pts[j + 1][0], f), py = lerp(pts[j][1], pts[j + 1][1], f); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); ctx.restore(); }
  if (o.mark !== false) { ctx.strokeStyle = '#a3241a'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-w * 0.04 - 1.5, -h * 0.55 - 1.5); ctx.lineTo(-w * 0.04 + 1.5, -h * 0.55 + 1.5); ctx.moveTo(-w * 0.04 + 1.5, -h * 0.55 - 1.5); ctx.lineTo(-w * 0.04 - 1.5, -h * 0.55 + 1.5); ctx.stroke(); }
  if (o.label) core.text(ctx, o.label, w * 0.18, -h * 0.86, { size: h * 0.08, font: SERIF, weight: 700, color: '#4a3220', maxW: w * 0.5 });
  ctx.restore();
  for (const s of [-1, 1]) pp(ctx, rrect(s * w / 2 - 2, -h - 1.5, 4, h + 3, 2), darken(pap, 0.12), { shade: 0.3 });
  ctx.restore();
};

// ---------- gold country ----------
// goldpan: o.d (40), o.view 'tilt' | 'top' | 'side', o.water (0..1), o.flakes (6), o.swirl (speed), o.nugget (true = one big piece)
PROPS.goldpan = (ctx, o, t) => {
  const d = o.d ?? 40, a = o.view === 'top' ? 1 : o.view === 'side' ? 0.28 : (o.aspect ?? 0.55), rx = d / 2, ry = rx * a, dep = (1 - a) * 9 + 2, cy = -ry - dep;
  const steel = o.color || '#596069', sw = o.swirl ?? 1.2, ang = t * sw;
  contact(ctx, d * 1.1, 0.3, 0.25);
  const bowl = custom((p) => { p.ellipse(0, cy, rx, ry, 0, 0, Math.PI, false); p.lineTo(-rx * 0.72, cy + dep); p.ellipse(0, cy + dep, rx * 0.72, ry * 0.72, 0, Math.PI, 0, true); p.closePath(); }, [-rx, cy, rx, cy + dep + ry * 0.72]);
  pp(ctx, bowl, darken(steel, 0.15), { gloss: 0.4 });
  pp(ctx, ellipse(0, cy, rx, ry), lighten(steel, 0.18), { shade: 0.2, gloss: 0.5 });
  const inner = ellipse(0, cy + dep * 0.12, rx * 0.92, ry * 0.92);
  ctx.save(); const ig = ctx.createLinearGradient(0, cy - ry, 0, cy + ry); ig.addColorStop(0, darken(steel, 0.45)); ig.addColorStop(1, lighten(steel, 0.05)); ctx.fillStyle = ig; ctx.fill(inner.p); ctx.restore();
  const bot = ellipse(0, cy + dep * 0.3, rx * 0.58, ry * 0.58);
  ctx.save(); ctx.fillStyle = darken(steel, 0.5); ctx.fill(bot.p); ctx.clip(inner.p);
  // black sand + gravel that turns slowly with the water
  const R = RNG('pan', o.seed || 0);
  for (let i = 0; i < 60; i++) { const r0 = Math.sqrt(R.f()) * 0.62, a0 = R.f() * Math.PI * 2 + ang * 0.35 * (1 - r0), s = R.r(0.25, 0.6); ctx.fillStyle = R.f() < 0.7 ? '#1f1d20' : '#6b5e50'; ctx.beginPath(); ctx.ellipse(Math.cos(a0) * rx * r0, cy + dep * 0.3 + Math.sin(a0) * ry * r0, s, s * Math.max(0.5, a), 0, 0, Math.PI * 2); ctx.fill(); }
  // gold flakes settle toward the low side (bottom of the ellipse) and glint
  const nF = o.flakes ?? 6;
  for (let i = 0; i < nF; i++) { const r0 = R.r(0.15, 0.5), a0 = Math.PI * R.r(0.25, 0.75) + ang * 0.12 * (1 - r0), x = Math.cos(a0) * rx * r0, y = cy + dep * 0.3 + Math.sin(a0) * ry * r0, s = R.r(0.5, 1.0) * (o.flakeSize ?? 1);
    const f = blob(x, y, s, s * Math.max(0.55, a), 'fl' + i, 6, 0.3); fp(ctx, f, GOLD, { ink: 0.15, inkColor: '#7a5a10' }); }
  if (o.nugget) { const nb = blob(rx * 0.05, cy + dep * 0.3 + ry * 0.15, 2.4, 1.8 * Math.max(0.6, a), 'nug', 8, 0.25); pp(ctx, nb, GOLD, { gloss: 1, ink: 0.4, inkColor: '#7a5a10' }); }
  ctx.restore();
  // water film with a turning swirl
  const wat = o.water ?? 0.8;
  if (wat > 0) {
    ctx.save(); ctx.globalAlpha = wat; ctx.fillStyle = 'rgba(140,170,175,0.25)'; ctx.fill(ellipse(0, cy + dep * 0.15, rx * 0.86, ry * 0.86).p);
    ctx.translate(0, cy + dep * 0.2); ctx.scale(1, a); ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { const rr = rx * (0.35 + i * 0.13), st = ang * (1.4 - i * 0.2) + i * 1.7; ctx.strokeStyle = `rgba(235,248,255,${0.32 - i * 0.05})`; ctx.lineWidth = 0.55; ctx.beginPath(); ctx.arc(0, 0, rr, st, st + 1.1 + i * 0.2); ctx.stroke(); }
    ctx.restore();
  }
  // glints on the flakes
  const R2 = RNG('pan', o.seed || 0); for (let i = 0; i < 60 * 5; i++) R2.f();
  for (let i = 0; i < nF; i++) { const r0 = R2.r(0.15, 0.5), a0 = Math.PI * R2.r(0.25, 0.75) + ang * 0.12 * (1 - r0); R2.f(); const x = Math.cos(a0) * rx * r0, y = cy + dep * 0.3 + Math.sin(a0) * ry * r0; sparkle(ctx, x, y, 2.6 * (o.glint ?? 1), twinkle(t, 'pg' + i, 1.6) * (o.glint ?? 1)); }
  if (o.nugget) sparkle(ctx, rx * 0.05 - 0.8, cy + dep * 0.3 + ry * 0.15 - 0.8, 4.5, 0.4 + 0.6 * twinkle(t, 'ng', 1.2));
};
// shovel: o.len (130), o.blade colour. Origin at the blade tip.
PROPS.shovel = (ctx, o) => {
  const L = o.len ?? 130, iron = o.blade || METAL.iron, wd = o.wood || WOOD.light;
  pp(ctx, capsule(0, -26, 0, -L + 8, 1.7, 1.5), wd);
  pp(ctx, custom((p) => { p.moveTo(-6, -L + 9); p.lineTo(6, -L + 9); p.quadraticCurveTo(6.5, -L - 1, 0, -L - 1); p.quadraticCurveTo(-6.5, -L - 1, -6, -L + 9); p.closePath(); p.moveTo(-3.5, -L + 7); p.lineTo(3.5, -L + 7); p.quadraticCurveTo(3.8, -L + 1.5, 0, -L + 1.5); p.quadraticCurveTo(-3.8, -L + 1.5, -3.5, -L + 7); p.closePath(); }, [-6.5, -L - 1, 6.5, -L + 9]), wd);
  pp(ctx, custom((p) => { p.moveTo(-11.5, -28); p.lineTo(11.5, -28); p.quadraticCurveTo(12.5, -10, 0, 0); p.quadraticCurveTo(-12.5, -10, -11.5, -28); p.closePath(); }, [-12.5, -28, 12.5, 0]), iron, { gloss: 0.5 });
  pp(ctx, rrect(-2.6, -36, 5.2, 10, 1.5), darken(iron, 0.15));
};
// pickaxe: o.len (90). Origin at the bottom of the handle.
PROPS.pickaxe = (ctx, o) => {
  const L = o.len ?? 90, iron = o.blade || METAL.iron;
  pp(ctx, capsule(0, 0, 0, -L + 2, 1.9, 2.3), o.wood || WOOD.light);
  pp(ctx, custom((p) => { p.moveTo(-30, -L + 9); p.quadraticCurveTo(-16, -L - 3, 0, -L - 4.5); p.quadraticCurveTo(16, -L - 3, 30, -L + 9); p.quadraticCurveTo(15, -L + 0.5, 0, -L + 2); p.quadraticCurveTo(-15, -L + 0.5, -30, -L + 9); p.closePath(); }, [-30, -L - 4.5, 30, -L + 9]), iron, { gloss: 0.4 });
  pp(ctx, rrect(-3.6, -L - 6, 7.2, 10, 1.5), darken(iron, 0.2));
};
// sack: o.w (42), o.height (60), o.label, o.color, o.open (shows o.contents colour)
PROPS.sack = (ctx, o) => {
  const w = o.w ?? 42, H = o.height ?? 60, col = o.color || '#c8ad84';
  contact(ctx, w * 1.2, 0.35, 0.16);
  const body = custom((p) => { p.moveTo(-w * 0.5, -2); p.bezierCurveTo(-w * 0.58, -H * 0.45, -w * 0.42, -H * 0.8, -w * 0.18, -H * 0.86); p.lineTo(w * 0.18, -H * 0.86); p.bezierCurveTo(w * 0.42, -H * 0.8, w * 0.58, -H * 0.45, w * 0.5, -2); p.quadraticCurveTo(0, 2, -w * 0.5, -2); p.closePath(); }, [-w * 0.58, -H * 0.86, w * 0.58, 2]);
  pp(ctx, body, col);
  ctx.save(); ctx.clip(body.p); ctx.strokeStyle = rgba(darken(col, 0.4), 0.35); ctx.lineWidth = 0.4; for (const [x0, y0, x1, y1] of [[-w * 0.25, -H * 0.8, -w * 0.32, -H * 0.2], [w * 0.15, -H * 0.82, w * 0.3, -H * 0.3], [-w * 0.05, -H * 0.4, w * 0.2, -H * 0.05]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 + 3, (y0 + y1) / 2, x1, y1); ctx.stroke(); } ctx.restore();
  if (o.open) { pp(ctx, ellipse(0, -H * 0.86, w * 0.22, w * 0.07), o.contents || '#f2ede2', { shade: 0.2 }); }
  else { pp(ctx, custom((p) => { p.moveTo(-w * 0.16, -H * 0.85); p.quadraticCurveTo(-w * 0.3, -H * 1.02, -w * 0.12, -H); p.quadraticCurveTo(0, -H * 0.93, w * 0.12, -H); p.quadraticCurveTo(w * 0.3, -H * 1.02, w * 0.16, -H * 0.85); p.closePath(); }, [-w * 0.3, -H * 1.02, w * 0.3, -H * 0.85]), lighten(col, 0.05)); fp(ctx, rrect(-w * 0.18, -H * 0.89, w * 0.36, 3, 1.5), '#6b5134', { ink: 0.3 }); }
  if (o.label) core.text(ctx, o.label, 0, -H * 0.42, { size: Math.min(w * 0.22, H * 0.16), font: SERIF, weight: 900, color: rgba('#3d2a18', 0.8), maxW: w * 0.75 });
};
// barrel: o.w (55), o.height (80), o.wood, o.label
PROPS.barrel = (ctx, o) => {
  const w = o.w ?? 55, H = o.height ?? 80, wd = o.wood || WOOD.mid, e = w * 0.14;
  contact(ctx, w * 1.2, 0.4, 0.16);
  const body = custom((p) => { p.moveTo(-w * 0.44, 0); p.bezierCurveTo(-w * 0.56, -H * 0.35, -w * 0.56, -H * 0.65, -w * 0.44, -H); p.lineTo(w * 0.44, -H); p.bezierCurveTo(w * 0.56, -H * 0.65, w * 0.56, -H * 0.35, w * 0.44, 0); p.closePath(); }, [-w * 0.56, -H, w * 0.56, 0]);
  pp(ctx, body, wd);
  ctx.save(); ctx.clip(body.p); ctx.strokeStyle = rgba(darken(wd, 0.5), 0.45); ctx.lineWidth = inkW(ctx, 0.3);
  for (let i = -3; i <= 3; i++) { const k = i / 3.6; ctx.beginPath(); ctx.moveTo(k * w * 0.44, 0); ctx.quadraticCurveTo(k * w * 0.6, -H / 2, k * w * 0.44, -H); ctx.stroke(); }
  ctx.restore();
  for (const f of [0.12, 0.33, 0.67, 0.88]) { const yy = -H * f, half = w * (0.44 + 0.1 * Math.sin(Math.PI * f)); fp(ctx, custom((p) => { p.moveTo(-half, yy - 1.6); p.quadraticCurveTo(0, yy + 1.4, half, yy - 1.6); p.lineTo(half, yy + 1.6); p.quadraticCurveTo(0, yy + 4.6, -half, yy + 1.6); p.closePath(); }, [-half, yy - 1.6, half, yy + 4.6]), METAL.iron, { ink: 0.3 }); }
  pp(ctx, ellipse(0, -H, w * 0.44, e), lighten(wd, 0.1), { shade: 0.2 }); fp(ctx, ellipse(0, -H, w * 0.37, e * 0.8), darken(wd, 0.05), { ink: 0.25 });
  if (o.label) core.text(ctx, o.label, 0, -H * 0.5, { size: w * 0.16, font: SERIF, weight: 900, color: rgba('#24170c', 0.75), maxW: w * 0.75 });
};
// crate: o.w (55), o.height (45), o.label, o.wood
PROPS.crate = (ctx, o) => {
  const w = o.w ?? 55, H = o.height ?? 45, wd = o.wood || WOOD.pine, tv = o.top ?? 9;
  contact(ctx, w * 1.25, 0.4, 0.14);
  pp(ctx, poly([[-w / 2 + 3, -H - tv], [w / 2 - 3, -H - tv], [w / 2, -H], [-w / 2, -H]]), lighten(wd, 0.12), { shade: 0.15 });
  const face = rect(-w / 2, -H, w, H); pp(ctx, face, wd); grain(ctx, face, wd, 'cr' + w + H, 5, { vertical: false });
  ctx.save(); ctx.clip(face.p); ctx.strokeStyle = rgba(darken(wd, 0.5), 0.5); ctx.lineWidth = inkW(ctx, 0.3); for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-w / 2, -H + (i * H) / 3); ctx.lineTo(w / 2, -H + (i * H) / 3); ctx.stroke(); } ctx.restore();
  for (const s of [-1, 1]) fp(ctx, rect(s * (w / 2 - 3.5) - 3.5, -H, 7, H), darken(wd, 0.12), { ink: 0.35 });
  if (o.label) core.text(ctx, o.label, 0, -H * 0.5, { size: H * 0.2, font: SERIF, weight: 900, color: rgba('#3a2410', 0.75), maxW: w * 0.7 });
};
// scale (balance): o.tilt (-1..1, + = right pan down), o.load ('gold' on the left pan), o.metal
PROPS.scale = (ctx, o, t) => {
  const br = o.metal || METAL.brass, tilt = clamp(o.tilt ?? 0, -1, 1) * 9 * DEG, bw = 44;
  contact(ctx, 40, 0.35, 0.16);
  pp(ctx, rrect(-16, -6, 32, 6, 1.5), WOOD.dark); pp(ctx, rrect(-12, -9, 24, 3.5, 1), darken(br, 0.1));
  pp(ctx, rect(-1.2, -42, 2.4, 34), br, { gloss: 0.4 });
  const px = 0, py = -42, ends = [-1, 1].map((s) => [px + Math.cos(tilt) * s * bw / 2, py + Math.sin(tilt) * s * bw / 2]);
  ends.forEach(([ex, ey], i) => {
    const panY = ey + 20; ctx.save(); ctx.strokeStyle = rgba('#3a2d1a', 0.8); ctx.lineWidth = inkW(ctx, 0.3); ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 6, panY); ctx.moveTo(ex, ey); ctx.lineTo(ex + 6, panY); ctx.stroke(); ctx.restore();
    if (i === 0 && o.load) pp(ctx, blob(ex, panY - 0.6, 5, 1.8, 'dust', 7, 0.2), o.load === 'gold' ? GOLD : o.load, { gloss: 0.6, ink: 0.3 });
    pp(ctx, custom((p) => { p.moveTo(ex - 8, panY); p.quadraticCurveTo(ex, panY + 6, ex + 8, panY); p.closePath(); }, [ex - 8, panY, ex + 8, panY + 3]), br, { gloss: 0.6 });
  });
  pp(ctx, custom((p) => { p.moveTo(ends[0][0], ends[0][1] - 1); p.lineTo(ends[1][0], ends[1][1] - 1); p.lineTo(ends[1][0], ends[1][1] + 1); p.lineTo(ends[0][0], ends[0][1] + 1); p.closePath(); }, [-bw / 2, py - bw / 2, bw / 2, py + bw / 2]), br, { gloss: 0.5 });
  pp(ctx, circle(px, py, 2.2), darken(br, 0.15), { gloss: 0.6 });
  if (o.load === 'gold') sparkle(ctx, ends[0][0] - 1, ends[0][1] + 18, 3.5, twinkle(t, 'sc', 1.3));
};
// coins: o.stacks (2), o.count (per stack, 8), o.metal ('gold' | 'silver'), o.loose (3)
PROPS.coins = (ctx, o, t) => {
  const col = o.metal === 'silver' ? '#cfd4da' : GOLD, n = o.count ?? 8, st = o.stacks ?? 2, R = RNG('coins', o.seed || 0);
  contact(ctx, 12 + st * 6, 0.3, 0.25);
  for (let s = 0; s < st; s++) { const x0 = (s - (st - 1) / 2) * 5.4, m = s === 0 ? n : Math.max(1, Math.round(n * R.r(0.4, 0.9)));
    for (let i = 0; i < m; i++) { const y = -0.6 - i * 0.48, dx = R.r(-0.25, 0.25); fp(ctx, rect(x0 + dx - 2.4, y - 0.3, 4.8, 0.62), darken(col, 0.18), { ink: 0.18 }); if (i === m - 1) fp(ctx, ellipse(x0 + dx, y - 0.3, 2.4, 0.75), lighten(col, 0.1), { ink: 0.2 }); }
    sparkle(ctx, x0 - 1, -0.9 - m * 0.48, 2.2, twinkle(t, 'cn' + s, 1.2)); }
  for (let i = 0; i < (o.loose ?? 3); i++) fp(ctx, ellipse(R.r(-1, 1) * 9, -0.4, 2.4, 0.75), col, { ink: 0.2 });
};
// nuggets: o.count (7), o.size (2.2)
PROPS.nuggets = (ctx, o, t) => {
  const n = o.count ?? 7, s = o.size ?? 2.2, R = RNG('nug', o.seed || 0); contact(ctx, s * 8, 0.3, 0.25);
  const pts = []; for (let i = 0; i < n; i++) pts.push([R.r(-1, 1) * s * (1 + n * 0.2), -s * 0.5 - (i % 3 === 0 ? s * 0.6 : 0), s * R.r(0.6, 1.1)]);
  pts.sort((a, b) => a[1] - b[1]).forEach(([x, y, r], i) => pp(ctx, blob(x, y, r, r * 0.75, 'n' + i + (o.seed || ''), 8, 0.28), GOLD, { gloss: 1, ink: 0.4, inkColor: '#6e4d0c' }));
  pts.slice(0, 3).forEach(([x, y, r], i) => sparkle(ctx, x - r * 0.3, y - r * 0.3, r * 1.8, twinkle(t, 'nu' + i, 1.1)));
};
// pouch: leather drawstring pouch. o.open (spills gold dust), o.color
PROPS.pouch = (ctx, o, t) => {
  const col = o.color || '#7d4f2c'; contact(ctx, 18, 0.35, 0.2);
  pp(ctx, custom((p) => { p.moveTo(-3, -13); p.bezierCurveTo(-10, -11, -9.5, 0, 0, 0); p.bezierCurveTo(9.5, 0, 10, -11, 3, -13); p.closePath(); }, [-10, -13, 10, 0]), col);
  if (o.open) { pp(ctx, ellipse(0, -13.3, 4.4, 1.4), GOLD, { gloss: 1, ink: 0.3 }); for (let i = 0; i < 9; i++) { const R = RNG('pd', i); fp(ctx, circle(5 + R.r(0, 7), -R.r(0, 1.2), R.r(0.25, 0.55)), GOLD, { ink: 0 }); } sparkle(ctx, 1, -14, 3, twinkle(t, 'po', 1.4)); }
  else pp(ctx, custom((p) => { p.moveTo(-3, -13); p.lineTo(-4.4, -17); p.lineTo(4.4, -17); p.lineTo(3, -13); p.closePath(); }, [-4.4, -17, 4.4, -13]), lighten(col, 0.08));
  line(ctx, [[-3.6, -13.5], [0, -12.6], [3.6, -13.5]], { k: 0.5, color: '#3a2412' }); line(ctx, [[2.6, -13], [5, -9], [4, -6]], { k: 0.35, color: '#c9b58a' });
};
// bucket: o.height (32), o.w (30), o.water (true)
PROPS.bucket = (ctx, o) => {
  const H = o.height ?? 32, w = o.w ?? 30, wd = o.wood || WOOD.light; contact(ctx, w * 1.2, 0.35, 0.16);
  const body = poly([[-w / 2, -H], [w / 2, -H], [w * 0.4, 0], [-w * 0.4, 0]]); pp(ctx, body, wd); grain(ctx, body, wd, 'bk' + w, 4, { vertical: true });
  for (const f of [0.2, 0.75]) { const yy = -H * f, hw = lerp(w * 0.4, w / 2, f); fp(ctx, rect(-hw, yy - 1.2, hw * 2, 2.4), METAL.iron, { ink: 0.3 }); }
  pp(ctx, ellipse(0, -H, w / 2, w * 0.11), darken(wd, 0.2), { shade: 0.1 });
  if (o.water !== false) fp(ctx, ellipse(0, -H + 0.6, w * 0.44, w * 0.085), '#5f8a96', { ink: 0, key: 0.4 });
  line(ctx, [[-w / 2, -H], [0, -H - w * 0.55], [w / 2, -H]], { k: 0.45, color: '#6b5236' });
};

// ---------- camp ----------
// tent: o.w (220), o.height (190), o.color (canvas), o.lit (glows inside), o.open (0..1 door flap)
PROPS.tent = (ctx, o, t) => {
  const w = o.w ?? 220, H = o.height ?? 190, col = o.color || '#e2d5b6', lit = !!o.lit, open = o.open ?? 0.5, sd = w * 0.42;
  contact(ctx, w * 1.5, 0.35, 0.12);
  const side = poly([[0, -H], [sd, -H - w * 0.08], [w / 2 + sd, -w * 0.08], [w / 2, 0]]); pp(ctx, side, darken(col, 0.12), { shade: 0.25 });
  ctx.save(); ctx.clip(side.p); ctx.strokeStyle = rgba(darken(col, 0.4), 0.3); ctx.lineWidth = inkW(ctx, 0.3); for (let i = 1; i < 4; i++) { const k = i / 4; ctx.beginPath(); ctx.moveTo(k * sd, -H - k * w * 0.08); ctx.lineTo(w / 2 + k * sd, -k * w * 0.08); ctx.stroke(); } ctx.restore();
  const front = poly([[-w / 2, 0], [0, -H], [w / 2, 0]]); pp(ctx, front, col, { shade: 0.3 });
  const door = poly([[-w * 0.2 * open, 0], [0, -H * 0.82], [w * 0.2 * open, 0]]);
  if (open > 0.02) { ctx.save(); ctx.fillStyle = lit ? '#ffb85c' : '#2a2320'; ctx.fill(door.p); if (lit) glow(ctx, 0, -H * 0.25, H * 0.5, '#ffd08a', 0.5); ctx.restore(); }
  if (lit) { ctx.save(); ctx.clip(front.p); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(0, -H * 0.3, 0, 0, -H * 0.3, H * 0.9); g.addColorStop(0, rgba('#ff9a3c', 0.55 * (1 + noise1(t * 6, 'tent') * 0.08))); g.addColorStop(1, rgba('#ff9a3c', 0)); ctx.fillStyle = g; ctx.fillRect(-w / 2, -H, w, H); ctx.restore(); glow(ctx, 0, -H * 0.3, H * 1.2, '#ffad55', 0.18); }
  line(ctx, [[0, -H], [-w * 0.32, -H * 0.02]], { k: 0.35, color: rgba('#4a3a28', 0.6) }); line(ctx, [[sd, -H - w * 0.08], [sd + w * 0.62, -w * 0.02]], { k: 0.3, color: rgba('#4a3a28', 0.5) });
  fp(ctx, rect(-1.5, -H - 8, 3, 9), WOOD.dark, { ink: 0.3 });
};
// campfire: o.size (1), o.lit (true): stone ring, crossed logs, flames, glow
PROPS.campfire = (ctx, o, t) => {
  const s = o.size ?? 1, R = RNG('fire', o.seed || 0); ctx.save(); ctx.scale(s, s);
  contact(ctx, 90, 0.4, 0.2);
  for (let i = 0; i < 9; i++) { const a = Math.PI * (1 + i / 8); fp(ctx, blob(Math.cos(a) * 34, -2 + Math.sin(a) * 7, 7, 5, 'st' + i, 7, 0.2), '#7d7770', { ink: 0.35 }); }
  pp(ctx, capsule(-22, -3, 20, -11, 3.2, 2.8), WOOD.dark); pp(ctx, capsule(22, -3, -18, -12, 3.2, 2.8), darken(WOOD.dark, 0.1));
  if (o.lit !== false) {
    glow(ctx, 0, -20, 160, '#ff9440', 0.35 * (1 + noise1(t * 5, 'cf') * 0.12));
    flame(ctx, -6, -6, 15, 34, t, 'cf1', { glowR: 1.5 }); flame(ctx, 7, -6, 13, 28, t + 0.7, 'cf2', { glowR: 1.2 }); flame(ctx, 0, -4, 18, 44, t + 0.3, 'cf3', { glowR: 1.6 });
  }
  for (let i = 0; i < 9; i++) { const R2 = RNG('emb', i), ph = (t * R2.r(0.4, 0.8) + R2.f()) % 1; sparkle(ctx, R2.r(-14, 14) + Math.sin(ph * 6 + i) * 6, -20 - ph * 80, 1.6, (1 - ph) * 0.9, '#ffc070'); }
  ctx.restore();
};
// pinetree: o.tall (600), o.seed, o.color, o.far (flat silhouette, no ink), o.snow
PROPS.pinetree = (ctx, o) => {
  const H = o.tall ?? 600, col = o.color || '#2f5a40', R = RNG('pine', o.seed ?? 0), tiers = 8, w = H * 0.42;
  if (!o.far) contact(ctx, w * 0.7, 0.3, 0.12);
  const trunk = rect(-H * 0.018, -H * 0.3, H * 0.036, H * 0.3); o.far ? flat(ctx, trunk, darken(col, 0.3)) : pp(ctx, trunk, '#5a3e2a');
  for (let i = 0; i < tiers; i++) {
    const k = i / tiers, y0 = -H * (0.14 + k * 0.82), hw = w * (1 - k * 0.88) * 0.5 * R.r(0.9, 1.1), th = H * 0.2;
    const pts = [[0, y0 - th]]; const n = 5; for (let j = 0; j <= n; j++) { const u = j / n; pts.push([hw * (1 - u * 2) * -1, y0 + Math.sin(u * Math.PI) * th * 0.08 + (j % 2 ? -th * 0.12 : 0)]); }
    const sh = poly([[0, y0 - th], [hw, y0], ...pts.slice(1).reverse().map(([x, y]) => [x, y]), [-hw, y0]]);
    const c = mix(col, '#000', k * -0.0) ; o.far ? flat(ctx, sh, c) : pp(ctx, sh, lighten(col, k * 0.12), { soft: 0, ink: 0.35, inkColor: darken(col, 0.45), shade: 0.35 });
    if (o.snow) flat(ctx, poly([[0, y0 - th], [hw * 0.55, y0 - th * 0.45], [0, y0 - th * 0.6], [-hw * 0.55, y0 - th * 0.45]]), '#f2f5f8');
  }
};
// rock: o.w (60), o.height (40), o.seed, o.color, o.moss
PROPS.rock = (ctx, o) => {
  const w = o.w ?? 60, H = o.height ?? 40, col = o.color || '#8b877f', R = RNG('rock', o.seed ?? 0);
  contact(ctx, w * 1.25, 0.4, 0.14);
  const pts = []; const n = 9; for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI, k = R.r(0.82, 1.1); pts.push([Math.cos(a) * w * 0.5 * k, Math.min(0, Math.sin(a) * H * k)]); }
  const sh = curve([...pts, [w * 0.45, 0], [-w * 0.45, 0]], true, 0.4); pp(ctx, sh, col, { shade: 0.45, gloss: 0.15 });
  ctx.save(); ctx.clip(sh.p); ctx.strokeStyle = rgba(darken(col, 0.5), 0.5); ctx.lineWidth = inkW(ctx, 0.3); ctx.beginPath(); ctx.moveTo(-w * 0.1, -H * 0.9); ctx.lineTo(-w * 0.02, -H * 0.55); ctx.lineTo(-w * 0.12, -H * 0.3); ctx.stroke(); ctx.restore();
  if (o.moss) { ctx.save(); ctx.clip(sh.p); fp(ctx, blob(-w * 0.15, -H * 0.95, w * 0.35, H * 0.22, 'moss' + (o.seed ?? 0), 8, 0.3), o.moss === true ? '#5f7d3a' : o.moss, { ink: 0 }); ctx.restore(); }
};

// ---------- ship ----------
// ship: o.len (3400 cm), o.masts (3), o.sails (0..1 how full), o.reef (true = top sails furled, for storms), o.hull, o.sail,
// o.flag colour, o.lamps (lit stern lanterns at night). Origin at the waterline, mid ship. Scale it down in a set (0.08-0.2).
PROPS.ship = (ctx, o, t) => {
  const L = o.len ?? 3400, H = L * 0.1, hullC = o.hull || '#4b3426', sailC = o.sail || '#eee4cf', full = o.sails ?? 1, nM = o.masts ?? 3;
  const deckY = (x) => -H * (1.0 + 0.12 * ((x / (L * 0.5)) ** 2)), mastX = nM === 2 ? [L * 0.18, -L * 0.14] : [L * 0.27, L * 0.02, -L * 0.23], mastH = nM === 2 ? [L * 0.8, L * 0.72] : [L * 0.76, L * 0.86, L * 0.64];
  // rigging behind the sails
  ctx.save(); ctx.strokeStyle = rgba('#2a2018', 0.75); ctx.lineWidth = inkW(ctx, 0.22);
  mastX.forEach((mx, i) => { const top = deckY(mx) - mastH[i]; for (const dx of [-0.05, -0.03, 0.03, 0.05]) { ctx.beginPath(); ctx.moveTo(mx, top + mastH[i] * 0.12); ctx.lineTo(mx + dx * L, deckY(mx + dx * L)); ctx.stroke(); } });
  ctx.beginPath(); ctx.moveTo(L * 0.66, -H * 1.75); mastX.forEach((mx, i) => ctx.lineTo(mx, deckY(mx) - mastH[i])); ctx.lineTo(-L * 0.47, deckY(-L * 0.47) - H * 0.5); ctx.stroke();
  ctx.restore();
  // masts
  mastX.forEach((mx, i) => pp(ctx, rect(mx - L * 0.006, deckY(mx) - mastH[i], L * 0.012, mastH[i]), '#6a4a30', { ink: 0.35, soft: 0 }));
  // bowsprit
  pp(ctx, capsule(L * 0.44, -H * 1.1, L * 0.68, -H * 1.8, L * 0.007, L * 0.004), '#6a4a30', { ink: 0.35, soft: 0 });
  // jibs
  const fm = mastX[0], ft = deckY(fm) - mastH[0];
  for (let j = 0; j < 2; j++) { const yt = ft + mastH[0] * (0.25 + j * 0.2), bx = L * (0.66 - j * 0.07), by = -H * (1.75 - j * 0.15); const bul = 0.03 * full * L; pp(ctx, custom((p) => { p.moveTo(fm + L * 0.01, yt); p.quadraticCurveTo((fm + bx) / 2 + bul, (yt + by) / 2 - bul * 0.3, bx, by); p.lineTo(fm + L * 0.02, deckY(fm) - mastH[0] * 0.18); p.closePath(); }, [fm, yt, bx + bul, by]), darken(sailC, 0.04), { soft: 0, ink: 0.3, shade: 0.25 }); }
  // square sails
  mastX.forEach((mx, i) => {
    const mh = mastH[i], base = deckY(mx), yards = [0.24, 0.5, 0.72, 0.9], widths = [0.3, 0.26, 0.2, 0.14].map((k) => k * L * (i === 1 ? 1 : 0.88));
    const n = o.reef ? 2 : 3;
    for (let s = 0; s < n; s++) {
      const yb = base - mh * yards[s], yt = base - mh * yards[s + 1], wb = widths[s] / 2, wt = widths[s + 1] / 2, bul = (yb - yt) * 0.18 * full, sag = (yb - yt) * 0.1 * full;
      const sail = custom((p) => { p.moveTo(mx - wt, yt); p.lineTo(mx + wt, yt); p.quadraticCurveTo(mx + wb + bul * 0.6, (yt + yb) / 2, mx + wb, yb - sag * 0.3); p.quadraticCurveTo(mx, yb + sag, mx - wb, yb - sag * 0.3); p.quadraticCurveTo(mx - wb + bul * 0.2, (yt + yb) / 2, mx - wt, yt); p.closePath(); }, [mx - wb, yt, mx + wb + bul, yb + sag]);
      paint(ctx, sail, { fill: sailC, soft: 0, shade: 0.35, ink: 0.3, inkColor: '#5a4a38' });
      ctx.save(); ctx.clip(sail.p); ctx.strokeStyle = rgba('#8a7a60', 0.35); ctx.lineWidth = inkW(ctx, 0.18); for (let k = 1; k < 4; k++) { const xx = mx - wb + (2 * wb * k) / 4; ctx.beginPath(); ctx.moveTo(xx * 0.98 + mx * 0.02, yt); ctx.quadraticCurveTo(xx + bul * 0.3, (yt + yb) / 2, xx, yb); ctx.stroke(); } ctx.restore();
      fp(ctx, rrect(mx - wt - L * 0.01, yt - L * 0.004, 2 * wt + L * 0.02, L * 0.008, L * 0.004), '#5a3d26', { ink: 0.25 });
    }
    if (o.reef) for (let s = 2; s < 4; s++) { const y = base - mh * yards[s + (s === 3 ? 0 : 1)], ww = widths[s] / 2; fp(ctx, rrect(mx - ww, y - L * 0.006, 2 * ww, L * 0.012, L * 0.006), darken(sailC, 0.15), { ink: 0.25 }); }
  });
  // hull
  const hull = custom((p) => { p.moveTo(L * 0.5, deckY(L * 0.5) - H * 0.05); p.quadraticCurveTo(L * 0.47, -H * 0.25, L * 0.37, 0); p.lineTo(-L * 0.41, 0); p.quadraticCurveTo(-L * 0.47, -H * 0.4, -L * 0.48, deckY(-L * 0.48) - H * 0.35); p.lineTo(-L * 0.34, deckY(-L * 0.34) - H * 0.35); p.lineTo(-L * 0.31, deckY(-L * 0.31)); for (let i = 1; i <= 12; i++) { const x = lerp(-L * 0.31, L * 0.5, i / 12); p.lineTo(x, deckY(x) - (i === 12 ? H * 0.05 : 0)); } p.closePath(); }, [-L * 0.48, -H * 1.6, L * 0.5, 0]);
  pp(ctx, hull, hullC, { soft: 0, shade: 0.4, rim: 0.2 });
  ctx.save(); ctx.clip(hull.p);
  ctx.fillStyle = o.stripe || '#d8b66a'; ctx.beginPath(); for (let i = 0; i <= 16; i++) { const x = lerp(-L * 0.5, L * 0.5, i / 16); i ? ctx.lineTo(x, deckY(x) + H * 0.3) : ctx.moveTo(x, deckY(x) + H * 0.3); } for (let i = 16; i >= 0; i--) { const x = lerp(-L * 0.5, L * 0.5, i / 16); ctx.lineTo(x, deckY(x) + H * 0.45); } ctx.fill();
  ctx.fillStyle = '#1d1512'; for (let i = 0; i < 10; i++) { const x = lerp(-L * 0.3, L * 0.36, i / 9); ctx.fillRect(x - L * 0.009, deckY(x) + H * 0.31, L * 0.018, H * 0.12); }
  ctx.fillStyle = rgba('#000', 0.2); ctx.fillRect(-L * 0.5, -H * 0.3, L, H * 0.3);
  ctx.restore();
  // flag
  const mi = nM === 2 ? 0 : 1, fx0 = mastX[mi], fy0 = deckY(fx0) - mastH[mi], fl = L * 0.06;
  ctx.save(); ctx.fillStyle = o.flag || '#b33a2e'; ctx.beginPath(); ctx.moveTo(fx0, fy0); for (let i = 0; i <= 8; i++) ctx.lineTo(fx0 - fl * i / 8, fy0 + Math.sin(i * 0.9 - t * 7) * fl * 0.08); for (let i = 8; i >= 0; i--) ctx.lineTo(fx0 - fl * i / 8, fy0 + fl * 0.5 + Math.sin(i * 0.9 - t * 7) * fl * 0.08); ctx.closePath(); ctx.fill(); ctx.restore();
  if (o.lamps) { const lx = -L * 0.45, ly = deckY(lx) - H * 0.5; glow(ctx, lx, ly, L * 0.08, '#ffb45c', 0.6); sparkle(ctx, lx, ly, L * 0.015, 0.8, '#ffd9a0'); }
};

// ---------- modern kit ----------
// phone: o.screen 'off' | 'alarm' | 'app' | 'chat' | 'home' (or o.draw(ctx, w, h, t) for your own screen), o.time ('7:00'),
// o.value ('-18'), o.progress (0..1), o.label, o.flat (lying on a table), o.case colour. 7.4 x 15.2 cm, origin bottom centre.
PROPS.phone = (ctx, o, t) => {
  const w = 7.4, h = 15.2, body = o.case || '#1c1e24';
  ctx.save(); if (o.flat) { ctx.transform(1, 0, -0.25, 0.4, 0, 0); contact(ctx, 12, 0.4, 0.4); }
  const shell = rrect(-w / 2, -h, w, h, 1.15); pp(ctx, shell, body, { gloss: 0.6, rim: 0.4 });
  const sx = -w / 2 + 0.38, sy = -h + 0.38, sw = w - 0.76, sh = h - 0.76, scr = rrect(sx, sy, sw, sh, 0.85);
  ctx.save(); ctx.clip(scr.p); ctx.translate(sx, sy);
  const mode = o.draw ? 'custom' : o.screen || 'home';
  if (mode === 'custom') o.draw(ctx, sw, sh, t);
  else if (mode === 'off') { const g = ctx.createLinearGradient(0, 0, sw, sh); g.addColorStop(0, '#0b0c10'); g.addColorStop(0.5, '#1a1d26'); g.addColorStop(1, '#07080b'); ctx.fillStyle = g; ctx.fillRect(0, 0, sw, sh); }
  else if (mode === 'alarm') {
    const g = ctx.createLinearGradient(0, 0, 0, sh); g.addColorStop(0, '#0f2a1f'); g.addColorStop(1, '#06120d'); ctx.fillStyle = g; ctx.fillRect(0, 0, sw, sh);
    const pulse = 0.5 + 0.5 * Math.sin(t * 6); glow(ctx, sw / 2, sh * 0.62, sw * 0.6, '#34d27a', 0.25 + 0.25 * pulse);
    core.text(ctx, o.time || '7:00', sw / 2, sh * 0.3, { size: sw * 0.36, color: '#eafff3', weight: 700, font: 'ToonHead, Arial, sans-serif' });
    core.text(ctx, o.label || 'ALARM', sw / 2, sh * 0.42, { size: sw * 0.09, color: '#9fe3bd' });
    ctx.fillStyle = '#2ec46f'; ctx.beginPath(); ctx.arc(sw / 2, sh * 0.66, sw * (0.13 + 0.03 * pulse), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.15); ctx.fillRect(sw * 0.2, sh * 0.82, sw * 0.6, sh * 0.055);
  } else if (mode === 'app') {
    const g = ctx.createLinearGradient(0, 0, 0, sh); g.addColorStop(0, '#173b2c'); g.addColorStop(1, '#0c2219'); ctx.fillStyle = g; ctx.fillRect(0, 0, sw, sh);
    core.text(ctx, o.label || 'TRACKER', sw / 2, sh * 0.08, { size: sw * 0.08, color: '#f3e2b0' });
    const k = clamp(o.progress ?? 0.7), cx = sw / 2, cy = sh * 0.3, r = sw * 0.3; ctx.lineCap = 'round';
    ctx.strokeStyle = rgba('#ffffff', 0.15); ctx.lineWidth = sw * 0.07; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ff9d3a'; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
    core.text(ctx, o.value || '-18', cx, cy, { size: sw * 0.2, color: '#ffffff' });
    for (let i = 0; i < 3; i++) { const yy = sh * (0.55 + i * 0.12); ctx.fillStyle = rgba('#ffffff', 0.08); ctx.fillRect(sw * 0.08, yy, sw * 0.84, sh * 0.09); ctx.fillStyle = i === 0 ? '#ff9d3a' : '#7fd39b'; ctx.fillRect(sw * 0.12, yy + sh * 0.06, sw * 0.76 * (0.5 + 0.15 * i), sh * 0.012); ctx.fillStyle = rgba('#ffffff', 0.5); ctx.fillRect(sw * 0.12, yy + sh * 0.02, sw * 0.3, sh * 0.015); }
  } else if (mode === 'chat') {
    ctx.fillStyle = '#10141c'; ctx.fillRect(0, 0, sw, sh); const R = RNG('chat', o.seed || 0);
    for (let i = 0; i < 6; i++) { const me = i % 2 === 1, bw = sw * R.r(0.4, 0.7), bh = sh * 0.07, yy = sh * (0.1 + i * 0.13); ctx.fillStyle = me ? '#2f7cf6' : '#2a2f3a'; ctx.beginPath(); ctx.roundRect(me ? sw - bw - sw * 0.06 : sw * 0.06, yy, bw, bh, bh * 0.45); ctx.fill(); }
  } else { const g = ctx.createLinearGradient(0, 0, sw, sh); g.addColorStop(0, '#3b5bdb'); g.addColorStop(1, '#9c36b5'); ctx.fillStyle = g; ctx.fillRect(0, 0, sw, sh); core.text(ctx, o.time || '9:41', sw / 2, sh * 0.18, { size: sw * 0.26, color: '#fff' }); for (let i = 0; i < 12; i++) { ctx.fillStyle = rgba('#ffffff', 0.85); ctx.beginPath(); ctx.roundRect(sw * (0.1 + (i % 4) * 0.21), sh * (0.4 + Math.floor(i / 4) * 0.12), sw * 0.15, sw * 0.15, sw * 0.04); ctx.fill(); } }
  ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'screen'; const sg = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh * 0.6); sg.addColorStop(0, 'rgba(255,255,255,0.14)'); sg.addColorStop(0.4, 'rgba(255,255,255,0)'); ctx.fillStyle = sg; ctx.fill(scr.p); ctx.restore();
  if (mode !== 'off' && o.glow !== false) glow(ctx, 0, -h / 2, h * 1.4, mode === 'alarm' || mode === 'app' ? '#7dffb6' : '#9cc4ff', 0.12);
  ctx.restore();
};
// mug: o.color, o.band (rim colour), o.steam (true), o.coffee colour
PROPS.mug = (ctx, o, t) => {
  const col = o.color || '#ebe6dc', w = 9, H = 10.5; contact(ctx, 14, 0.4, 0.22);
  pp(ctx, custom((p) => { p.moveTo(w / 2 - 0.3, -H * 0.82); p.bezierCurveTo(w / 2 + 4.4, -H * 0.85, w / 2 + 4.4, -H * 0.25, w / 2 - 0.3, -H * 0.3); p.lineTo(w / 2 - 0.3, -H * 0.42); p.bezierCurveTo(w / 2 + 2.6, -H * 0.42, w / 2 + 2.6, -H * 0.72, w / 2 - 0.3, -H * 0.7); p.closePath(); }, [w / 2 - 0.3, -H * 0.85, w / 2 + 4.4, -H * 0.25]), col);
  const body = custom((p) => { p.moveTo(-w / 2, -H); p.lineTo(-w / 2 + 0.3, -0.8); p.quadraticCurveTo(0, 0.4, w / 2 - 0.3, -0.8); p.lineTo(w / 2, -H); p.closePath(); }, [-w / 2, -H, w / 2, 0.4]);
  pp(ctx, body, col, { gloss: 0.3 });
  if (o.band !== false) { ctx.save(); ctx.clip(body.p); ctx.fillStyle = o.band || '#2c3f7c'; ctx.fillRect(-w / 2, -H, w, 1.1); ctx.restore(); }
  pp(ctx, ellipse(0, -H, w / 2, 1.4), o.band || '#2c3f7c', { shade: 0.1 }); fp(ctx, ellipse(0, -H + 0.25, w / 2 - 0.6, 1.0), o.coffee || '#3b2416', { ink: 0, key: 0.3 });
  if (o.steam !== false) wisps(ctx, 0, -H - 1, 4, 16, t, { amt: 0.28 });
};
// sticky note: o.color, o.w (7.6), o.text (scribbles if none), o.flat
PROPS.sticky = (ctx, o) => {
  const w = o.w ?? 7.6, col = o.color || '#f4df73'; ctx.save(); if (o.flat) ctx.transform(1, 0, -0.2, 0.45, 0, 0);
  const sh = custom((p) => { p.moveTo(-w / 2, -w); p.lineTo(w / 2, -w); p.lineTo(w / 2, -w * 0.18); p.quadraticCurveTo(w * 0.3, 0.2, w * 0.1, 0.1); p.lineTo(-w / 2, 0); p.closePath(); }, [-w / 2, -w, w / 2, 0.2]);
  pp(ctx, sh, col, { shade: 0.2, ink: 0.35 });
  if (o.text) core.text(ctx, o.text, 0, -w * 0.5, { size: w * 0.18, color: '#33302a', maxW: w * 0.85, font: '"Ink Free", "Comic Sans MS", cursive', weight: 700 }); else scribble(ctx, -w * 0.38, -w * 0.85, w * 0.76, w * 0.6, 'st' + (o.seed || 0), { rows: 3, color: 'rgba(40,50,110,0.6)', width: 0.22, amp: 0.5 });
  ctx.restore();
};
// calendar: o.checks (count), o.drawK (0..1 draws the last check), o.month, o.color (check colour)
PROPS.calendar = (ctx, o, t) => {
  const w = 42, H = 48, cols = 7, rows = 5, n = o.checks ?? 10, ck = o.color || '#2fa24f';
  const sheet = rect(-w / 2, -H, w, H); pp(ctx, sheet, '#f6f3ec', { shade: 0.15 });
  fp(ctx, rect(-w / 2, -H, w, 7), o.head || '#c94b3c', { ink: 0.3 }); core.text(ctx, o.month || 'DECEMBER', 0, -H + 3.6, { size: 3.2, color: '#fff' });
  for (let i = 0; i < 8; i++) fp(ctx, rrect(-w / 2 + 3 + i * 5.2, -H - 1.8, 1.2, 3.6, 0.6), METAL.steel, { ink: 0.2 });
  const gx = -w / 2 + 2, gy = -H + 9, cw = (w - 4) / cols, chh = (H - 11) / rows;
  ctx.save(); ctx.strokeStyle = rgba('#5a5a66', 0.45); ctx.lineWidth = 0.18; for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(gx, gy + r * chh); ctx.lineTo(gx + cw * cols, gy + r * chh); ctx.stroke(); } for (let c = 0; c <= cols; c++) { ctx.beginPath(); ctx.moveTo(gx + c * cw, gy); ctx.lineTo(gx + c * cw, gy + rows * chh); ctx.stroke(); } ctx.restore();
  for (let i = 0; i < Math.min(n, cols * rows); i++) {
    const r = Math.floor(i / cols), c = i % cols, cx = gx + c * cw + cw / 2, cy = gy + r * chh + chh / 2, k = i === n - 1 ? clamp(o.drawK ?? 1) : 1;
    const pts = [[cx - cw * 0.28, cy], [cx - cw * 0.06, cy + chh * 0.25], [cx + cw * 0.32, cy - chh * 0.32]];
    ctx.save(); ctx.strokeStyle = ck; ctx.lineWidth = 0.75; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(...pts[0]);
    if (k < 0.4) ctx.lineTo(lerp(pts[0][0], pts[1][0], k / 0.4), lerp(pts[0][1], pts[1][1], k / 0.4)); else { ctx.lineTo(...pts[1]); const k2 = (k - 0.4) / 0.6; ctx.lineTo(lerp(pts[1][0], pts[2][0], k2), lerp(pts[1][1], pts[2][1], k2)); }
    ctx.stroke(); ctx.restore();
  }
};
// notebook: spiral notebook lying flat (o.flat default true) with scribbled lines
PROPS.notebook = (ctx, o) => {
  const w = o.w ?? 21, H = o.height ?? 28; ctx.save(); if (o.flat !== false) { ctx.transform(1, 0, -0.18, 0.45, 0, 0); contact(ctx, w * 1.3, 0.35, 0.4); }
  pp(ctx, rect(-w / 2 + 0.5, -H + 0.5, w, H), '#2a2c34', { ink: 0.4 }); const pg = rect(-w / 2, -H, w, H); pp(ctx, pg, '#f4f1ea', { shade: 0.12 });
  scribble(ctx, -w / 2 + 2, -H + 3, w - 4, H - 5, 'nb' + (o.seed || 0), { gap: 1.6, color: 'rgba(30,30,45,0.75)', width: 0.22 });
  for (let i = 0; i < 12; i++) { ctx.save(); ctx.strokeStyle = '#3a3c44'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.ellipse(-w / 2 + 1.5 + i * (w - 3) / 11, -H, 0.5, 1.2, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  ctx.restore();
};
// laptop: o.open (0..1), o.screen colour, o.draw(ctx, w, h, t) for the screen
PROPS.laptop = (ctx, o, t) => {
  const w = 34, open = o.open ?? 1, sh = 22 * open; contact(ctx, w * 1.2, 0.4, 0.2);
  pp(ctx, poly([[-w / 2, 0], [w / 2, 0], [w / 2 - 3, -5], [-w / 2 + 3, -5]]), '#a9adb5', { gloss: 0.3 });
  if (open > 0.05) { const scr = poly([[-w / 2 + 3, -5], [w / 2 - 3, -5], [w / 2 - 3, -5 - sh], [-w / 2 + 3, -5 - sh]]); pp(ctx, scr, '#2a2d34'); ctx.save(); const inn = rect(-w / 2 + 4.2, -4.4 - sh + 1.2, w - 8.4, sh - 2); ctx.clip(inn.p); ctx.translate(inn.x0, inn.y0); if (o.draw) o.draw(ctx, inn.w, inn.h, t); else { const g = ctx.createLinearGradient(0, 0, 0, inn.h); g.addColorStop(0, o.screen || '#4c7bd9'); g.addColorStop(1, darken(o.screen || '#4c7bd9', 0.4)); ctx.fillStyle = g; ctx.fillRect(0, 0, inn.w, inn.h); } ctx.restore(); glow(ctx, 0, -5 - sh / 2, sh * 1.6, o.screen || '#8fb0ff', 0.12); }
};
// bed: o.w (200 long), o.blanket, o.sheet, o.headboard (wood), o.messy
PROPS.bed = (ctx, o, t) => {
  const w = o.w ?? 200, H = 52, bl = o.blanket || '#5f6f4c', sheet = o.sheet || '#ebe7df', wd = o.headboard || WOOD.mid;
  contact(ctx, w * 1.15, 0.45, 0.1);
  pp(ctx, rrect(-w / 2 - 6, -110, 12, 110, 3), wd); pp(ctx, rrect(-w / 2 - 2, -100, 8, 70, 2), lighten(wd, 0.1));
  fp(ctx, rect(-w / 2, -28, w, 28), darken(wd, 0.2), { ink: 0.35 });
  pp(ctx, rrect(-w / 2, -H, w, 26, 5), sheet, { shade: 0.2 });
  pp(ctx, blob(-w / 2 + 28, -H - 6, 26, 10, 'pil1', 8, 0.12), lighten(sheet, 0.05), { shade: 0.25 }); pp(ctx, blob(-w / 2 + 40, -H - 3, 22, 9, 'pil2', 8, 0.12), sheet, { shade: 0.25 });
  const R = RNG('bed', o.seed || 0), m = o.messy ? 7 : 3;
  const blanket = custom((p) => { p.moveTo(-w / 2 + 50, -H - 4); for (let i = 1; i <= 6; i++) p.quadraticCurveTo(-w / 2 + 50 + (i - 0.5) * (w - 50) / 6, -H - 4 - R.r(2, m), -w / 2 + 50 + i * (w - 50) / 6, -H - 4 - R.r(0, m * 0.6)); p.lineTo(w / 2 + 2, -H + 30); for (let i = 6; i >= 0; i--) p.quadraticCurveTo(-w / 2 + 50 + (i + 0.5) * (w - 50) / 6, -H + 34, -w / 2 + 44 + i * (w - 44) / 6, -H + 30); p.closePath(); }, [-w / 2 + 44, -H - 4 - m, w / 2 + 2, -H + 34]);
  pp(ctx, blanket, bl, { shade: 0.35 });
  ctx.save(); ctx.clip(blanket.p); ctx.strokeStyle = rgba(darken(bl, 0.45), 0.45); ctx.lineWidth = inkW(ctx, 0.3); for (let i = 0; i < 4; i++) { const x = -w / 2 + 70 + i * 32 + R.r(-6, 6); ctx.beginPath(); ctx.moveTo(x, -H - 2); ctx.quadraticCurveTo(x + 6, -H + 14, x - 2, -H + 30); ctx.stroke(); } ctx.restore();
};
// window: o.w (90), o.height (120), o.sky ('auto' follows the look | 'night' | 'day' | 'morning' | 'dusk'), o.city (skyline),
// o.curtains (colour or false), o.frame colour, o.moon. Origin at the bottom centre of the sill.
PROPS.window = (ctx, o, t, S) => {
  const w = o.w ?? 90, H = o.height ?? 120, fr = o.frame || '#e9e4da', name = o.sky && o.sky !== 'auto' ? o.sky : core.LOOK_NAME;
  const night = /night|lamp|fridge|storm/.test(name), warm = /morning|golden|dusk/.test(name);
  const gx0 = -w / 2 + 5, gy0 = -H + 5, gw = w - 10, gh = H - 12, glass = rect(gx0, gy0, gw, gh);
  ctx.save(); ctx.clip(glass.p);
  const sky = night ? ['#0a1330', '#1d3364'] : name === 'morning' ? ['#f7c98a', '#fff0d0'] : name === 'golden' || name === 'dusk' ? ['#e98f5a', '#f9cf8f'] : ['#7fb6e6', '#dcedf7'];
  core.vgrad(ctx, gx0, gy0, gw, gh, sky);
  const R = RNG('win', o.seed || 0);
  if (night) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 14; i++) { const s = R.r(0.25, 0.6); ctx.fillRect(gx0 + R.f() * gw, gy0 + R.f() * gh * 0.6, s, s); } if (o.moon !== false) { glow(ctx, gx0 + gw * 0.72, gy0 + gh * 0.22, gw * 0.4, '#cfe0ff', 0.35); fp(ctx, circle(gx0 + gw * 0.72, gy0 + gh * 0.22, gw * 0.08), '#f1f3e6', { ink: 0 }); } }
  else if (warm) glow(ctx, gx0 + gw * 0.3, gy0 + gh * 0.75, gw * 0.9, '#fff2c0', 0.7);
  if (o.city !== false) { ctx.fillStyle = night ? '#0c1428' : rgba(warm ? '#c98f6a' : '#8fa6bd', 0.85); let x = gx0 - 4; while (x < gx0 + gw) { const bw = R.r(8, 18), bh = R.r(0.12, 0.42) * gh; ctx.fillRect(x, gy0 + gh - bh, bw, bh); if (night) { ctx.save(); ctx.fillStyle = 'rgba(255,214,140,0.85)'; for (let k = 0; k < 6; k++) if (R.f() < 0.5) ctx.fillRect(x + R.r(1, bw - 3), gy0 + gh - bh + R.r(2, bh - 4), 1.4, 1.8); ctx.restore(); } x += bw + R.r(0.5, 3); } }
  ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'screen'; const gl = ctx.createLinearGradient(gx0, gy0, gx0 + gw, gy0 + gh); gl.addColorStop(0, 'rgba(255,255,255,0.12)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); ctx.fillStyle = gl; ctx.fill(glass.p); ctx.restore();
  const frame = custom((p) => { p.rect(-w / 2, -H, w, H - 4); p.rect(gx0 + gw, gy0, -gw, gh); }, [-w / 2, -H, w / 2, -4]);
  ctx.save(); ctx.fillStyle = fr; ctx.fill(frame.p, 'evenodd'); ctx.lineWidth = inkW(ctx, 0.35); ctx.strokeStyle = mix(fr, LIGHT.ink, 0.55); ctx.stroke(frame.p); ctx.restore();
  fp(ctx, rect(-1.6, gy0, 3.2, gh), fr, { ink: 0.3 }); fp(ctx, rect(gx0, gy0 + gh * 0.45, gw, 3.2), fr, { ink: 0.3 });
  pp(ctx, rect(-w / 2 - 5, -6, w + 10, 6), lighten(fr, 0.05), { shade: 0.2 });
  if (o.curtains) for (const s of [-1, 1]) { const cx = s * (w / 2 + 6); pp(ctx, custom((p) => { p.moveTo(cx - s * 2, -H - 12); p.lineTo(cx + s * 14, -H - 12); p.quadraticCurveTo(cx + s * 10, -H * 0.5, cx + s * 16, 2); p.lineTo(cx - s * 8, 2); p.quadraticCurveTo(cx - s * 4, -H * 0.5, cx - s * 2, -H - 12); p.closePath(); }, [cx - 16, -H - 12, cx + 16, 2]), o.curtains === true ? '#b9a07a' : o.curtains, { shade: 0.3 }); }
};
// door: o.w (90), o.height (205), o.open (0..1), o.color, o.spill (colour of the light behind an open door)
PROPS.door = (ctx, o) => {
  const w = o.w ?? 90, H = o.height ?? 205, col = o.color || '#d8cfc0', open = clamp(o.open ?? 0);
  if (open > 0) { ctx.save(); const g = ctx.createLinearGradient(0, -H, 0, 0); g.addColorStop(0, o.spill || '#ffb45a'); g.addColorStop(1, darken(o.spill || '#ffb45a', 0.25)); ctx.fillStyle = g; ctx.fillRect(-w / 2, -H, w, H); glow(ctx, 0, -H * 0.4, H * 0.9, o.spill || '#ffb45a', 0.45); ctx.restore(); }
  const dw = w * (1 - open * 0.82), leaf = poly([[-w / 2, -H], [-w / 2 + dw, -H - open * 8], [-w / 2 + dw, open * 6], [-w / 2, 0]]);
  pp(ctx, leaf, col, { shade: 0.25 });
  if (open < 0.6) { ctx.save(); ctx.clip(leaf.p); ctx.strokeStyle = rgba(darken(col, 0.35), 0.6); ctx.lineWidth = inkW(ctx, 0.3); for (const [px, py, pw, ph] of [[0.12, 0.08, 0.32, 0.38], [0.56, 0.08, 0.32, 0.38], [0.12, 0.54, 0.32, 0.38], [0.56, 0.54, 0.32, 0.38]]) ctx.strokeRect(-w / 2 + dw * px, -H + H * py, dw * pw, H * ph); ctx.restore(); pp(ctx, circle(-w / 2 + dw * 0.88, -H * 0.48, 2.2), METAL.brass, { gloss: 0.7 }); }
  const fr = custom((p) => { p.rect(-w / 2 - 7, -H - 7, w + 14, H + 7); p.rect(w / 2, -H, -w, H); }, [-w / 2 - 7, -H - 7, w / 2 + 7, 0]);
  ctx.save(); ctx.fillStyle = lighten(col, 0.1); ctx.fill(fr.p, 'evenodd'); ctx.lineWidth = inkW(ctx, 0.35); ctx.strokeStyle = mix(col, LIGHT.ink, 0.55); ctx.stroke(fr.p); ctx.restore();
};
// plant: potted plant. o.tall (55), o.pot colour, o.leaf colour, o.seed
PROPS.plant = (ctx, o) => {
  const H = o.tall ?? 55, leaf = o.leaf || '#4f8a4a', R = RNG('plant', o.seed || 0); contact(ctx, 30, 0.35, 0.2);
  for (let i = 0; i < 11; i++) { const a = -Math.PI / 2 + R.r(-1.1, 1.1), len = H * R.r(0.45, 0.8), x = Math.cos(a) * len * 0.6, y = -H * 0.35 + Math.sin(a) * len; const lf = custom((p) => { p.moveTo(0, -H * 0.32); p.quadraticCurveTo(x * 0.5 + 6, (y - H * 0.32) / 2, x, y); p.quadraticCurveTo(x * 0.5 - 6, (y - H * 0.32) / 2, 0, -H * 0.32); p.closePath(); }, [Math.min(0, x) - 6, Math.min(y, -H * 0.32), Math.max(0, x) + 6, -H * 0.3]); pp(ctx, lf, mix(leaf, i % 2 ? '#7fb25a' : '#2f5f3a', 0.3), { soft: 0, ink: 0.35 }); }
  pp(ctx, poly([[-13, -H * 0.34], [13, -H * 0.34], [10, 0], [-10, 0]]), o.pot || '#c06a45'); fp(ctx, rect(-14, -H * 0.36, 28, 4), lighten(o.pot || '#c06a45', 0.08), { ink: 0.35 });
};
// fridge: o.open (0..1), o.w (76), o.height (180), o.color. Open shows lit shelves with jars and bottles.
PROPS.fridge = (ctx, o, t) => {
  const w = o.w ?? 76, H = o.height ?? 180, col = o.color || '#dfe5ea', open = clamp(o.open ?? 0);
  contact(ctx, w * 1.2, 0.4, 0.12);
  const box = rect(-w / 2, -H, w, H); pp(ctx, box, darken(col, 0.08));
  if (open > 0) {
    const inn = rect(-w / 2 + 4, -H + 4, w - 8, H - 10); ctx.save(); ctx.clip(inn.p); core.vgrad(ctx, inn.x0, inn.y0, inn.w, inn.h, ['#f4fbff', '#cfe6f5', '#9cc3dc']);
    const R = RNG('fr', o.seed || 0);
    for (let s = 0; s < 4; s++) { const sy = -H + 30 + s * 36; fp(ctx, rect(inn.x0, sy, inn.w, 2), '#e8f4fb', { ink: 0.2 }); let x = inn.x0 + 3; while (x < inn.x1 - 8) { const kind = R.i(0, 2), cw = kind === 0 ? R.r(7, 11) : R.r(5, 7), ch = kind === 0 ? R.r(9, 14) : R.r(16, 24), c = R.pick(['#7a3f2c', '#c9a24a', '#4f7a3a', '#a33b2e', '#d9d2c0', '#3b5f8a']); if (kind === 0) { fp(ctx, rrect(x, sy - ch, cw, ch, 1.5), c, { ink: 0.3 }); fp(ctx, rect(x - 0.5, sy - ch - 2.5, cw + 1, 3), darken(c, 0.2), { ink: 0.25 }); } else fp(ctx, custom((p) => { p.moveTo(x, sy); p.lineTo(x, sy - ch * 0.62); p.quadraticCurveTo(x + cw * 0.1, sy - ch * 0.78, x + cw * 0.35, sy - ch * 0.82); p.lineTo(x + cw * 0.35, sy - ch); p.lineTo(x + cw * 0.65, sy - ch); p.lineTo(x + cw * 0.65, sy - ch * 0.82); p.quadraticCurveTo(x + cw * 0.9, sy - ch * 0.78, x + cw, sy - ch * 0.62); p.lineTo(x + cw, sy); p.closePath(); }, [x, sy - ch, x + cw, sy]), c, { ink: 0.3, key: 0.5 }); x += cw + R.r(1, 4); } }
    ctx.restore();
    glow(ctx, 0, -H * 0.55, H * 0.8, '#d8f0ff', 0.45 * open); glow(ctx, 0, -H + 10, w * 0.4, '#ffffff', 0.6 * open);
    const dw = w * 0.35 * open + 6, door = poly([[w / 2, -H], [w / 2 + dw, -H - 8], [w / 2 + dw, 6], [w / 2, 0]]); pp(ctx, door, col, { gloss: 0.3 });
    ctx.save(); ctx.clip(door.p); for (let s = 0; s < 4; s++) fp(ctx, rect(w / 2 + 2, -H + 30 + s * 38, dw - 3, 9), '#eef6fb', { ink: 0.25 }); ctx.restore();
  } else {
    pp(ctx, rect(-w / 2, -H, w, H * 0.32), col, { gloss: 0.25 }); pp(ctx, rect(-w / 2, -H * 0.68 + 1.5, w, H * 0.68 - 1.5), col, { gloss: 0.25 });
    for (const [y0, y1] of [[-H * 0.92, -H * 0.74], [-H * 0.62, -H * 0.38]]) pp(ctx, rrect(w / 2 - 9, y0, 3, y1 - y0, 1.5), '#a8b0b8', { gloss: 0.5 });
  }
};
