// The Gold Rush's first millionaire sold the shovels (toon-pov example). 24 shots from 13 voice lines.
// Framing: S.cam.frame() keeps people and held props centred in the safe area of both formats; props sit in the hands
// with grips (wrap / pinch / hook) and the hands rest on tables with the 'table' pose.
// Facts and sources: sources.md in this folder.
// (Polk confirmed gold Dec 5 1848; ~5 months at sea around South America; ~300,000 people came; panning: dense gold
// sinks; most found little; Sam Brannan bought up picks, shovels and pans, paid 20 cents a pan and sold it for $15,
// became California's first millionaire.)
const { scenes, split, core } = TOON;
const { paint, flat, ellipse, circle, rrect, rect, poly, curve, capsule, blob, custom, line, glow, vgrad, text, RNG, noise1, lerp, span, mix, rgba, darken } = core;

split('hook', 'December', 1, 'paper');
split('hook', 'President', 1, 'face');
split('hook', "There's", 1, 'cabin');
split('borrow', 'borrowed', 1, 'ticket');
split('sea', 'around', 1, 'seasick');
split('crowd', 'same', 1, 'elbows');
split('pan', 'swirling', 1, 'swirl');
split('heavy', 'sand', 1, 'wash');
split('brannan', 'shovel', 1, 'stock');
split('price', 'sold', 1, 'sale');
split('payoff', 'the', 1, 'smile');

// ---------- the two characters ----------
const YOU = { outfit: 'farmer1840', hair: 'messy', hairColor: 'brown', beard: 'stubble', eyes: 'hazel', skin: 'light', seed: 'you' };
const SAM = { outfit: 'merchant1840', hair: 'sidepart', hairColor: 'black', beard: 'merchant', nose: 'long', jaw: 'narrow', eyes: 'dark', skin: 'fair', seed: 'sam' };

// ---------- shared painted helpers ----------
const SERIF = 'Georgia, "Times New Roman", serif';
function planks(c, x0, y0, w, h, o = {}) {
  const R = RNG('planks', o.seed ?? 1), n = Math.ceil(h / (o.plank ?? 14)), ph = h / n, base = o.color || '#7b5234';
  for (let i = 0; i < n; i++) {
    const col = mix(base, i % 2 ? '#5e3c25' : '#8a5e3c', R.r(0.1, 0.35)), y = y0 + i * ph;
    c.save(); c.fillStyle = col; c.fillRect(x0, y, w, ph);
    c.strokeStyle = rgba('#2a1a10', 0.18); c.lineWidth = 0.25;
    for (let g = 0; g < 4; g++) { const gy = y + R.r(0.15, 0.85) * ph; c.beginPath(); c.moveTo(x0, gy); for (let x = x0; x <= x0 + w; x += 12) c.lineTo(x, gy + Math.sin(x * 0.03 + g + i) * 0.6); c.stroke(); }
    c.fillStyle = rgba('#1c110a', 0.55); c.fillRect(x0, y + ph - 0.45, w, 0.45);
    c.restore();
  }
}
// newspaper page, top-left at (x, y), width w (height 1.38 w)
function newspaper(c, x, y, w, o = {}) {
  const h = w * 1.38, ink = '#2b2320';
  paint(c, rect(x, y, w, h), { fill: o.paper || '#efe4c9', shade: 0.15, key: 0.25, ink: 0.5 });
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const R = RNG('paper', o.seed ?? 1);
  for (let i = 0; i < 18; i++) { c.fillStyle = rgba('#b89a62', R.r(0.03, 0.08)); c.beginPath(); c.arc(x + R.f() * w, y + R.f() * h, R.r(0.5, 3) * w / 40, 0, 7); c.fill(); }
  const u = w / 40;
  text(c, 'THE VALLEY GAZETTE', x + w / 2, y + 3.4 * u, { size: 3.1 * u, font: SERIF, weight: 700, color: ink, maxW: w * 0.9 });
  c.fillStyle = ink; c.fillRect(x + 2 * u, y + 5.6 * u, w - 4 * u, 0.25 * u); c.fillRect(x + 2 * u, y + 7.6 * u, w - 4 * u, 0.12 * u);
  text(c, 'DECEMBER 1848', x + w / 2, y + 6.6 * u, { size: 1.05 * u, font: SERIF, weight: 600, color: ink });
  text(c, "THE PRESIDENT'S MESSAGE", x + w / 2, y + 9.6 * u, { size: 1.9 * u, font: SERIF, weight: 700, color: ink, maxW: w * 0.86 });
  text(c, 'GOLD', x + w / 2, y + 15.4 * u, { size: 8.6 * u, font: SERIF, weight: 900, color: ink, maxW: w * 0.9 });
  text(c, 'IN CALIFORNIA', x + w / 2, y + 21 * u, { size: 2.5 * u, font: SERIF, weight: 700, color: ink, maxW: w * 0.8 });
  const cols = 3, gw = (w - 4 * u - (cols - 1) * 1.2 * u) / cols;
  for (let k = 0; k < cols; k++) {
    const cx = x + 2 * u + k * (gw + 1.2 * u);
    for (let ly = y + 24 * u; ly < y + h - 2 * u; ly += 1.05 * u) { const lw = gw * (R.f() < 0.12 ? R.r(0.35, 0.8) : R.r(0.92, 1)); c.fillStyle = rgba(ink, 0.55); c.fillRect(cx, ly, lw, 0.42 * u); }
    if (k < cols - 1) { c.fillStyle = rgba(ink, 0.5); c.fillRect(cx + gw + 0.55 * u, y + 23.4 * u, 0.1 * u, h - 25.5 * u); }
  }
  c.restore();
}
function coin(c, x, y, r, gold = true, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot);
  const base = gold ? '#e0b44c' : '#c9ccd2';
  paint(c, circle(0, 0, r), { fill: base, gloss: 0.8, ink: 0.55, shade: 0.35 });
  c.strokeStyle = rgba(darken(base, 0.35), 0.8); c.lineWidth = r * 0.07; c.beginPath(); c.arc(0, 0, r * 0.78, 0, 7); c.stroke();
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 - Math.PI / 2; c.fillStyle = rgba(darken(base, 0.4), 0.7); c.beginPath(); c.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.06, 0, 7); c.fill(); }
  c.fillStyle = rgba(darken(base, 0.45), 0.75); c.font = `800 ${r * 0.62}px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(gold ? '$' : '1', 0, r * 0.04);
  c.restore();
}
function lampTop(c, x, y, t) {
  const fl = 1 + noise1(t * 7, 'lampflick') * 0.06;
  glow(c, x, y, 95 * fl, '#ff9a2e', 0.5);
  paint(c, circle(x, y, 9), { fill: '#a87a32', gloss: 0.6, ink: 0.6 });
  paint(c, circle(x, y, 6.4), { fill: '#7a5a2a', shade: 0.2, ink: 0.4 });
  c.save(); c.globalAlpha = 0.85; c.strokeStyle = '#ffd98a'; c.lineWidth = 1.3; c.beginPath(); c.arc(x, y, 5, 0, 7); c.stroke(); c.restore();
  glow(c, x, y, 5.5 * fl, '#ffe08a', 1); glow(c, x, y, 16 * fl, '#ffc45a', 0.85); glow(c, x, y, 34 * fl, '#ff9a2e', 0.5);
}
function mugTop(c, x, y) {
  paint(c, circle(x, y, 4.6), { fill: '#9da3ab', gloss: 0.6, ink: 0.6 });
  flat(c, circle(x, y, 3.7), '#3b2618'); flat(c, ellipse(x - 1.1, y - 1.2, 1.2, 0.6, -0.6), rgba('#ffd9a0', 0.35));
  paint(c, capsule(x + 4.4, y, x + 7.2, y, 0.9), { fill: '#8d939b', ink: 0.5 });
}
// gold pan from above, rim radius r
function panTop(c, x, y, r, o = {}) {
  const t = o.t ?? 0;
  paint(c, circle(x, y, r), { fill: '#4a423b', gloss: 0.5, ink: 0.8 });
  c.save(); c.beginPath(); c.arc(x, y, r * 0.86, 0, 7); c.clip();
  vgrad(c, x - r, y - r, 2 * r, 2 * r, ['#3a322c', '#2b2420']);
  c.strokeStyle = rgba('#6b6058', 0.5); c.lineWidth = r * 0.012; for (let k = 0.3; k < 0.86; k += 0.11) { c.beginPath(); c.arc(x, y, r * k, 0, 7); c.stroke(); }
  const sx = o.sedX ?? 0, sy = o.sedY ?? 0.25;
  flat(c, blob(x + sx * r, y + sy * r, r * 0.42, r * 0.3, 'sed', 11, 0.25), rgba('#6d5a40', o.sed ?? 0.9));
  const R = RNG('grains', o.seed ?? 1);
  for (let i = 0; i < (o.grains ?? 90); i++) { const a = R.f() * 7, d = Math.sqrt(R.f()) * r * 0.4, sw = (o.swirl ?? 0) * (1 - d / r) * 2.2; c.fillStyle = R.f() < 0.4 ? '#22201f' : '#a08a64'; c.fillRect(x + sx * r + Math.cos(a + sw) * d, y + sy * r + Math.sin(a + sw) * d * 0.75, r * 0.012, r * 0.012); }
  c.fillStyle = rgba('#7fb0b8', 0.22); c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.lineWidth = r * 0.012;
  for (let k = 0; k < 4; k++) { const ph = (k * 0.23 + t * 0.35) % 0.75, rr = r * (0.18 + ph), a0 = k * 1.7 + t * 0.8; c.strokeStyle = rgba('#e8f6ff', 0.18 * (1 - ph / 0.75)); c.beginPath(); c.ellipse(x + r * 0.05, y - r * 0.05, rr, rr * 0.92, 0, a0, a0 + 2.2); c.stroke(); }
  for (const f of o.flakes || []) {
    const fx = x + f[0] * r, fy = y + f[1] * r, s = (f[2] ?? 1) * r * 0.03, tw = 0.5 + 0.5 * Math.sin(t * 5 + f[0] * 20 + f[1] * 13);
    flat(c, ellipse(fx, fy, s * 1.3, s * 0.8, f[3] ?? 0.4), '#f2c14e'); glow(c, fx, fy, s * (3 + 4 * tw), '#fff1a8', 0.5 + 0.4 * tw);
  }
  c.restore();
  c.save(); c.strokeStyle = rgba('#d8cbb8', 0.35); c.lineWidth = r * 0.03; c.beginPath(); c.arc(x, y, r * 0.93, Math.PI * 1.05, Math.PI * 1.7); c.stroke(); c.restore();
}
function priceTag(c, x, y, label, t, o = {}) {
  c.save(); c.translate(x, y); c.rotate(Math.sin(t * 2.2) * 0.12);
  line(c, [[0, -12], [0, -4.5]], { color: '#4a3a2a', width: 0.25 });
  paint(c, custom((p) => { p.moveTo(-5, -4.5); p.lineTo(5, -4.5); p.lineTo(5, 5); p.lineTo(-5, 5); p.closePath(); }, [-5, -4.5, 5, 5]), { fill: '#f0e3c4', ink: 0.5, shade: 0.2 });
  c.fillStyle = '#2b2320'; c.beginPath(); c.arc(0, -3, 0.55, 0, 7); c.fill();
  text(c, label, 0, 1.2, { size: o.size ?? 4.4, font: SERIF, weight: 800, color: o.color || '#2b2320', maxW: 9 });
  c.restore();
}
// held props. A pan seen at an angle, rim radius r, with its rim ends at (-r, 0) and (r, 0): the grip anchors.
const PAN_R = 17;
function panSide(c, t, flakes = 0, r = PAN_R) {
  paint(c, ellipse(0, r * 0.1, r * 0.8, r * 0.26), { fill: '#3e3731', ink: 0.5, shade: 0.3, soft: 0 });
  paint(c, ellipse(0, 0, r, r * 0.33), { fill: '#5b5148', ink: 0.6, shade: 0.3, soft: 0, gloss: 0.35 });
  paint(c, ellipse(0, r * 0.03, r * 0.8, r * 0.23), { fill: '#7d6f5f', ink: 0.25, shade: 0.2, soft: 0 });
  flat(c, ellipse(0, r * 0.04, r * 0.7, r * 0.17), rgba('#9fc8cc', 0.45));
  for (let i = 0; i < flakes; i++) { const a = t * 2 + i * 1.9, fx = Math.cos(a) * r * 0.35, fy = r * 0.05 + Math.sin(a) * r * 0.08; c.fillStyle = '#ffd54a'; c.fillRect(fx, fy, 0.9, 0.6); glow(c, fx, fy, 2.2, '#fff1a8', 0.6); }
}
const heldPan = (flakes = 0) => (c, t) => panSide(c, t, flakes);
const PAN_ANCHORS = [[-PAN_R, 0], [PAN_R, 0]];
// a pan seen face-on, hanging from its rim (anchor at the top of the rim)
function panFace(c, t, r = 15) {
  paint(c, circle(0, r, r), { fill: '#4f463e', ink: 0.6, shade: 0.3, soft: 0, gloss: 0.3 });
  paint(c, circle(0, r, r * 0.8), { fill: '#3a332d', ink: 0.3, shade: 0.2, soft: 0 });
  c.save(); c.strokeStyle = rgba('#8a7c6c', 0.5); c.lineWidth = r * 0.03; c.beginPath(); c.arc(0, r, r * 0.9, Math.PI * 1.1, Math.PI * 1.6); c.stroke(); c.restore();
}
// POV: the paper's side edges sit in the two pinch grips (info.span = distance between them)
const heldPaper = (c, t, info) => { const w = Math.max(30, info.span || 30); newspaper(c, -w / 2, -w * 0.78, w); };
// travel bag hanging from its handle; anchor = top of the handle (0, 0)
function bag(c) {
  line(c, [[-6, 2.5], [-5, -0.6], [5, -0.6], [6, 2.5]], { width: 1.2, color: '#3a2418' });
  paint(c, rrect(-13, 2, 26, 20, 5), { fill: '#7a3b2e', ink: 0.6 });
  paint(c, rrect(-13, 8, 26, 3, 1), { fill: '#c9a46a', ink: 0.4 });
}

// ---------- 1 HOOK: extreme close-up, the news hits ----------
scenes.hook = (S) => {
  S.look('lamp');
  S.set('studio', { color: ['#111833', '#262c4e'], bokeh: true });
  S.draw((c, t) => glow(c, 70, -175, 70, '#ffb35a', 0.5 + noise1(t * 6, 'hk') * 0.05), { depth: 0.7 });
  const you = S.char({ ...YOU, hat: null, turn: 0.15 });
  you.expr('tired', 0).expr('surprised', 'POV', 0.25).look(0.15, 0.35, 0).look(0.05, -0.05, 0.9, 0.2).head({ nod: -2 }, 'POV', 0.4);
  S.cam.frame(you, { shot: 'xcu', fill: 0.56, move: 'in', amt: 0.14, ease: 'out' });
  S.captions({ y: 0.74 });
};

// ---------- 2 PAPER: POV hands hold the news by its edges ----------
scenes.paper = (S) => {
  S.look('lamp');
  S.draw((c) => { vgrad(c, -400, -400, 800, 380, ['#141b38', '#2a2f52']); planks(c, -400, -20, 800, 300, { color: '#4e3424', plank: 22, seed: 4 }); }, { depth: 0.8, blur: 4 });
  S.draw((c, t) => glow(c, -70, -110, 160, '#ffb35a', 0.55 + noise1(t * 6, 'pp') * 0.05), { depth: 0.85 });
  const h = S.char({ kind: 'hands', pose: 'hold', poseOpts: S.wide ? { w: 0.15, y: 0.64 } : { w: 0.33, y: 0.6 }, size: S.wide ? 0.19 : 0.2, outfit: 'farmer1840', skin: 'light' });
  h.hold(heldPaper, { hand: 'both', grip: 'pinch', name: 'newspaper' });
  S.callout('1848', { at: '1848', y: S.wide ? 0.14 : 0.13, x: S.wide ? 0.2 : 0.5, size: 0.11 });
  S.cam.move({ from: { x: 0, y: -100, h: 200, rot: -2 }, to: { x: 0, y: -100, h: 186, rot: 1 } });
  S.captions({ y: S.wide ? 0.88 : 0.86 - 0.1 });
};

// ---------- 3 FACE: shock turns to awe ----------
scenes.face = (S) => {
  S.look('lamp');
  S.set('cabin', { table: false, chair: false, lampLit: true, blur: 4 });
  const you = S.char({ ...YOU, hat: null, turn: 0.35 });
  you.expr('shock', 0).expr('awe', 'confirmed', 0.45).look(-0.2, 0.15, 0).look(0.1, -0.15, 'confirmed', 0.3).head({ tilt: 3 }, 'confirmed', 0.4);
  S.cam.frame(you, { shot: 'cu', move: 'in', amt: 0.12 });
};

// ---------- 4 CABIN: he stands up at the table ----------
scenes.cabin = (S) => {
  S.look('lamp');
  const A = S.set('cabin', { lampLit: true });
  const you = S.char({ ...YOU, hat: null, x: A.seat.x, y: A.seat.y, stance: 'sit', turn: -0.25, pose: 'table', poseOpts: { top: A.table.top }, armsDepth: 1.004 });
  you.stance('stand', 'gold', 0.5).expr('awe', 0).expr('hope', 'gold', 0.4).look(0.3, -0.2, 0).look(0.1, -0.35, 'gold', 0.3);
  S.prop('newspaper', { x: A.table.x - 14, y: A.table.top + 6, mode: 'flat', headline: 'GOLD\nIN CALIFORNIA', date: 'DECEMBER 1848', depth: 1.003 });
  S.cam.frame(you, { shot: 'ms', move: 'in', amt: 0.08 });
};

// ---------- 5 READ: top-down table, the news twice by lamplight ----------
scenes.read = (S) => {
  S.look('lamp');
  S.draw((c, t) => {
    planks(c, -160, -140, 320, 280, { color: '#6e4a30', plank: 15, seed: 3 });
    c.save(); c.translate(1, 4); c.rotate(-0.07); newspaper(c, -17, -23.5, 34); c.restore();
    mugTop(c, 17, -33); lampTop(c, -14, -36, t);
    for (let i = 0; i < 3; i++) { c.save(); c.translate(-20 + i * 2.2, 33 + i * 1.5); c.rotate(0.4 + i * 0.25); c.fillStyle = '#d9b98a'; c.fillRect(-2.6, -0.2, 5.2, 0.4); c.fillStyle = '#7a2a1a'; c.beginPath(); c.arc(2.7, 0, 0.42, 0, 7); c.fill(); c.restore(); }
  });
  S.subject([-17, -20, 19, 29], { name: 'newspaper' });
  S.layer(5, (c) => { const g = c.createRadialGradient(S.W * 0.4, S.H * 0.3, S.H * 0.05, S.W * 0.5, S.H * 0.5, S.H * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(6,8,20,0.55)'); c.fillStyle = g; c.fillRect(0, 0, S.W, S.H); }, { screen: true });
  S.cam.move({ from: { x: 0, y: 2, h: 100, rot: -3 }, to: { x: 1, y: 3, h: 90, rot: 2 }, ease: 'inOut' });
};

// ---------- 6 DAWN: spring morning, bag in hand, out the door ----------
scenes.borrow = (S) => {
  S.look('morning');
  S.set('cabin', { table: false, chair: false, door: { x: -150, open: 1 }, dust: true });
  const you = S.char({ ...YOU, x: -30, y: 20, turn: -0.55, pose: 'hold-one', poseOpts: { dx: 6, y: 52, fwd: 0 } });
  you.hold(bag, { hand: 'R', grip: 'hook', name: 'bag' });
  you.expr('determined', 0).look(-0.3, 0, 0).move({ to: [-100, 14], t0: 0.05, t1: S.dur + 0.2, gait: 'walk' });
  S.cam.frame(you, { shot: 'fs', move: 'left', amt: 0.04 });
};

// ---------- 7 TICKET: coins across the table for a passage west ----------
scenes.ticket = (S) => {
  S.look('morning', { grade: { tint: '#ffb14d', amt: 0.2, mode: 'soft-light' } });
  S.draw((c, t) => {
    planks(c, -120, -120, 240, 240, { color: '#80563a', plank: 13, seed: 5 });
    c.save(); c.translate(-4, -6); c.rotate(-0.06);
    paint(c, rect(-22, -9, 44, 18), { fill: '#f1e6cc', shade: 0.12, ink: 0.55 });
    c.strokeStyle = rgba('#7a2a1a', 0.85); c.lineWidth = 0.35; c.strokeRect(-20.5, -7.5, 41, 15);
    text(c, 'PASSAGE', 0, -4, { size: 4.2, font: SERIF, weight: 800, color: '#7a2a1a' });
    text(c, 'TO SAN FRANCISCO', 0, 0.6, { size: 2.2, font: SERIF, weight: 700, color: '#2b2320' });
    text(c, 'VIA CAPE HORN  \u2022  ONE BERTH', 0, 4.4, { size: 1.35, font: SERIF, weight: 600, color: '#4a3c34' });
    for (let i = 0; i < 8; i++) { c.fillStyle = '#f1e6cc'; c.beginPath(); c.arc(-22, -7.5 + i * 2.15, 0.55, 0, 7); c.fill(); }
    c.restore();
    // the coins slide in, slow down and settle with a small bounce
    const R = RNG('coins', 2);
    for (let i = 0; i < 9; i++) { const lag = i * 0.03, kk = core.EASE.back(span(t, lag, Math.min(1.3, S.dur * 0.65) + lag, 'linear')), bx = lerp(-60, -6, kk) + R.r(-14, 14), by = 16 + R.r(-5, 6); coin(c, bx + i * 2.2, by, 3.1, i % 3 !== 0, R.r(-1, 1) + (1 - kk) * 2); }
  });
  S.subject([-26, -15, 22, 23], { name: 'ticket' });
  S.fx('shafts', { x: 60, y: -120, angle: 25, amt: 0.35 });
  S.fx('dust', { count: 30 });
  S.cam.frame([[-27, -16, 23, 24]], { shot: 'fs', fill: 0.42, move: 'in', amt: 0.1, rot: 2, rotTo: 0 });
};

// ---------- 8 STORM: five months at sea ----------
scenes.sea = (S) => {
  S.look('storm');
  S.set('sea', { lightning: [0.15, 'sea'], ship: true });
  S.callout('5 MONTHS', { at: 'Five', y: 0.2 });
  S.cam.move({ from: { x: 0, y: -200, h: S.wide ? 700 : 900 }, to: { x: 0, y: -190, h: S.wide ? 640 : 820 } }).shake(0.5);
};

// ---------- 9 SEASICK: on deck, one hand on a rope ----------
scenes.seasick = (S) => {
  S.look('storm');
  const A = S.set('sea', { deck: true, roll: 4, rain: true });
  const you = S.char({ ...YOU, hat: null, x: 0, y: A.deckY, turn: 0.4, pose: 'hold-one', poseOpts: { dx: 30, y: -24, fwd: 0 } });
  you.hold((c) => { line(c, [[0, -260], [0, 160]], { width: 1.6, color: '#8a6a44' }); line(c, [[0.5, -260], [0.5, 160]], { width: 0.4, color: '#c9a77a', alpha: 0.6 }); }, { hand: 'R', grip: 'wrap', angle: -90, crop: true, name: 'rope' });
  you.expr('sick', 0).look(-0.2, 0.3, 0).head({ tilt: -4, nod: 2 }, 0.3, 1.2);
  S.cam.frame(you, { shot: 'mcu', move: 'in', amt: 0.06 }).shake(0.7);
};

// ---------- 10 CAMP: one of about 300,000 ----------
scenes.crowd = (S) => {
  S.look('day');
  const A = S.set('camp', { tents: 12 });
  S.char({ kind: 'crowd', n: 42, x0: -420, x1: 420, y: A.ground + 10, spread: 120, far: 0.4, seed: 7, actions: ['dig', 'pan', 'walk', 'stand', 'carry'] });
  S.callout('300,000', { at: '300,000', y: 0.2 });
  S.cam.move({ from: { x: -60, y: -60, h: S.wide ? 560 : 680 }, to: { x: 40, y: -60, h: S.wide ? 520 : 620 } });
};

// ---------- 11 ELBOWS: with the same idea ----------
scenes.elbows = (S) => {
  S.look('day');
  const A = S.set('river', { tents: 5, look: 'day' });
  S.char({ kind: 'crowd', n: 14, x0: -300, x1: 300, y: A.bank - 30, spread: 30, far: 0.5, seed: 11, actions: ['pan', 'dig', 'stand'] });
  const m1 = S.char({ outfit: 'miner1849', hair: 'curly', hairColor: 'black', beard: 'full', x: -40, y: A.bank + 4, scale: 0.96, turn: 0.4, expr: 'determined', pose: 'hold-both', poseOpts: { y: 30 }, seed: 'm1' });
  m1.hold(heldPan(0), { hand: 'both', grip: 'pinch', anchors: PAN_ANCHORS, name: 'pan' });
  const m2 = S.char({ outfit: 'miner1849', colors: { shirt: '#3d5a80' }, hair: 'short', hairColor: 'ginger', beard: 'full', x: 42, y: A.bank + 6, scale: 0.96, turn: -0.4, expr: 'angry', pose: 'hips', seed: 'm2' });
  const you = S.char({ ...YOU, x: 2, y: A.bank + 26, scale: 1.04, depth: 1.002, turn: 0.1, pose: 'crossed' });
  you.expr('disappointed', 0).look(-0.6, 0, 0).look(0.6, 0, 0.5, 0.2);
  m2.look(-0.5, 0, 0).head({ tilt: 3 }, 0.4, 0.5);
  S.cam.frame([you, m1, m2], { shot: 'ms', move: 'none' });
};

// ---------- 12 RIVER: all day, crouched in the river ----------
scenes.pan = (S) => {
  S.look('golden');
  const A = S.set('river', { tents: 2 });
  const you = S.char({ ...YOU, x: 0, y: A.bank + 20, stance: 'crouch', turn: 0.3, pose: 'hold-both', poseOpts: { y: 30, swirl: 1 } });
  you.hold(heldPan(2), { hand: 'both', grip: 'pinch', anchors: PAN_ANCHORS, name: 'pan' });
  you.expr('exhausted', 0).look(0, 0.8, 0);
  S.fx('glints', { area: [-200, A.water.top, 200, A.water.bottom], count: 14 });
  S.cam.frame(you, { shot: 'fs', fill: 0.56, move: 'in', amt: 0.1 });
};

// ---------- 13 SWIRL: POV, swirling the pan ----------
scenes.swirl = (S) => {
  S.look('golden');
  S.draw((c) => { vgrad(c, -200, -200, 400, 400, ['#557a72', '#2f4f49']); }, { depth: 0.7, blur: 6 });
  S.draw((c, t) => { c.save(); c.rotate(Math.sin(t * 5) * 0.06); panTop(c, Math.sin(t * 5) * 1.6, Math.cos(t * 5) * 1, 24, { t, swirl: t * 3, flakes: [[0.1, 0.25, 0.9, 0.3]] }); c.restore(); });
  S.subject([-26, -26, 26, 26], { name: 'pan' });
  S.cam.keys([[0, { x: 0, y: 0, h: 105, rot: -3 }], [S.dur * 0.5, { x: 1, y: -1, h: 98, rot: 3 }], [S.dur, { x: 0, y: 0, h: 92, rot: -2 }]]);
};

// ---------- 14 SINK: gold is heavy, it sinks ----------
scenes.heavy = (S) => {
  S.look('golden');
  S.draw((c) => { vgrad(c, -200, -160, 400, 320, ['#e9a95b', '#b98a55', '#5f6f5a']); for (let i = 0; i < 14; i++) glow(c, -150 + i * 23, -20 + Math.sin(i * 1.7) * 18, 14, '#ffe2a0', 0.4); }, { depth: 0.6, blur: 10 });
  S.draw((c, t) => {
    const W2 = 18, D = 8, cy = 3.5;
    const bowl = poly([[-W2, cy - D], [-W2 + 4, cy], [W2 - 4, cy], [W2, cy - D], [W2 + 0.7, cy - D - 0.35], [W2 - 3.6, cy + 0.7], [-W2 + 3.6, cy + 0.7], [-W2 - 0.7, cy - D - 0.35]]);
    const lvl = cy - D + 1.4 + Math.sin(t * 3) * 0.15;
    c.save(); c.beginPath(); c.moveTo(-W2 + 0.9, lvl); c.lineTo(W2 - 0.9, lvl); c.lineTo(W2 - 4, cy); c.lineTo(-W2 + 4, cy); c.closePath(); c.clip();
    vgrad(c, -W2, lvl, 2 * W2, D, [rgba('#9fd0d6', 0.55), rgba('#4f8a92', 0.75)]);
    const R = RNG('sandgr', 4);
    for (let i = 0; i < 140; i++) { const ph = R.f(), sp = R.r(0.25, 0.6), u = (ph + t * sp) % 1; const gx = lerp(R.r(-12, 12), -W2 + R.r(0, 4), u * u), gy = lerp(cy - R.r(0.3, 1.2), lvl + R.r(0.2, 1.4), Math.sin(u * Math.PI * 0.5)) + noise1(t * 2 + i, 'sg') * 0.25; c.fillStyle = i % 3 ? '#b49a70' : '#5d4f3e'; c.fillRect(gx, gy, 0.2, 0.2); }
    flat(c, blob(0, cy - 0.2, 10.5, 0.9, 'bed', 13, 0.15), '#6b583f');
    const F = RNG('flk', 7);
    for (let i = 0; i < 7; i++) { const fx = F.r(-9, 9), t0 = F.r(0, 0.6), y0 = lvl + F.r(0.3, 1.2), y1 = cy - 0.55 - F.r(0, 0.25), k = span(t, t0, t0 + 1.3, 'in'), fy = lerp(y0, y1, k), wob = Math.sin(t * 6 + i) * 0.8 * (1 - k); flat(c, ellipse(fx + wob * 0.4, fy, 0.5, 0.2, Math.sin(t * 4 + i) * 0.6 * (1 - k)), '#f4c445'); glow(c, fx + wob * 0.4, fy, 1.1 + 0.8 * Math.sin(t * 7 + i * 2) ** 2, '#fff0a0', 0.55); }
    c.restore();
    paint(c, bowl, { fill: '#3f3833', gloss: 0.4, ink: 0.9 });
    line(c, [[-W2 + 0.9, lvl], [0, lvl + 0.12], [W2 - 0.9, lvl]], { color: rgba('#e8fbff', 0.8), width: 0.16 });
  });
  S.subject([-19, -5, 19, 5], { name: 'pan section' });
  const hh = S.wide ? 29 : 46; S.cam.push({ x: 0, y: -1.5, from: hh, to: hh * 0.86 });
  S.captions({ y: 0.68 });
};

// ---------- 15 WASH: the sand washes away, a few flakes stay ----------
scenes.wash = (S) => {
  S.look('golden');
  S.draw((c, t) => { vgrad(c, -200, -200, 400, 400, ['#5e7f78', '#36564f']); for (let i = 0; i < 30; i++) { const R = RNG('ripw', i), y = R.r(-150, 150), x = R.r(-150, 150) + t * 6; line(c, [[x, y], [x + 12, y + 1.2], [x + 24, y]], { color: rgba('#cfeee8', 0.22), width: 0.8 }); } }, { depth: 0.7, blur: 6 });
  S.draw((c, t) => {
    const k = span(t, 0, S.dur, 'inOut');
    c.save(); c.rotate(lerp(0.05, -0.18, k));
    panTop(c, 0, 0, 24, { t, swirl: t * 1.5, sed: lerp(0.9, 0.3, k), sedX: lerp(0, -0.25, k), grains: Math.round(lerp(110, 30, k)), flakes: [[0.08, 0.22, 1.2, 0.3], [-0.06, 0.3, 0.9, 1.2], [0.2, 0.18, 0.8, 2.0]] });
    const R = RNG('spill', 3);
    for (let i = 0; i < 70; i++) { const u = (R.f() + t * R.r(0.6, 1.1)) % 1; c.fillStyle = rgba(i % 3 ? '#b49a70' : '#5d4f3e', 1 - u); c.fillRect(-19 - u * 24 + R.r(-2, 2), R.r(-8, 10) + u * u * 15, 0.45, 0.45); }
    c.restore();
  });
  S.subject([-26, -26, 26, 26], { name: 'pan' });
  S.cam.move({ from: { x: -2, y: 1, h: 104 }, to: { x: 0, y: 0, h: 94 } });
};

// ---------- 16 FLAKES: most days, a few flakes ----------
scenes.flakes = (S) => {
  S.look('golden', { light: { dx: 0.8, dy: -0.4 } });
  const A = S.set('river', { tents: 0, fg: false });
  const you = S.char({ ...YOU, x: 0, y: A.bank + 20, stance: 'crouch', turn: 0.3, pose: 'hold-both', poseOpts: { y: 26 } });
  you.hold(heldPan(2), { hand: 'both', grip: 'pinch', anchors: PAN_ANCHORS, name: 'pan' });
  you.expr('tired', 0).expr('disappointed', 'flakes', 0.4).look(0, 0.9, 0).head({ nod: 4 }, 'few', 0.5);
  S.cam.frame(you, { shot: 'mcu', move: 'in', amt: 0.08 });
  S.captions({ y: 0.66 });
};

// ---------- 17 TURN: one man got rich without digging ----------
scenes.turn = (S) => {
  S.look('lamp');
  const A = S.set('store', { prices: false });
  const sam = S.char({ ...SAM, x: A.keeper.x, y: A.keeper.y, turn: 0.62, expr: 'neutral' });
  sam.turn(0.22, 'got', 0.5).expr('smug', 'rich', 0.3).look(0.1, 0, 'rich', 0.2).head({ tilt: -4 }, 'rich', 0.4);
  S.cam.frame(sam, { shot: 'mcu', move: 'in', amt: 0.1 });
};

// ---------- 18 STORE: Sam Brannan bought up every pick ----------
scenes.brannan = (S) => {
  S.look('lamp');
  const A = S.set('store', { prices: ['PICKS', 'SHOVELS', 'PANS'] });
  const sam = S.char({ ...SAM, x: A.keeper.x, y: A.keeper.y, turn: 0.15, pose: 'shrug', expr: 'grin' });
  sam.pose('cheer', 'bought', 0.4);
  S.callout('SAM BRANNAN', { at: 'Brannan', y: 0.14, size: 0.09 });
  S.cam.frame(sam, { shot: 'ms', at: 0.36, move: 'in', amt: 0.06 });
};

// ---------- 19 STOCK: shovels, picks, pans ----------
scenes.stock = (S) => {
  S.look('lamp');
  S.set('studio', { color: ['#2a1c14', '#4a3222'], bokeh: true });
  S.draw((c) => { planks(c, -300, -40, 600, 300, { color: '#6a4630', plank: 16, seed: 12 }); }, { depth: 0.98 });
  const R = RNG('stock', 1);
  for (let i = 0; i < 7; i++) S.prop('shovel', { x: -64 + i * 10, y: -40, rot: R.r(-8, 8), scale: 0.62 });
  for (let i = 0; i < 4; i++) S.prop('pickaxe', { x: 22 + i * 11, y: -40, rot: R.r(-6, 6), scale: 0.6 });
  S.prop('crate', { x: -24, y: 10, label: 'PANS', scale: 0.9, depth: 1.01 });
  for (let i = 0; i < 5; i++) S.prop('goldpan', { x: 30, y: 12 - i * 3.2, d: 34, view: 'tilt', flakes: 0, depth: 1.02 + i * 0.001 });
  S.fx('light', { x: 60, y: -120, r: 260, amt: 0.8 });
  S.subject([-74, -126, 66, 14], { name: 'tools' });
  S.cam.frame([[-74, -126, 66, 14]], { shot: 'fs', fill: 0.62, move: 'right', amt: 0.05 });
};

// ---------- 20 CENTS: he paid 20 cents for a pan ----------
scenes.price = (S) => {
  S.look('lamp');
  S.draw((c) => { planks(c, -150, -150, 300, 300, { color: '#5a3a26', plank: 18, seed: 9 }); glow(c, 40, -40, 120, '#ffb45a', 0.45); }, { depth: 0.8, blur: 5 });
  S.draw((c, t) => {
    paint(c, rect(-90, 14, 180, 6), { fill: '#7a5034', ink: 0.7 });
    for (let i = 0; i < 4; i++) { const yy = 13 - i * 2.2; paint(c, ellipse(-1, yy, 12, 3.2), { fill: '#4a423b', gloss: 0.5, ink: 0.7 }); }
    paint(c, ellipse(-1, 6.4, 9.6, 2.3), { fill: '#2f2925', shade: 0.1, ink: 0.4 });
    priceTag(c, 7, 2, '20\u00a2', t, { size: 4 });
  });
  S.subject([-13, -10, 13, 16], { name: 'pans' });
  S.cam.frame([[-13, -12, 13, 16]], { shot: 'fs', fill: 0.42, move: 'in', amt: 0.12 });
};

// ---------- 21 SALE: and sold it for $15 ----------
scenes.sale = (S) => {
  S.look('lamp');
  const A = S.set('store', { prices: false });
  const sam = S.char({ ...SAM, x: A.keeper.x + 10, y: A.keeper.y, turn: 0.3, pose: 'hold-one', poseOpts: { dx: 20, y: 10 }, expr: 'smug' });
  sam.hold((c, t) => { panSide(c, t, 0, 15); priceTag(c, 18, 2, '$15', t, { size: 3.6, color: '#7a2a1a' }); }, { hand: 'R', grip: 'pinch', anchor: [-15, 0], angle: -90, name: 'pan' });
  const buyer = S.char({ outfit: 'miner1849', hair: 'short', hairColor: 'blond', beard: 'stubble', x: A.customer.x - 10, y: A.customer.y - 30, scale: 1.02, depth: 1.002, turn: -0.4, expr: 'shock', seed: 'buyer' });
  buyer.expr('shock', 0).pose('hands-up', '$15', 0.3);
  S.callout('$15', { at: '$15', y: 0.16 });
  S.cam.frame([sam, buyer], { shot: 'ms', move: 'none' });
};

// ---------- 22 RICH: California's first millionaire ----------
scenes.rich = (S) => {
  S.look('lamp');
  const A = S.set('store', { prices: false, scale: false });
  const sam = S.char({ ...SAM, x: A.keeper.x, y: A.keeper.y, turn: 0.2, pose: 'rub', expr: 'grin' });
  sam.expr('laugh', 'millionaire', 0.3);
  S.prop('scale', { x: A.keeper.x - 40, y: A.counter.top, load: 'gold', tilt: -0.6, scale: 1.1, depth: 1.003 });
  S.prop('coins', { x: A.keeper.x + 36, y: A.counter.top, stacks: 4, count: 10, depth: 1.003 });
  S.prop('pouch', { x: A.keeper.x + 14, y: A.counter.top, open: true, depth: 1.003 });
  S.prop('nuggets', { x: A.keeper.x - 8, y: A.counter.top, count: 6, size: 2.5, depth: 1.004 });
  S.fx('glints', { area: [A.keeper.x - 60, A.counter.top - 20, A.keeper.x + 60, A.counter.top], count: 10 });
  S.cam.frame(sam, { shot: 'ms', move: 'in', amt: 0.1 });
};

// ---------- 23 SUNSET: in a gold rush ----------
scenes.payoff = (S) => {
  S.look('dusk');
  const A = S.set('river', { tents: 3, look: 'dusk' });
  const you = S.char({ ...YOU, x: -30, y: A.bank + 10, turn: 0.6, pose: 'hold-one', poseOpts: { dx: 6, y: 50, fwd: 0 } });
  you.hold((c, t) => panFace(c, t), { hand: 'R', grip: 'hook', name: 'pan' });
  you.expr('tired', 0).look(0.5, -0.2, 0).head({ nod: 3 }, 0.6, 0.8);
  S.cam.frame(you, { shot: 'fs', fill: 0.5, move: 'out', amt: 0.06 });
};

// ---------- 24 SMILE: the smart money sells the shovels ----------
scenes.smile = (S) => {
  S.look('dusk');
  S.set('river', { tents: 3, look: 'dusk', blur: 5 });
  const you = S.char({ ...YOU, x: 0, y: 30, turn: 0.3, pose: 'hold-one', poseOpts: { dx: 22, y: 36 } });
  you.hold((c, t) => TOON.PROPS.shovel(c, { len: 125 }, t, S), { hand: 'R', grip: 'wrap', anchor: [0, -112], angle: -84, crop: true, name: 'shovel' });
  you.expr('tired', 0).expr('smirk', 'smart', 0.35).look(0.4, -0.1, 0).look(-0.1, 0, 'sells', 0.2).head({ tilt: 5 }, 'sells', 0.4);
  S.cam.frame(you, { shot: 'mcu', move: 'in', amt: 0.1 });
};
