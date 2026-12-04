// A starter toon-pov piece: three shots, one per voice line. Replace the script, run voice, then build your scenes.
// Each scenes.<line id> paints a fresh 2D set for that line. S.at('word') gives the local time of a spoken word.
// Units are cm, y points down, the floor line is y = 0 (a standing person's feet). See SKILL.md for the full API.
// Frame people with S.cam.frame(actor, { shot }) so they stay centred in the safe area of both 9:16 and 16:9, put props
// in hands with actor.hold(draw, { grip, anchor }) and rest hands on tables with the 'table' pose.
const { scenes, core } = TOON;
const { paint, rrect } = core;

const YOU = { outfit: 'hoodie', hair: 'messy', hairColor: 'brown', beard: 'stubble', eyes: 'hazel', skin: 'light', seed: 'you' };
// a mug drawn with its handle at the origin, so a wrap grip closes around the handle
function mug(c) {
  c.save(); c.lineWidth = 1.4; c.strokeStyle = '#b9c3cc'; c.beginPath(); c.arc(-1.2, 0, 2.6, 0, Math.PI * 2); c.stroke(); c.restore();
  paint(c, rrect(-13, -6, 10.5, 12.5, 2), { fill: '#e8eef2', ink: 0.6, shade: 0.3 });
}

scenes.late = (S) => { // "POV: it's 2 a.m. and you're still up."
  S.look('night');
  const A = S.set('kitchen', { fridge: 240 });
  // sitting at the table: the body behind the table, forearms and hands resting on it (armsDepth draws them on top)
  const you = S.char({ ...YOU, x: A.table.x, y: A.table.y - 10, depth: 0.999, stance: 'sit', expr: 'tired', pose: 'table', poseOpts: { top: A.table.top }, armsDepth: 1.004 });
  you.look(0, 0.6, 0);
  S.prop('mug', { x: A.table.x + 30, y: A.table.top, steam: true, depth: 1.003 });
  S.cam.frame(you, { shot: 'ms', move: 'in', amt: 0.1 });
};

scenes.promise = (S) => { // "You promise yourself tomorrow will be different."
  S.look('lamp');
  S.set('studio', { color: ['#141b38', '#2a2f52'], bokeh: true });
  const you = S.char({ ...YOU, turn: 0.3, expr: 'worried', pose: 'hold-one', poseOpts: { dx: 18, y: 30 } });
  you.hold(mug, { hand: 'R', grip: 'wrap', angle: -90, name: 'mug' }); // the fist wraps the handle; the mug hangs beside it
  you.expr('determined', 'tomorrow', 0.35).look(0.2, 0, 0);
  S.cam.frame(you, { shot: 'cu', move: 'in', amt: 0.12 }); // eye line at ~0.36 of the frame, above the captions
};

scenes.morning = (S) => { // "And this time, it is."
  S.look('morning');
  const A = S.set('kitchen', {});
  const you = S.char({ ...YOU, x: -150, y: 10, turn: 0.2, expr: 'smile', pose: 'hips' });
  you.expr('grin', 'is', 0.3).move({ to: [-120, 10], t0: 0.2, t1: 1.6 });
  S.fx('shafts', { x: -60, y: -160, angle: 20, amt: 0.4 });
  S.fx('dust', { count: 40 });
  S.cam.frame(you, { shot: 'fs', move: 'in', amt: 0.08 });
};
