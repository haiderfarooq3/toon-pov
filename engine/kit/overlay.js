// toon-pov overlay: word-timed captions (words appear as they are spoken, POV-story style), big callouts,
// paint grain + vignette. Drawn on the output canvas after the painted frame, so text stays sharp.
import { clamp, RNG, EASE } from './core.js';

const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
// group the voice's words into 1-4 word chunks that break after punctuation
export function buildChunks(voice, opts = {}) {
  const maxW = opts.maxWords ?? 4, maxC = opts.maxChars ?? 22, out = [];
  if (!voice) return out;
  for (const L of voice.lines) {
    let cur = [];
    const flush = () => { if (cur.length) out.push({ text: cur.map((w) => w.w).join(' '), words: cur.map((w) => ({ w: w.w, t0: w.t0, t1: w.t1 })), t0: cur[0].t0, t1: cur[cur.length - 1].t1, line: L.id }); cur = []; };
    for (const w of L.words) {
      const next = [...cur, w], chars = next.map((x) => x.w).join(' ').length;
      if (cur.length && (next.length > maxW || chars > maxC)) flush();
      cur.push(w);
      if (/[.,!?;:]$/.test(w.w)) flush();
    }
    flush();
  }
  // each chunk stays up until the next one starts (or 0.35 s after it ends at a pause)
  for (let i = 0; i < out.length; i++) { const nx = out[i + 1]; out[i].hide = nx ? Math.min(nx.t0, Math.max(out[i].t1 + 0.35, nx.t0 - 0.02)) : out[i].t1 + 0.6; }
  return out;
}

export function makeOverlay(W, H, PIECE) {
  const wide = W > H;
  const C = { size: wide ? 0.062 : 0.05, y: wide ? 0.84 : 0.6, color: '#ffffff', stroke: 0.1, strokeColor: '#1a1410', shadow: 0.35, uppercase: true, reveal: true, ...(PIECE.captions || {}) };
  // grain tile (seeded), drawn with low alpha every frame at a frame-dependent offset
  const grain = document.createElement('canvas'); grain.width = grain.height = 256;
  { const g = grain.getContext('2d'), id = g.createImageData(256, 256), R = RNG('grain'); for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (R.f() - 0.5) * 120; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } g.putImageData(id, 0, 0); }
  const vignette = (x) => { const gr = x.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.38, W / 2, H / 2, Math.hypot(W, H) * 0.62); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(12,8,16,0.38)'); x.fillStyle = gr; x.fillRect(0, 0, W, H); };
  const font = (s) => `800 ${s}px ToonHead, "Arial Black", sans-serif`;
  function fit(x, str, size, maxW) { let s = size; x.font = font(s); while (x.measureText(str).width > maxW && s > 10) { s -= 2; x.font = font(s); } return s; }
  function textBlock(x, str, cx, cy, size, { color = '#fff', stroke = '#111', sw = 0.1, shadow = 0.3, scale = 1, alpha = 1, align = 'center' } = {}) {
    x.save(); x.globalAlpha = alpha; x.translate(cx, cy); x.scale(scale, scale);
    x.font = font(size); x.textAlign = align; x.textBaseline = 'middle';
    if ('letterSpacing' in x) x.letterSpacing = `${Math.round(size * 0.01)}px`;
    if (shadow) { x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = size * shadow; x.shadowOffsetY = size * 0.05; }
    if (sw > 0) { x.lineJoin = 'round'; x.miterLimit = 2; x.lineWidth = size * sw; x.strokeStyle = stroke; x.strokeText(str, 0, 0); x.shadowColor = 'transparent'; }
    x.fillStyle = color; x.fillText(str, 0, 0);
    x.restore();
  }
  const capSize = (x, str) => fit(x, str, Math.round(Math.min(W, H) * C.size), W * (wide ? 0.72 : 0.7)); // 9:16: stay left of the Shorts buttons (0.86 W)
  const capY = (o) => H * (o && o.y != null ? o.y : C.y);
  const calloutGeom = (x, c) => { const size0 = Math.round(Math.min(W, H) * (c.size ?? 0.12) * (wide ? 1.15 : 1)); const size = fit(x, c.text, size0, W * 0.84); const pos = c.pos || 'upper'; const cy = c.y != null ? H * c.y : pos === 'center' ? H * 0.47 : pos === 'lower' ? H * 0.66 : H * (wide ? 0.2 : 0.26); return { size, cx: c.x != null ? W * c.x : W / 2, cy }; };

  return {
    C,
    // captions: the chunk's layout is fixed (centred on the full chunk), words appear as they are spoken
    captions(x, t, chunks, o = {}) {
      if (PIECE.captions === false) return;
      const ch = chunks.find((c) => t >= c.t0 - 0.03 && t < c.hide);
      if (!ch) return;
      const up = (s) => (C.uppercase ? s.toUpperCase() : s);
      const str = up(ch.text), size = capSize(x, str), cy = capY(o);
      x.save(); x.font = font(size); if ('letterSpacing' in x) x.letterSpacing = `${Math.round(size * 0.01)}px`;
      const space = x.measureText(' ').width, widths = ch.words.map((w) => x.measureText(up(w.w)).width), total = widths.reduce((a, b) => a + b, 0) + space * (widths.length - 1);
      x.restore();
      let cx = W / 2 - total / 2;
      ch.words.forEach((w, i) => {
        const k = C.reveal ? clamp((t - w.t0 + 0.04) / 0.09) : 1;
        if (k > 0) textBlock(x, up(w.w), cx + widths[i] / 2, cy + (1 - EASE.out(k)) * size * 0.12, size, { color: C.color, stroke: C.strokeColor, sw: C.stroke, shadow: C.shadow, alpha: k });
        cx += widths[i] + space;
      });
    },
    // callouts: [{ text, t0, t1, pos, y, x, size, color }] in global seconds
    callouts(x, t, list) {
      for (const c of list) {
        if (t < c.t0 || t >= c.t1) continue;
        const k = clamp((t - c.t0) / 0.28), outK = clamp((c.t1 - t) / 0.15), g = calloutGeom(x, c);
        textBlock(x, c.text, g.cx, g.cy, g.size, { color: c.color || '#ffffff', stroke: c.stroke || 'rgba(26,20,16,0.9)', sw: c.sw ?? 0.1, shadow: 0.45, scale: EASE.back(k), alpha: Math.min(1, k * 3) * outK });
      }
    },
    // rectangles for the check step
    boxes(x, t, chunks, list, o = {}) {
      const out = [];
      const ch = chunks.find((c) => t >= c.t0 - 0.03 && t < c.hide);
      if (ch && PIECE.captions !== false && !o.hide) { const str = C.uppercase ? ch.text.toUpperCase() : ch.text, s = capSize(x, str); x.font = font(s); const w = x.measureText(str).width + s * 0.2; out.push({ kind: 'caption', text: str, x: W / 2 - w / 2, y: capY(o) - s * 0.62, w, h: s * 1.24 }); }
      for (const c of list) if (t >= c.t0 && t < c.t1) { const g = calloutGeom(x, c); x.font = font(g.size); const w = x.measureText(c.text).width + g.size * 0.2; out.push({ kind: 'callout', text: c.text, x: g.cx - w / 2, y: g.cy - g.size * 0.62, w, h: g.size * 1.24 }); }
      return out;
    },
    finish(x, frame) {
      if (PIECE.grain !== false) {
        x.save(); x.globalAlpha = PIECE.grainAmount ?? 0.06; x.globalCompositeOperation = 'overlay';
        const R = RNG('gr', Math.floor(frame / 2)); const ox = -R.i(0, 255), oy = -R.i(0, 255);
        for (let yy = oy; yy < H; yy += 256) for (let xx = ox; xx < W; xx += 256) x.drawImage(grain, xx, yy);
        x.restore();
      }
      if (PIECE.vignette !== false) vignette(x);
    },
    textBlock, fit,
  };
}

// SRT cues from the voice words: phrases up to ~42 characters / 7 words, broken at punctuation
export function srtFromVoice(voice) {
  const cues = []; if (!voice) return '';
  for (const L of voice.lines) {
    let cur = [];
    const flush = () => { if (cur.length) cues.push({ t0: cur[0].t0, t1: cur[cur.length - 1].t1, text: cur.map((w) => w.w).join(' ') }); cur = []; };
    for (const w of L.words) { const next = [...cur, w].map((q) => q.w).join(' '); if (cur.length && (next.length > 42 || cur.length >= 7)) flush(); cur.push(w); if (/[.!?;:]$/.test(w.w) || (/,$/.test(w.w) && cur.length >= 4)) flush(); }
    flush();
  }
  const ts = (s) => { const ms = Math.max(0, Math.round(s * 1000)), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  for (let i = 0; i < cues.length; i++) { const nx = cues[i + 1]; cues[i].end = Math.max(cues[i].t1 + 0.15, cues[i].t0 + 0.6); if (nx) cues[i].end = Math.min(cues[i].end, nx.t0 - 0.02); }
  return cues.map((c, i) => `${i + 1}\n${ts(c.t0)} --> ${ts(c.end)}\n${c.text}\n`).join('\n');
}
export { norm };
