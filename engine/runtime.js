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

// ---------- safe areas (fractions of the frame) ----------
// 9:16: the Shorts title and channel name cover the bottom ~20%, the like/comment buttons the right edge of the lower half.
// Framing keeps subjects inside these; the check step fails anything important that leaves them.
export const SAFE = WIDE ? { x0: 0.05, x1: 0.95, x1Low: 0.95, yLow: 0.5, y0: 0.06, y1: 0.8 } : { x0: 0.06, x1: 0.94, x1Low: 0.86, yLow: 0.5, y0: 0.06, y1: 0.8 };

// ---------- measuring: draw one thing alone into a scratch canvas and find its painted pixels ----------
const MS = 384, MC = mk(MS, MS), mctx = MC.getContext('2d', { willReadFrequently: true });
// world-space box [x0, y0, x1, y1] of what draw(ctx, t, k) paints, searching the window `guess` (grows if the drawing
// touches its edges). Returns null when nothing is painted.
function measureWorld(draw, t, k, guess) {
  let [x0, y0, x1, y1] = guess;
  for (let pass = 0; pass < 5; pass++) {
    const w = x1 - x0, h = y1 - y0, s = MS / Math.max(w, h);
    mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.globalAlpha = 1; mctx.globalCompositeOperation = 'source-over'; mctx.filter = 'none'; mctx.clearRect(0, 0, MS, MS);
    mctx.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
    mctx.save(); try { draw(mctx, t, k); } catch (e) { console.warn('measure:', e.message); } mctx.restore();
    const d = mctx.getImageData(0, 0, MS, MS).data;
    let bx0 = MS, by0 = MS, bx1 = -1, by1 = -1;
    for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) if (d[(y * MS + x) * 4 + 3] > 40) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    if (bx1 < 0) return null;
    const touch = bx0 <= 0 || by0 <= 0 || bx1 >= MS - 1 || by1 >= MS - 1;
    const box = [x0 + bx0 / s, y0 + by0 / s, x0 + (bx1 + 1) / s, y0 + (by1 + 1) / s];
    if (!touch || pass === 4) return box;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.max(w, h); x0 = cx - R * 1.5; x1 = cx + R * 1.5; y0 = cy - R * 1.5; y1 = cy + R * 1.5;
  }
  return null;
}
const unionBox = (a, b) => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);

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
    // frame subjects inside the safe area (see S.view) with a gentle move: move 'in' (default) | 'out' | 'left' | 'right' |
    // 'none', amt = how much (0.07 = 7% zoom), ease. The view is worked out after the scene function has run, so call it
    // anywhere in the scene. Returns the camera.
    frame(subjects, o = {}) {
      let v = null; const get = () => v || (v = frameView(S, subjects, o));
      const mv = o.move || 'in', amt = o.amt ?? (mv === 'left' || mv === 'right' ? 0.05 : 0.07), ez = EASE[o.ease || 'inOut'] || EASE.inOut, rot0 = o.rot ?? 0, rot1 = o.rotTo ?? rot0;
      fn = (t) => {
        const q = get(), k = ez(t / Math.max(1e-3, S.dur)), at = q.at;
        let hh = q.h, x = q.x;
        if (mv === 'in') hh = q.h * lerp(1 + amt, 1, k); else if (mv === 'out') hh = q.h * lerp(1, 1 + amt, k);
        else if (mv === 'left' || mv === 'right') x = q.x + (mv === 'left' ? 1 : -1) * lerp(0.5, -0.5, k) * amt * q.h * S.aspect;
        return { x, y: q.fy + (0.5 - at) * hh, h: hh, rot: lerp(rot0, rot1, k) };
      };
      return C;
    },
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
  const S = { key: shot.key, t0: shot.t0, t1: shot.t1, dur: shot.t1 - shot.t0, line: shot.line, index: shot.index, format: FORMAT, wide: WIDE, W, H, aspect: W / H, layers: [], updaters: [], callouts: [], actors: [], subjects: [], safe: SAFE, rng: RNG('shot', shot.key, shot.index), core, kit: { SETS, PROPS, FX }, lookName: 'day', lookOver: {}, capOpts: {} };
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
    h.layer = S.layer(o.depth ?? 1, (c, t, k) => { if (h.hidden || h.alpha <= 0) return; c.save(); if (h.alpha < 1) c.globalAlpha *= h.alpha; c.translate(h.x, h.y); if (h.rot) c.rotate(h.rot * core.DEG); c.scale(h.scale * (h.flip ? -1 : 1), h.scale); draw(c, h, t, S); c.restore(); }, { blur: o.blur });
    if (o.subject) S.subjects.push({ x: h, ...(typeof o.subject === 'object' ? o.subject : {}) });
    return h;
  };
  S.fx = (name, o = {}) => { const f = FX[name]; if (!f) throw new Error(`no fx "${name}"`); return f(S, o); };
  // a character (see kit/char.js): returns an actor; it draws itself in a layer at o.depth (default 1).
  // o.armsDepth: draw the near arms, hands and held props in their own layer at that depth (hands resting on a table or
  // counter that stands in front of the body: body at depth 1, table at 1.001, armsDepth 1.004).
  S.char = (o = {}) => {
    const a = makeChar(S, o);
    if (o.armsDepth != null && a.isActor && !a.pov) { S.layer(o.depth ?? 1, (c, t) => a.draw(c, t, 'body'), { blur: o.blur }); S.layer(o.armsDepth, (c, t) => a.draw(c, t, 'arms'), { blur: o.blur }); }
    else S.layer(o.depth ?? 1, (c, t) => a.draw(c, t), { blur: o.blur });
    if (o.kind !== 'crowd') S.actors.push(a);
    a.crop = !!o.crop; a.blurred = !!o.blur;
    return a;
  };
  // declare something the check step must keep in frame and centred (a prop close-up, a sign): a prop handle, a layer,
  // an actor or a world box [x0, y0, x1, y1]. o: { crop: true } allows it to run off the frame edges.
  S.subject = (x, o = {}) => { S.subjects.push({ x, ...o }); return x; };
  // world box of a subject, unioned over the whole shot (or at one time t)
  S.bounds = (x, t = 'span') => boundsOf(S, x, t);
  // a view { x, y, h } that frames subjects inside this format's safe area (see frameView below)
  S.view = (subjects, o = {}) => frameView(S, subjects, o);
  // a custom drawing at the subject plane (or any depth): S.draw((ctx, t, k) => {...}, { depth, blur })
  S.draw = (draw, o = {}) => S.layer(o.depth ?? 1, draw, o);
  S.cam = makeCam(S);
  // callout(text, { at: word | seconds, until: word | seconds, pos: 'upper'|'center'|'lower', y, size, color })
  S.callout = (text, o = {}) => { const a = S.tt(o.at, 0.1), b = S.tt(o.until, S.dur); S.callouts.push({ ...o, text, t0: S.t0 + a, t1: S.t0 + b }); return S; };
  // caption placement for this shot: { y } (fraction of the frame height), { hide: true }
  S.captions = (o = {}) => { S.capOpts = o; return S; };
  return S;
}
// ---------- framing ----------
// world box of a subject: an actor (its painted figure incl. held props), a prop handle, a layer, a box, or a list
function boundsAt(S, x, t) {
  if (!x) return null;
  if (Array.isArray(x) && x.length === 4 && typeof x[0] === 'number') return x;
  if (Array.isArray(x)) { let b = null; for (const y of x) b = unionBox(b, boundsAt(S, y, t)); return b; }
  const k = t / Math.max(1e-3, S.dur);
  if (x.isActor && !x.pov) { const hb = x.headBox(t), g = hb.h * 6.5; return measureWorld((c, tt) => x.draw(c, tt), t, k, [hb.cx - g * 0.6, hb.y0 - g * 0.15, hb.cx + g * 0.6, hb.y0 + g * 1.05]); }
  if (x.layer && x.layer.draw) { const s = x.scale ?? 1; return measureWorld(x.layer.draw, t, k, [(x.x ?? 0) - 160 * s, (x.y ?? 0) - 260 * s, (x.x ?? 0) + 160 * s, (x.y ?? 0) + 60 * s]); }
  if (typeof x.draw === 'function') return measureWorld(x.draw, t, k, [-300, -300, 300, 300]);
  if (x.box) return x.box;
  return null;
}
const SPAN = [0, 0.25, 0.5, 0.75, 0.999];
function boundsOf(S, x, t = 'span') { if (t !== 'span') return boundsAt(S, x, t); let b = null; for (const f of SPAN) b = unionBox(b, boundsAt(S, x, f * S.dur)); return b; }
// shot sizes: head = the lead's head height (hat included) as a fraction of the frame height, eye = where the eye line
// sits (0 top .. 1 bottom); fill = fraction of the frame height the subjects' box fills
export const SHOT_SIZES = { xcu: { head: 0.62, eye: 0.42 }, cu: { head: 0.3, eye: 0.36 }, mcu: { head: 0.2, eye: 0.33 }, ms: { head: 0.13, eye: 0.29 }, fs: { fill: 0.62 }, ws: { fill: 0.34 } };
// S.view(subjects, o) -> { x, y, h, at, fy }: a camera view that keeps the subjects centred inside this format's safe area.
//   subjects: an actor, a prop handle, a layer, a box, or a list (the first actor leads)
//   o.shot: 'xcu' | 'cu' | 'mcu' | 'ms' (sized on the lead's head) | 'fs' | 'ws' (fit everything listed)
//   o.fill / o.at override the size and the eye-line (or centre) height; o.dx, o.dy nudge in frame fractions;
//   o.t: 'span' (default: hold everything over the whole shot) or a time in seconds.
//   Held props of the lead and every other listed subject are kept inside the safe width (the camera pulls back if needed).
function frameView(S, subjects, o = {}) {
  const list = Array.isArray(subjects) && !(subjects.length === 4 && typeof subjects[0] === 'number') ? subjects.filter(Boolean) : [subjects];
  const lead = list.find((x) => x && x.isActor && !x.pov), shot = o.shot || (lead ? 'ms' : 'fs'), def = SHOT_SIZES[shot] || SHOT_SIZES.ms;
  const A = SAFE, aspect = S.aspect, safeW = A.x1Low - A.x0, cxF = (A.x0 + A.x1Low) / 2, tt = o.t ?? 'span';
  const times = tt === 'span' ? SPAN.map((f) => f * S.dur) : [tt];
  let x, y, h, at, fy;
  if (def.head && lead) {
    let hx = 0, hy = 0, hh = 0, hb0 = null; for (const ti of times) { const b = lead.headBox(ti); hx += b.cx; hy += b.eyeY; hh += b.hf; hb0 = unionBox(hb0, [b.x0, b.y0, b.x1, b.y1]); }
    hx /= times.length; hy /= times.length; hh /= times.length;
    h = hh / (o.fill ?? def.head); at = o.at ?? def.eye;
    // what must stay in view: the heads, raised or working hands and held props of every listed person (props marked crop
    // may run off the frame), plus the other listed subjects
    let keep = hb0;
    for (const s of list) {
      if (s && s.isActor && !s.pov) {
        for (const ti of times) {
          const b = s.headBox(ti); if (s !== lead) keep = unionBox(keep, [b.x0, b.y0, b.x1, b.y1]);
          const win = [b.cx - b.h * 5, b.y0 - b.h * 4, b.cx + b.h * 5, b.y0 + b.h * 6], F = s.frame(ti), hip = s.y + F.my + lerp(F.B.shY, F.B.hipY, 0.55) * s.scale;
          for (const it of s.items || []) if (!it.hidden && !it.crop && ti >= it.t0 && ti < it.t1) keep = unionBox(keep, measureWorld((c, t2) => s.draw(c, t2, { item: it }), ti, ti / S.dur, win));
          for (const sd of ['L', 'R']) { const hb = measureWorld((c, t2) => s.draw(c, t2, { hand: sd }), ti, ti / S.dur, win); if (hb && (hb[1] + hb[3]) / 2 < hip) keep = unionBox(keep, hb); }
        }
      } else if (s !== lead) keep = unionBox(keep, boundsOf(S, s, tt));
    }
    const kw = keep[2] - keep[0]; if (kw > safeW * aspect * h * 0.98) h = kw / (safeW * aspect * 0.98);
    // vertically: kept things stay between the top of the safe area and its bottom (above the Shorts title)
    const below = keep[3] - hy; if (below > (A.y1 - at) * h * 0.98) h = Math.max(h, below / ((A.y1 - at) * 0.98));
    const above = hy - keep[1]; if (above > (at - A.y0) * h * 0.98) h = Math.max(h, above / ((at - A.y0) * 0.98));
    // centre the kept box, but keep the lead's face near the middle; then make sure the box still fits around that centre
    x = (keep[0] + keep[2]) / 2; const lim = 0.15 * h * aspect; x = clamp(x, hx - lim, hx + lim);
    const half = Math.max(x - keep[0], keep[2] - x); if (half > safeW * 0.5 * aspect * h * 0.98) h = half / (safeW * 0.5 * aspect * 0.98);
    fy = hy; y = fy + (0.5 - at) * h;
  } else {
    const all = boundsOf(S, list, tt) || [-100, -200, 100, 0], bw = all[2] - all[0], bh = all[3] - all[1];
    at = o.at ?? (A.y0 + A.y1) / 2 - 0.02;
    h = Math.max(bh / (o.fill ?? def.fill ?? 0.62), bw / (safeW * aspect * 0.96));
    x = (all[0] + all[2]) / 2; fy = (all[1] + all[3]) / 2; y = fy + (0.5 - at) * h;
  }
  x += (0.5 - cxF) * h * aspect + (o.dx ?? 0) * h * aspect;
  const dy = (o.dy ?? 0) * h; y += dy; fy += dy;
  return { x, y, h, at, fy };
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
function layerTransform(x, c, c0, d, sc = 1, ox = 0, oy = 0) {
  const s0 = H / c0.h, s = H / c.h, sd = s0 * Math.pow(s / s0, d);
  const cx = c0.x + (c.x - c0.x) * d, cy = c0.y + (c.y - c0.y) * d;
  x.setTransform(1, 0, 0, 1, ox, oy);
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

// ---------- layout probe (used by `toon-pov check`) ----------
// Draws each subject alone (1/4 size, with half a frame of room around it) through the shot's camera and reports what
// breaks the framing rules: heads or held props leaving the frame or the safe area, props that float off the hand or bury
// it, people cut by the side edges, raised hands cut off, subjects off-centre.
const PQ = 4, PW = Math.ceil(W / PQ), PH = Math.ceil(H / PQ), PX = Math.ceil(PW / 2), PY = Math.ceil(PH / 2), PCW = PW + 2 * PX, PCH = PH + 2 * PY;
const PC = mk(PCW, PCH), pctx = PC.getContext('2d', { willReadFrequently: true }); pctx.__frame = { x: PX, y: PY, w: PW, h: PH };
function probeMask(draw, c, c0, depth) {
  pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.globalAlpha = 1; pctx.globalCompositeOperation = 'source-over'; pctx.filter = 'none'; pctx.clearRect(0, 0, PCW, PCH);
  layerTransform(pctx, c, c0, depth, 1 / PQ, PX, PY);
  pctx.save(); try { draw(pctx); } catch (e) { console.warn('probe:', e.message); } pctx.restore();
  const d = pctx.getImageData(0, 0, PCW, PCH).data, m = new Uint8Array(PCW * PCH);
  let n = 0, nin = 0, nl = 0, nr = 0, x0 = PCW, y0 = PCH, x1 = -1, y1 = -1;
  for (let y = 0; y < PCH; y++) for (let x = 0; x < PCW; x++) {
    if (d[(y * PCW + x) * 4 + 3] <= 60) continue;
    m[y * PCW + x] = 1; n++;
    if (x < PX) nl++; else if (x >= PX + PW) nr++; else if (y >= PY && y < PY + PH) nin++;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { m, n, nin, nl, nr, box: n ? [(x0 - PX) / PW, (y0 - PY) / PH, (x1 + 1 - PX) / PW, (y1 + 1 - PY) / PH] : null };
}
const overlapN = (a, b) => { let n = 0; for (let i = 0; i < a.m.length; i++) if (a.m[i] && b.m[i]) n++; return n; };
// does mask a come within r probe pixels of mask b?
function touches(a, b, r = 2) {
  for (let y = 0; y < PCH; y++) for (let x = 0; x < PCW; x++) {
    if (!a.m[y * PCW + x]) continue;
    for (let dy = -r; dy <= r; dy++) { const yy = y + dy; if (yy < 0 || yy >= PCH) continue; for (let dx = -r; dx <= r; dx++) { const xx = x + dx; if (xx >= 0 && xx < PCW && b.m[yy * PCW + xx]) return true; } }
  }
  return false;
}
function worldToFrame(p, c, c0, d) {
  const s0 = H / c0.h, s = H / c.h, sd = s0 * Math.pow(s / s0, d), cx = c0.x + (c.x - c0.x) * d, cy = c0.y + (c.y - c0.y) * d, r = c.rot ? c.rot * core.DEG * Math.min(1, d) : 0;
  let x = (p[0] - cx) * sd, y = (p[1] - cy) * sd; if (r) { const cr = Math.cos(r), sr = Math.sin(r); [x, y] = [x * cr - y * sr, x * sr + y * cr]; }
  return [(x + W / 2) / W, (y + H / 2) / H];
}
const GRIP_ORDER = { wrap: 'behind', hook: 'behind', pinch: 'thumb', rest: 'over' };
window.layoutAt = (t) => {
  t = clamp(t, 0, DURATION - 1e-4);
  const { shot, S } = build(shotAt(t)); const lt = t - shot.t0, k = lt / S.dur;
  core.setLook(S.lookName, S.lookOver); for (const f of S.updaters) f(lt, k);
  const c = S.cam.get(lt), c0 = S.cam0, fails = [], warns = [], heads = [];
  const pct = (v) => `${Math.round(v * 100)}%`;
  for (const a of S.actors) {
    if (a.hidden || a.alpha <= 0.05 || !a.isActor) continue;
    const d = a.depth ?? 1, name = a.o?.name || a.seed || 'person';
    const live = (a.items || []).filter((it) => !it.hidden && lt >= it.t0 + 0.18 && lt < it.t1 - 0.18);
    const hands = {};
    const handMask = (sd) => hands[sd] || (hands[sd] = probeMask((x) => a.draw(x, lt, { hand: sd }), c, c0, d));
    if (!a.pov) {
      const body = probeMask((x) => a.draw(x, lt), c, c0, d);
      if (!body.n || body.nin < body.n * 0.02) continue; // not in this frame
      const hb = a.headBox(lt), p0 = worldToFrame([hb.x0, hb.y0], c, c0, d), p1 = worldToFrame([hb.x1, hb.y1], c, c0, d), eye = worldToFrame([hb.cx, hb.eyeY], c, c0, d);
      const hbox = [Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1])], hh = hbox[3] - hbox[1];
      heads.push({ box: hbox, h: hh, seed: a.seed, name });
      if (hbox[2] < 0 || hbox[0] > 1 || hbox[3] < 0 || hbox[1] > 1) fails.push(`${name}: head out of frame`);
      else if (hh > 0.5) { if (eye[0] < 0.18 || eye[0] > 0.82 || eye[1] < 0.15 || eye[1] > 0.62) fails.push(`${name}: eyes too near the edge in a close-up`); }
      else if (hbox[0] < -0.004 || hbox[2] > 1.004 || hbox[1] < -0.004) fails.push(`${name}: head cut by the frame edge`);
      else if (hbox[1] < SAFE.y0 * 0.4 || hbox[3] > SAFE.y1 || hbox[0] < SAFE.x0 * 0.5 || hbox[2] > (hbox[3] > SAFE.yLow ? SAFE.x1Low : SAFE.x1)) fails.push(`${name}: head outside the safe area`);
      if (!a.crop && !a.blurred && hh < 0.17 && body.n && (body.nl + body.nr) / body.n > 0.06) fails.push(`${name}: cut by the ${body.nl > body.nr ? 'left' : 'right'} edge (${pct((body.nl + body.nr) / body.n)} outside)`);
      // raised or working hands must stay in frame (hands hanging at the sides may be cut by the bottom)
      const F = a.frame(lt), hipF = worldToFrame([a.x, a.y + F.my + lerp(F.B.shY, F.B.hipY, 0.55) * a.scale], c, c0, d)[1];
      for (const sd of ['L', 'R']) {
        const hm = handMask(sd); if (!hm.n || !hm.box) continue;
        const cy = (hm.box[1] + hm.box[3]) / 2; if (cy > hipF) continue;
        if (hm.nin / hm.n < 0.6) fails.push(`${name}: ${sd === 'L' ? 'left' : 'right'} hand cut by the frame`);
      }
    }
    for (const it of live) {
      const im = probeMask((x) => a.draw(x, lt, { item: it }), c, c0, d);
      if (!im.n) { if (!it.box) warns.push(`${name}: held ${it.name} draws nothing`); continue; }
      const outF = 1 - im.nin / im.n;
      if (outF > 0.12 && !it.crop) fails.push(`${name}: held ${it.name} ${pct(outF)} out of frame`);
      else if (!WIDE && !it.crop && im.box && im.box[3] > SAFE.y1 + 0.04) warns.push(`${name}: held ${it.name} reaches under the Shorts title`);
      for (const sd of (it.hand === 'both' ? ['L', 'R'] : [it.hand])) {
        const hm = handMask(sd); if (!hm.n) continue;
        if (!touches(im, hm, 2)) fails.push(`${name}: held ${it.name} floats off the ${sd === 'L' ? 'left' : 'right'} hand`);
        if (GRIP_ORDER[it.grip] === 'thumb' && 1 - overlapN(hm, im) / hm.n < 0.22) fails.push(`${name}: ${sd === 'L' ? 'left' : 'right'} hand buried in ${it.name} (grip it at an edge: anchor)`);
      }
    }
  }
  // the group of heads sits near the middle
  const vis = heads.filter((h) => h.box[2] > 0 && h.box[0] < 1);
  if (vis.length) { const x0 = Math.min(...vis.map((h) => Math.max(0, h.box[0]))), x1 = Math.max(...vis.map((h) => Math.min(1, h.box[2]))), cx = (x0 + x1) / 2, lo = WIDE ? 0.25 : 0.3; if (cx < lo || cx > 1 - lo) fails.push(`people off-centre (heads centred at ${cx.toFixed(2)} of the width)`); }
  // declared subjects (prop close-ups): in frame and centred
  for (const sub of S.subjects) {
    const x = sub.x, d = x.layer?.depth ?? x.depth ?? 1;
    let mask = null;
    if (Array.isArray(x)) { const a0 = worldToFrame([x[0], x[1]], c, c0, d), a1 = worldToFrame([x[2], x[3]], c, c0, d); mask = { box: [a0[0], a0[1], a1[0], a1[1]], n: 1, nin: 1 }; }
    else if (x.isActor) mask = probeMask((q) => x.draw(q, lt), c, c0, d);
    else if (x.layer?.draw) mask = probeMask((q) => x.layer.draw(q, lt, k), c, c0, d);
    else if (typeof x.draw === 'function') mask = probeMask((q) => x.draw(q, lt, k), c, c0, d);
    if (!mask || !mask.n || !mask.box) continue;
    const nm = sub.name || x.name || 'subject', outF = 1 - mask.nin / mask.n, cx = (Math.max(0, mask.box[0]) + Math.min(1, mask.box[2])) / 2;
    if (!sub.crop && outF > 0.1) fails.push(`${nm}: ${pct(outF)} out of frame`);
    if (cx < 0.25 || cx > 0.75) fails.push(`${nm}: off-centre (centre at ${cx.toFixed(2)} of the width)`);
  }
  const lead = heads[0] || null;
  return { shot: shot.key, t: +t.toFixed(2), fails, warns, lead: lead ? { seed: lead.seed, h: +lead.h.toFixed(3) } : null };
};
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
