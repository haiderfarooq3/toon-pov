// toon-pov runtime: loads the piece (piece.json, voice.json, story.js), cuts it into shots on the voice lines,
// builds each shot's 2D painted set from its scenes function, and renders any frame on demand: window.renderFrame(t).
// Deterministic: a frame depends only on t. Exposes window.TIMELINE, window.renderFrame, window.renderAudioWav.
//
// A shot is a stack of LAYERS drawn far to near. Each layer has a depth (parallax): 1 = the subject plane,
// < 1 = further away (moves and zooms less when the camera moves), > 1 = foreground (moves more).
// Everything is authored in one world space (cm, y down, floor line y = 0) as seen by the camera at the
// START of the shot; parallax only changes how layers follow the camera's motion during the shot.
import * as core from './kit/core.js';
import { makeChar } from './kit/char.js';
import { SETS } from './kit/sets.js';
import { PROPS } from './kit/props.js';
import { FX } from './kit/fx.js';
import { buildChunks, makeOverlay, srtFromVoice, norm } from './kit/overlay.js';
import { renderScore } from './kit/audio.js';

const { RNG, EASE, clamp, lerp } = core;
const QS = new URLSearchParams(location.search);
const get = async (u) => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); };
const PIECE = await get('/piece/piece.json');
let VOICE = null; try { VOICE = await get('/piece/voice.json'); } catch { VOICE = null; }
const FORMAT = QS.get('format') || (PIECE.formats || ['9:16'])[0];
const [W, H] = FORMAT === '16:9' ? [1920, 1080] : FORMAT === '1:1' ? [1080, 1080] : [1080, 1920];
const WIDE = W > H, FPS = PIECE.fps || 30;
core.setView(W, H);

// fonts (OFL, bundled): ToonHead for captions, callouts and signs
for (const [fam, file] of [['ToonHead', 'Montserrat-ExtraBold.ttf'], ['CelHead', 'Montserrat-ExtraBold.ttf'], ['CelRound', 'Montserrat-ExtraBold.ttf']]) {
  try { const f = new FontFace(fam, `url(/engine/fonts/${file})`); await f.load(); document.fonts.add(f); } catch (e) { console.warn('font', fam, e.message); }
}

// timeline: one shot per voice line (cut a hair before the line starts), plus optional word splits
if (!VOICE) { // no voice yet: estimate from the script so scenes can be blocked out
  let t = 0.3; const lines = [];
  const sc = await get('/piece/voice/script.json').catch(() => ({ lines: [] }));
  for (const L of sc.lines) { const words = L.text.split(/\s+/).filter(Boolean), d = words.length / 3.2; lines.push({ id: L.id, text: L.text, t0: t, t1: t + d, words: words.map((w, i) => ({ w, t0: t + (i * d) / words.length, t1: t + ((i + 1) * d) / words.length })) }); t += d + (L.after ?? 0.3); }
  VOICE = { duration: t + 0.6, lines, estimated: true };
}
const DURATION = PIECE.duration || VOICE.duration;
const FRAMES = Math.ceil(DURATION * FPS);
const TOON = { scenes: {}, splits: [], core, SETS, PROPS, FX, makeChar, piece: PIECE, voice: VOICE, format: FORMAT, W, H, wide: WIDE };
TOON.split = (line, word, n = 1, key) => TOON.splits.push({ line, word, n, key });
window.TOON = TOON;
await import('/piece/story.js');

const LEAD = PIECE.cutLead ?? 0.06;
const cuts = VOICE.lines.map((L, i) => ({ key: L.id, t: i === 0 ? 0 : Math.max(0, L.t0 - LEAD), line: L }));
for (const sp of TOON.splits) {
  const L = VOICE.lines.find((l) => l.id === sp.line); if (!L) { console.warn('split: no line', sp.line); continue; }
  let seen = 0; const w = L.words.find((x) => norm(x.w) === norm(sp.word) && ++seen === sp.n);
  if (!w) { console.warn('split: word not found', sp.line, sp.word); continue; }
  cuts.push({ key: sp.key, t: Math.max(0, w.t0 - 0.05), line: L });
}
cuts.sort((a, b) => a.t - b.t);
const SHOTS = cuts.map((c, i) => ({ ...c, t0: c.t, t1: i + 1 < cuts.length ? cuts[i + 1].t : DURATION, index: i }));
const CHUNKS = buildChunks(VOICE, PIECE.captions || {});

const out = document.getElementById('c'); out.width = W; out.height = H; out.style.width = `${Math.min(W, 540 * W / H)}px`;
const ctx = out.getContext('2d');
const OVER = makeOverlay(W, H, PIECE);
// scratch canvases: blurred layers are drawn at half size, then scaled up through a blur filter
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const half = mk(Math.ceil(W / 2), Math.ceil(H / 2)), hctx = half.getContext('2d');
const quarter = mk(Math.ceil(W / 4), Math.ceil(H / 4)), qctx = quarter.getContext('2d');

// ---------- camera ----------
// The camera looks at world point (x, y) with h world units visible from top to bottom of the frame
// (width follows the aspect). rot in degrees. Default: a slow 4% push-in so no frame is ever locked.
function makeCam(S) {
  const tt = (v, d) => (typeof v === 'string' ? S.at(v) : v ?? d);
  const prog = (o, t) => (EASE[o.ease || 'inOut'] || EASE.inOut)((t - tt(o.t0, 0)) / Math.max(1e-3, tt(o.t1, S.dur) - tt(o.t0, 0)));
  const V = (a = {}, b = {}) => ({ x: a.x ?? b.x ?? 0, y: a.y ?? b.y ?? -100, h: a.h ?? b.h ?? 300, rot: a.rot ?? b.rot ?? 0 });
  let fn = null, shake = null;
  const C = {
    set(o) { const v = V(o); fn = (t) => ({ ...v, h: v.h * (1 - (o.drift ?? 0.04) * EASE.inOut(t / S.dur)) }); return C; },
    move(o) { const a = V(o.from), b = V(o.to, a); fn = (t) => { const k = prog(o, t); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), h: a.h * Math.pow(b.h / a.h, k), rot: lerp(a.rot, b.rot, k) }; }; return C; },
    // push in (to < from) or pull out on a point
    push(o) { fn = (t) => { const k = prog({ ease: 'out', ...o }, t); return { x: o.x ?? 0, y: o.y ?? -100, h: o.from * Math.pow(o.to / o.from, k), rot: lerp(o.rot ?? 0, o.rotTo ?? o.rot ?? 0, k) }; }; return C; },
    // keyframes: [[t or word, { x, y, h, rot }], ...] eased between
    keys(list, ease = 'inOut') { const ks = list.map(([t, v]) => [tt(t, 0), v]); fn = (t) => { let i = 0; while (i < ks.length - 1 && ks[i + 1][0] <= t) i++; const [ta, va] = ks[i], [tb, vb] = ks[Math.min(i + 1, ks.length - 1)]; const a = V(va), b = V(vb, a), k = tb > ta ? (EASE[ease] || EASE.inOut)((t - ta) / (tb - ta)) : 0; return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), h: a.h * Math.pow(b.h / a.h, k), rot: lerp(a.rot, b.rot, k) }; }; return C; },
    fn(f) { fn = (t) => V(f(t)); return C; },
    shake(a = 1, freq = 1) { shake = { a, freq }; return C; },
    get(t) {
      const c = fn ? fn(t) : { x: 0, y: -100, h: 300 * (1 - 0.04 * EASE.inOut(t / S.dur)), rot: 0 };
      if (shake) { const f = shake.freq; c.x += core.noise1(t * 6 * f, 'sx' + S.key) * shake.a * c.h * 0.006; c.y += core.noise1(t * 6 * f, 'sy' + S.key) * shake.a * c.h * 0.006; c.rot += core.noise1(t * 4 * f, 'sr' + S.key) * shake.a * 0.25; }
      return c;
    },
  };
  return C;
}

// ---------- the per-shot API handed to scenes ----------
function makeS(shot) {
  const S = { key: shot.key, t0: shot.t0, t1: shot.t1, dur: shot.t1 - shot.t0, line: shot.line, index: shot.index, format: FORMAT, wide: WIDE, W, H, aspect: W / H, layers: [], updaters: [], callouts: [], rng: RNG('shot', shot.key, shot.index), core, kit: { SETS, PROPS, FX }, lookName: 'day', lookOver: {}, capOpts: {} };
  let order = 0;
  S.every = (fn) => { S.updaters.push(fn); return S; };
  // local time of the nth occurrence of a word in this shot's line (falls back to 0)
  S.at = (word, n = 1) => { let seen = 0; const w = shot.line.words.find((x) => norm(x.w) === norm(word) && ++seen === n); if (!w) { console.warn(`S.at: "${word}" not in line ${shot.line.id}`); return 0; } return Math.max(0, w.t0 - shot.t0); };
  S.word = S.at;
  S.tt = (v, d = 0) => (typeof v === 'string' ? S.at(v) : v ?? d);
  // the shot's light + colour grade: day, morning, golden, dusk, night, lamp, fridge, storm, indoor (core.LOOKS)
  S.look = (name, over = {}) => { S.lookName = name; S.lookOver = over; return S; };
  // layer(depth, draw(ctx, t, k), { blur, alpha, blend, screen }) -> the layer (change .alpha/.hidden later in S.every)
  //   blur: depth-of-field blur in reference px (1080-wide frame); screen: draw in pixel space (0..W, 0..H), no camera
  S.layer = (depth, draw, o = {}) => { const L = { depth, draw, order: order++, ...o }; S.layers.push(L); return L; };
  S.set = (name, o = {}) => { const mkSet = SETS[name]; if (!mkSet) throw new Error(`no set "${name}"`); return mkSet(S, o) || {}; };
  // prop(name, { x, y, scale, rot (deg), flip, depth, blur, ...prop options }) -> handle; change handle fields in S.every
  S.prop = (name, o = {}) => {
    const draw = PROPS[name]; if (!draw) throw new Error(`no prop "${name}"`);
    const h = { x: 0, y: 0, scale: 1, rot: 0, flip: false, alpha: 1, hidden: false, ...o };
    S.layer(o.depth ?? 1, (c, t, k) => { if (h.hidden || h.alpha <= 0) return; c.save(); if (h.alpha < 1) c.globalAlpha *= h.alpha; c.translate(h.x, h.y); if (h.rot) c.rotate(h.rot * core.DEG); c.scale(h.scale * (h.flip ? -1 : 1), h.scale); draw(c, h, t, S); c.restore(); }, { blur: o.blur });
    return h;
  };
  S.fx = (name, o = {}) => { const f = FX[name]; if (!f) throw new Error(`no fx "${name}"`); return f(S, o); };
  // a character (see kit/char.js): returns an actor; it draws itself in a layer at o.depth (default 1)
  S.char = (o = {}) => { const a = makeChar(S, o); S.layer(o.depth ?? 1, (c, t, k) => a.draw(c, t, k), { blur: o.blur }); return a; };
  // a custom drawing at the subject plane (or any depth): S.draw((ctx, t, k) => {...}, { depth, blur })
  S.draw = (draw, o = {}) => S.layer(o.depth ?? 1, draw, o);
  S.cam = makeCam(S);
  // callout(text, { at: word | seconds, until: word | seconds, pos: 'upper'|'center'|'lower', y, size, color })
  S.callout = (text, o = {}) => { const a = S.tt(o.at, 0.1), b = S.tt(o.until, S.dur); S.callouts.push({ ...o, text, t0: S.t0 + a, t1: S.t0 + b }); return S; };
  // caption placement for this shot: { y } (fraction of the frame height), { hide: true }
  S.captions = (o = {}) => { S.capOpts = o; return S; };
  return S;
}
function defaultScene(S) { S.look('day'); S.draw((c) => { core.vgrad(c, -2000, -1500, 4000, 3000, ['#9cc4e4', '#f3e7d3']); }, { depth: 0.5 }); S.cam.set({ x: 0, y: -100, h: 300 }); }

let CUR = null;
function shotAt(t) { let i = SHOTS.length - 1; while (i > 0 && SHOTS[i].t0 > t) i--; return SHOTS[i]; }
function build(shot) {
  if (CUR && CUR.shot === shot) return CUR;
  const S = makeS(shot);
  core.setLook(S.lookName);
  const fn = TOON.scenes[shot.key];
  if (!fn) console.warn(`no scene for "${shot.key}", using a default`);
  (fn || defaultScene)(S);
  S.sorted = [...S.layers].sort((a, b) => a.depth - b.depth || a.order - b.order);
  S.cam0 = S.cam.get(0);
  CUR = { shot, S };
  return CUR;
}

// world -> pixel transform for a layer at depth d, given the camera now (c) and at the shot start (c0)
function layerTransform(x, c, c0, d, sc = 1) {
  const s0 = H / c0.h, s = H / c.h, sd = s0 * Math.pow(s / s0, d);
  const cx = c0.x + (c.x - c0.x) * d, cy = c0.y + (c.y - c0.y) * d;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.scale(sc, sc);
  x.translate(W / 2, H / 2);
  if (c.rot) x.rotate(c.rot * core.DEG * Math.min(1, d));
  x.scale(sd, sd);
  x.translate(-cx, -cy);
}
function renderFrame(t) {
  t = clamp(t, 0, DURATION - 1e-4);
  const { shot, S } = build(shotAt(t));
  const lt = t - shot.t0, k = lt / S.dur;
  core.setLook(S.lookName, S.lookOver);
  for (const f of S.updaters) f(lt, k);
  const c = S.cam.get(lt), c0 = S.cam0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  ctx.fillStyle = core.LOOK.haze || '#000'; ctx.fillRect(0, 0, W, H);
  for (const L of S.sorted) drawLayer(L, c, c0, lt, k, false);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // bloom: a soft glow of the whole frame (painted, dreamy light)
  const bloom = PIECE.bloom === false ? 0 : (core.LOOK.bloom ?? 0.2) * (PIECE.bloomAmount ?? 1);
  if (bloom > 0.01) {
    qctx.setTransform(1, 0, 0, 1, 0, 0); qctx.filter = 'none'; qctx.globalCompositeOperation = 'source-over'; qctx.drawImage(out, 0, 0, quarter.width, quarter.height);
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = clamp(bloom * 0.55); ctx.filter = `blur(${(14 * core.VIEW.px).toFixed(1)}px) brightness(1.1) contrast(1.3)`; ctx.drawImage(quarter, 0, 0, W, H); ctx.restore();
  }
  // colour grade wash
  const gr = core.LOOK.grade;
  if (gr && gr.amt > 0) { ctx.save(); ctx.globalCompositeOperation = gr.mode || 'soft-light'; ctx.globalAlpha = clamp(gr.amt); ctx.fillStyle = gr.tint; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  // post layers (lamp pools, fire, glowing screens): drawn after bloom and grade so practical lights keep their colour
  for (const L of S.sorted) drawLayer(L, c, c0, lt, k, true);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  OVER.finish(ctx, Math.round(t * FPS));
  OVER.callouts(ctx, t, S.callouts);
  if (!S.capOpts.hide) OVER.captions(ctx, t, CHUNKS, S.capOpts);
  return true;
}
// one layer: screen space, half-res blurred (depth of field) or straight through the camera transform
function drawLayer(L, c, c0, lt, k, post) {
  if (!!L.post !== post || L.hidden || L.alpha === 0) return;
  if (L.screen) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); if (L.alpha != null) ctx.globalAlpha = L.alpha; if (L.blend) ctx.globalCompositeOperation = L.blend; L.draw(ctx, lt, k); ctx.restore(); return; }
  if (L.blur) {
    hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.clearRect(0, 0, half.width, half.height);
    layerTransform(hctx, c, c0, L.depth, 0.5); hctx.save(); L.draw(hctx, lt, k); hctx.restore();
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); if (L.alpha != null) ctx.globalAlpha = L.alpha; if (L.blend) ctx.globalCompositeOperation = L.blend;
    ctx.filter = `blur(${(L.blur * core.VIEW.px).toFixed(2)}px)`; ctx.drawImage(half, 0, 0, W, H); ctx.restore();
    return;
  }
  ctx.save(); layerTransform(ctx, c, c0, L.depth); if (L.alpha != null) ctx.globalAlpha = L.alpha; if (L.blend) ctx.globalCompositeOperation = L.blend;
  L.draw(ctx, lt, k); ctx.restore();
}
window.renderFrame = renderFrame;
window.renderAudioWav = async () => (PIECE.music === false ? null : renderScore(DURATION, PIECE.music || {}));
window.captionsSrt = () => srtFromVoice(VOICE);
window.TIMELINE = { fps: FPS, frames: FRAMES, width: W, height: H, gpu: false, duration: DURATION, shots: SHOTS.map((s) => ({ key: s.key, t0: +s.t0.toFixed(3), t1: +s.t1.toFixed(3), hasScene: !!TOON.scenes[s.key] })), estimated: !!VOICE.estimated, chunks: CHUNKS.length };
// text boxes for the check step: caption + callout rectangles at time t
window.textBoxes = (t) => { const { S } = build(shotAt(t)); return OVER.boxes ? OVER.boxes(ctx, t, CHUNKS, S.callouts, S.capOpts) : []; };
// live preview in a normal browser tab: ?t=3.2 freezes a frame, otherwise it plays (no audio)
if (!QS.has('export')) {
  if (QS.has('t')) renderFrame(parseFloat(QS.get('t')));
  else { const start = performance.now(); const tick = () => { renderFrame(((performance.now() - start) / 1000) % DURATION); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
}
window.READY = true;
