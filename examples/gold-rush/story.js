// The Gold Rush's first millionaire sold the shovels (toon-pov example). 24 shots from 13 voice lines.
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
// aim the camera so the eye line sits at `at` of the frame height (0.38 keeps faces clear of the mid-frame captions)
const faceCam = (S, a, h, o = {}) => { const [hx, hy] = a.headPos(0); const y = hy + (0.5 - (o.at ?? 0.38)) * h; return { x: hx + (o.dx ?? 0), y, h }; };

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
// a pan held at the grip point between two hands (side-ish view)
const heldPan = (flakes = 0) => (c, t, info) => {
  const r = Math.max(14, (info.span || 30) / 2 + 3);
  paint(c, ellipse(0, 2, r, r * 0.34), { fill: '#5b5148', ink: 0.5, shade: 0.3, soft: 0 });
  paint(c, ellipse(0, 1.4, r * 0.8, r * 0.23), { fill: '#7d6f5f', ink: 0.25, shade: 0.2, soft: 0 });
  flat(c, ellipse(0, 1.2, r * 0.7, r * 0.17), rgba('#9fc8cc', 0.45));
  for (let i = 0; i < flakes; i++) { const a = t * 2 + i * 1.9; const fx = Math.cos(a) * r * 0.35, fy = 1.3 + Math.sin(a) * r * 0.08; c.fillStyle = '#ffd54a'; c.fillRect(fx, fy, 0.9, 0.6); glow(c, fx, fy, 2.2, '#fff1a8', 0.6); }
};
const heldPaper = (c, t, info) => { const w = Math.max(30, (info.span || 30) * 1.15); newspaper(c, -w / 2, -w * 0.9, w); };

// ---------- 1 HOOK: extreme close-up, the news hits ----------
scenes.hook = (S) => {
  S.look('lamp');
  S.set('studio', { color: ['#111833', '#262c4e'], bokeh: true });
  S.draw((c, t) => glow(c, 70, -175, 70, '#ffb35a', 0.5 + noise1(t * 6, 'hk') * 0.05), { depth: 0.7 });
  const you = S.char({ ...YOU, hat: null, turn: 0.15 });
  you.expr('tired', 0).expr('surprised', 'POV', 0.25).look(0.15, 0.35, 0).look(0.05, -0.05, 0.9, 0.2);
  const v = faceCam(S, you, 52, { at: 0.42 });
  S.cam.move({ from: { ...v, h: 56 }, to: { ...v, h: 44 }, ease: 'out' });
};

// ---------- 2 PAPER: POV hands hold the news ----------
scenes.paper = (S) => {
  S.look('lamp');
  S.draw((c) => { vgrad(c, -400, -400, 800, 380, ['#141b38', '#2a2f52']); planks(c, -400, -20, 800, 300, { color: '#4e3424', plank: 22, seed: 4 }); }, { depth: 0.8, blur: 4 });
  S.draw((c, t) => glow(c, -70, -110, 160, '#ffb35a', 0.55 + noise1(t * 6, 'pp') * 0.05), { depth: 0.85 });
  const h = S.char({ kind: 'hands', pose: 'hold', poseOpts: S.wide ? { w: 0.17, y: 0.8 } : { w: 0.3, y: 0.66 }, size: S.wide ? 0.2 : 0.26, outfit: 'farmer1840', skin: 'light' });
  h.hold(heldPaper, { hand: 'both' });
  S.callout('1848', { at: '1848', y: S.wide ? 0.16 : 0.13, x: S.wide ? 0.2 : 0.5, size: 0.11 });
  S.cam.move({ from: { x: 0, y: -100, h: 200, rot: -2 }, to: { x: 0, y: -100, h: 180, rot: 1 } });
  S.captions({ y: 0.82 - 0.06 });
};

// ---------- 3 FACE: shock turns to awe ----------
scenes.face = (S) => {
  S.look('lamp');
  S.set('cabin', { table: false, chair: false, lampLit: true, blur: 4 });
  const you = S.char({ ...YOU, hat: null, turn: 0.35 });
  you.expr('shock', 0).expr('awe', 'confirmed', 0.45).look(-0.2, 0.15, 0).look(0.1, -0.15, 'confirmed', 0.3).head({ tilt: 3 }, 'confirmed', 0.4);
  const v = faceCam(S, you, 62, { at: 0.38 });
  S.cam.push({ x: v.x, y: v.y, from: 66, to: 52 });
};

// ---------- 4 CABIN: he stands up from the table ----------
scenes.cabin = (S) => {
  S.look('lamp');
  const A = S.set('cabin', { lampLit: true });
  const you = S.char({ ...YOU, hat: null, x: A.seat.x, y: A.seat.y, stance: 'sit', turn: -0.25 });
  you.stance('stand', 'gold', 0.45).expr('awe', 0).expr('hope', 'gold', 0.4).look(0.3, -0.2, 0);
  S.prop('newspaper', { x: A.table.x - 10, y: A.table.top + 4, mode: 'flat', headline: 'GOLD\nIN CALIFORNIA', date: 'DECEMBER 1848', depth: 1.003 });
  S.cam.move({ from: { x: A.seat.x + 20, y: -110, h: 330 }, to: { x: A.seat.x + 10, y: -120, h: 270 } });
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
  S.layer(5, (c) => { const g = c.createRadialGradient(S.W * 0.4, S.H * 0.3, S.H * 0.05, S.W * 0.5, S.H * 0.5, S.H * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(6,8,20,0.55)'); c.fillStyle = g; c.fillRect(0, 0, S.W, S.H); }, { screen: true });
  S.cam.move({ from: { x: 0, y: -2, h: 100, rot: -3 }, to: { x: 0, y: -4, h: 88, rot: 2 }, ease: 'inOut' });
};

// ---------- 6 DAWN: spring morning, bag packed, out the door ----------
scenes.borrow = (S) => {
  S.look('morning');
  const A = S.set('cabin', { table: false, chair: false, door: { x: -150, open: 1 }, dust: true });
  const you = S.char({ ...YOU, x: -40, y: 20, turn: -0.55, pose: 'hold-one', poseOpts: { dx: 12, y: 56 } });
  you.hold((c) => { paint(c, rrect(-13, 2, 26, 20, 5), { fill: '#7a3b2e', ink: 0.6 }); paint(c, rrect(-13, 8, 26, 3, 1), { fill: '#c9a46a', ink: 0.4 }); line(c, [[-6, 2], [-4, -3], [4, -3], [6, 2]], { width: 1.1, color: '#3a2418' }); }, { hand: 'R' });
  you.expr('determined', 0).move({ to: [-110, 10], t0: 0.1, t1: S.dur, gait: 'walk' });
  S.cam.move({ from: { x: -50, y: -100, h: 300 }, to: { x: -80, y: -100, h: 270 } });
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
    const k = span(t, 0.0, Math.min(1.2, S.dur * 0.6), 'out3'), R = RNG('coins', 2);
    for (let i = 0; i < 9; i++) { const bx = lerp(-60, -6, k) + R.r(-14, 14), by = 16 + R.r(-5, 6); coin(c, bx + i * 2.2, by, 3.1, i % 3 !== 0, R.r(-1, 1)); }
  });
  S.fx('shafts', { x: 60, y: -120, angle: 25, amt: 0.35 });
  S.fx('dust', { count: 30 });
  S.cam.move({ from: { x: -6, y: 2, h: 70, rot: 2 }, to: { x: -2, y: 0, h: 58, rot: 0 } });
};

// ---------- 8 STORM: five months at sea ----------
scenes.sea = (S) => {
  S.look('storm');
  S.set('sea', { lightning: [0.15, 'sea'], ship: true });
  S.callout('5 MONTHS', { at: 'Five', y: 0.2 });
  S.cam.move({ from: { x: 0, y: -200, h: S.wide ? 700 : 900 }, to: { x: 0, y: -190, h: S.wide ? 640 : 820 } }).shake(0.5);
};

// ---------- 9 SEASICK: on deck, rounding the tip of South America ----------
scenes.seasick = (S) => {
  S.look('storm');
  const A = S.set('sea', { deck: true, roll: 4, rain: true });
  const you = S.char({ ...YOU, hat: null, x: 0, y: A.deckY, turn: 0.4, pose: 'hold-one', poseOpts: { dx: 26, y: -38 } });
  you.hold((c) => { line(c, [[0, -260], [0, 120]], { width: 1.6, color: '#8a6a44' }); line(c, [[0.5, -260], [0.5, 120]], { width: 0.4, color: '#c9a77a', alpha: 0.6 }); }, { hand: 'R' });
  you.expr('sick', 0).look(-0.2, 0.3, 0);
  const v = faceCam(S, you, 120, { at: 0.36 });
  S.cam.set({ ...v }).shake(0.7);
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
  S.char({ outfit: 'miner1849', hair: 'curly', hairColor: 'black', beard: 'full', x: -48, y: A.bank + 12, turn: 0.4, expr: 'determined', pose: 'hold-both', poseOpts: { w: 16, y: 20 }, seed: 'm1' }).hold(heldPan(0), { hand: 'both' });
  S.char({ outfit: 'miner1849', colors: { shirt: '#3d5a80' }, hair: 'short', hairColor: 'ginger', beard: 'full', x: 50, y: A.bank + 14, turn: -0.4, expr: 'angry', pose: 'hips', seed: 'm2' });
  const you = S.char({ ...YOU, x: 2, y: A.bank + 26, scale: 1.04, depth: 1.002, turn: 0.1, pose: 'crossed' });
  you.expr('disappointed', 0).look(-0.6, 0, 0).look(0.6, 0, 0.5, 0.2);
  S.cam.set({ x: 0, y: A.bank - 120, h: 230 });
};

// ---------- 12 RIVER: all day, crouched in the river ----------
scenes.pan = (S) => {
  S.look('golden');
  const A = S.set('river', { tents: 2 });
  const you = S.char({ ...YOU, x: 0, y: A.bank + 20, stance: 'crouch', turn: 0.3, pose: 'hold-both', poseOpts: { w: 16, y: 30, swirl: 1 } });
  you.hold(heldPan(2), { hand: 'both' });
  you.expr('exhausted', 0).look(0, 0.8, 0);
  S.fx('glints', { area: [-200, A.water.top, 200, A.water.bottom], count: 14 });
  S.cam.move({ from: { x: 10, y: A.bank - 90, h: 260 }, to: { x: 0, y: A.bank - 85, h: 220 } });
};

// ---------- 13 SWIRL: POV, swirling the pan ----------
scenes.swirl = (S) => {
  S.look('golden');
  S.draw((c) => { vgrad(c, -200, -200, 400, 400, ['#557a72', '#2f4f49']); }, { depth: 0.7, blur: 6 });
  S.draw((c, t) => { c.save(); c.rotate(Math.sin(t * 5) * 0.06); panTop(c, Math.sin(t * 5) * 1.6, Math.cos(t * 5) * 1, 24, { t, swirl: t * 3, flakes: [[0.1, 0.25, 0.9, 0.3]] }); c.restore(); });
  S.cam.keys([[0, { x: 0, y: 0, h: 105, rot: -3 }], [S.dur * 0.5, { x: 2, y: -1, h: 98, rot: 3 }], [S.dur, { x: 0, y: 0, h: 92, rot: -2 }]]);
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
  S.cam.move({ from: { x: -3, y: 1, h: 100 }, to: { x: 0, y: 0, h: 90 } });
};

// ---------- 16 FLAKES: most days, a few flakes ----------
scenes.flakes = (S) => {
  S.look('golden', { light: { dx: 0.8, dy: -0.4 } });
  const A = S.set('river', { tents: 0, fg: false });
  const you = S.char({ ...YOU, x: 0, y: A.bank + 20, stance: 'crouch', turn: 0.3, pose: 'hold-both', poseOpts: { w: 30, y: 30 } });
  you.hold(heldPan(2), { hand: 'both' });
  you.expr('tired', 0).expr('disappointed', 'flakes', 0.4).look(0, 0.9, 0).head({ nod: 4 }, 'few', 0.5);
  const v = faceCam(S, you, 100, { at: 0.33 });
  S.cam.push({ x: v.x, y: v.y, from: 108, to: 94 });
  S.captions({ y: 0.66 });
};

// ---------- 17 TURN: one man got rich without digging ----------
scenes.turn = (S) => {
  S.look('lamp');
  const A = S.set('store', { prices: false });
  const sam = S.char({ ...SAM, x: A.keeper.x, y: A.keeper.y, turn: 0.75, expr: 'neutral' });
  sam.turn(0.25, 'got', 0.45).expr('smug', 'rich', 0.3).look(0.1, 0, 'rich', 0.2).head({ tilt: -4 }, 'rich', 0.4);
  const v = faceCam(S, sam, 110, { at: 0.36 });
  S.cam.push({ x: v.x, y: v.y, from: 125, to: 100 });
};

// ---------- 18 STORE: Sam Brannan bought up every pick ----------
scenes.brannan = (S) => {
  S.look('lamp');
  const A = S.set('store', { prices: ['PICKS', 'SHOVELS', 'PANS'] });
  const sam = S.char({ ...SAM, x: A.keeper.x, y: A.keeper.y, turn: 0.15, pose: 'shrug', expr: 'grin' });
  sam.pose('cheer', 'bought', 0.35);
  S.callout('SAM BRANNAN', { at: 'Brannan', y: 0.16, size: 0.1 });
  S.cam.move({ from: { x: A.keeper.x, y: -120, h: S.wide ? 360 : 460 }, to: { x: A.keeper.x, y: -115, h: S.wide ? 330 : 420 } });
};

// ---------- 19 STOCK: shovels, picks, pans ----------
scenes.stock = (S) => {
  S.look('lamp');
  S.set('studio', { color: ['#2a1c14', '#4a3222'], bokeh: true });
  S.draw((c) => { planks(c, -300, -40, 600, 300, { color: '#6a4630', plank: 16, seed: 12 }); }, { depth: 0.98 });
  const R = RNG('stock', 1);
  for (let i = 0; i < 7; i++) S.prop('shovel', { x: -70 + i * 11, y: -40, rot: R.r(-8, 8), scale: 0.62 });
  for (let i = 0; i < 4; i++) S.prop('pickaxe', { x: 30 + i * 12, y: -40, rot: R.r(-6, 6), scale: 0.6 });
  S.prop('crate', { x: -18, y: 10, label: 'PANS', scale: 0.9, depth: 1.01 });
  for (let i = 0; i < 5; i++) S.prop('goldpan', { x: 35, y: 12 - i * 3.2, d: 34, view: 'tilt', flakes: 0, depth: 1.02 + i * 0.001 });
  S.fx('light', { x: 60, y: -120, r: 260, amt: 0.8 });
  S.cam.move({ from: { x: -30, y: -40, h: 190 }, to: { x: 20, y: -45, h: 170 } });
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
  S.cam.push({ x: 1, y: 3, from: 52, to: 42 });
};

// ---------- 21 SALE: and sold it for $15 ----------
scenes.sale = (S) => {
  S.look('lamp');
  const A = S.set('store', { prices: false });
  const sam = S.char({ ...SAM, x: A.keeper.x + 10, y: A.keeper.y, turn: 0.35, pose: 'hold-one', poseOpts: { dx: 44, y: 6 }, expr: 'smug' });
  sam.hold((c, t) => { paint(c, ellipse(0, 0, 17, 5.5), { fill: '#4a423b', gloss: 0.5, ink: 0.6 }); priceTag(c, 10, 6, '$15', t, { size: 3.6, color: '#7a2a1a' }); }, { hand: 'R' });
  const buyer = S.char({ outfit: 'miner1849', hair: 'short', hairColor: 'blond', beard: 'stubble', x: A.customer.x, y: A.customer.y, scale: 1.04, depth: 1.002, turn: -0.4, expr: 'shock', seed: 'buyer' });
  buyer.expr('shock', 0).pose('hands-up', '$15', 0.25);
  S.callout('$15', { at: '$15', y: 0.2 });
  S.cam.set({ x: (A.keeper.x + A.customer.x) / 2 + 10, y: -100, h: S.wide ? 300 : 340 });
};

// ---------- 22 RICH: California's first millionaire ----------
scenes.rich = (S) => {
  S.look('lamp');
  const A = S.set('store', { prices: false, scale: false });
  const sam = S.char({ ...SAM, x: A.keeper.x, y: A.keeper.y, turn: 0.2, pose: 'rub', expr: 'grin' });
  sam.expr('laugh', 'millionaire', 0.3);
  S.prop('scale', { x: A.keeper.x - 45, y: A.counter.top, load: 'gold', tilt: -0.6, scale: 1.2, depth: 1.003 });
  S.prop('coins', { x: A.keeper.x + 40, y: A.counter.top, stacks: 4, count: 10, depth: 1.003 });
  S.prop('pouch', { x: A.keeper.x + 15, y: A.counter.top, open: true, depth: 1.003 });
  S.prop('nuggets', { x: A.keeper.x - 10, y: A.counter.top, count: 6, size: 2.5, depth: 1.004 });
  S.fx('glints', { area: [A.keeper.x - 70, A.counter.top - 20, A.keeper.x + 70, A.counter.top], count: 10 });
  const v = faceCam(S, sam, 170, { at: 0.3 });
  S.cam.push({ x: v.x, y: v.y, from: 185, to: 150 });
};

// ---------- 23 SUNSET: in a gold rush ----------
scenes.payoff = (S) => {
  S.look('dusk');
  const A = S.set('river', { tents: 3, look: 'dusk' });
  const you = S.char({ ...YOU, x: -30, y: A.bank + 10, turn: 0.6, pose: 'hold-one', poseOpts: { dx: 14, y: 54 } });
  you.hold(heldPan(0), { hand: 'R' });
  you.expr('tired', 0).look(0.5, -0.2, 0);
  S.cam.move({ from: { x: -30, y: -150, h: S.wide ? 520 : 640 }, to: { x: -20, y: -140, h: S.wide ? 480 : 590 } });
};

// ---------- 24 SMILE: the smart money sells the shovels ----------
scenes.smile = (S) => {
  S.look('dusk');
  S.set('river', { tents: 3, look: 'dusk', blur: 5 });
  const you = S.char({ ...YOU, x: 0, y: 30, turn: 0.3, pose: 'hold-one', poseOpts: { dx: 30, y: -95 } });
  you.hold((c, t) => { c.save(); c.rotate(-0.22); c.translate(0, 70); TOON.PROPS.shovel(c, { len: 125 }, t, S); c.restore(); }, { hand: 'R' });
  you.expr('tired', 0).expr('smirk', 'smart', 0.35).look(0.4, -0.1, 0).look(-0.1, 0, 'sells', 0.2).head({ tilt: 5 }, 'sells', 0.4);
  const v = faceCam(S, you, 120, { at: 0.36 });
  S.cam.push({ x: v.x + 8, y: v.y, from: 130, to: 105 });
};
