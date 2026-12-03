// A starter toon-pov piece: three shots, one per voice line. Replace the script, run voice, then build your scenes.
// Each scenes.<line id> paints a fresh 2D set for that line. S.at('word') gives the local time of a spoken word.
// Units are cm, y points down, the floor line is y = 0 (a standing person's feet). See SKILL.md for the full API.
const { scenes, core } = TOON;

const YOU = { outfit: 'hoodie', hair: 'messy', hairColor: 'brown', beard: 'stubble', eyes: 'hazel', skin: 'light', seed: 'you' };

scenes.late = (S) => { // "POV: it's 2 a.m. and you're still up."
  S.look('night');
  const A = S.set('kitchen', { fridge: 240 });
  const you = S.char({ ...YOU, x: A.table.x, y: A.table.y - 10, depth: 0.999, expr: 'tired', pose: 'count' });
  you.look(0, 0.6, 0);
  S.prop('mug', { x: A.table.x + 30, y: A.table.top, steam: true, depth: 1.003 });
  S.cam.push({ x: A.table.x, y: -110, from: 300, to: 250 });
};

scenes.promise = (S) => { // "You promise yourself tomorrow will be different."
  S.look('lamp');
  S.set('studio', { color: ['#141b38', '#2a2f52'], bokeh: true });
  const you = S.char({ ...YOU, turn: 0.3, expr: 'worried' });
  you.expr('determined', 'tomorrow', 0.35).look(0.2, 0, 0);
  const [hx, hy] = you.headPos(0);
  S.cam.push({ x: hx, y: hy + 0.12 * 60, from: 70, to: 56 }); // eye line at ~0.38 of the frame, above the captions
};

scenes.morning = (S) => { // "And this time, it is."
  S.look('morning');
  const A = S.set('kitchen', {});
  const you = S.char({ ...YOU, x: -150, y: 10, turn: 0.2, expr: 'smile', pose: 'hips' });
  you.expr('grin', 'is', 0.3);
  S.fx('shafts', { x: -60, y: -160, angle: 20, amt: 0.4 });
  S.fx('dust', { count: 40 });
  S.cam.move({ from: { x: -140, y: -100, h: 320 }, to: { x: -130, y: -105, h: 280 } });
};
