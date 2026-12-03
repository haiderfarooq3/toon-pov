---
name: "toon-pov"
description: "Make a narrated 2D cartoon POV story video in a painted animated-film look (characters with big expressive faces and hands, soft cel shading, rim light, night-blue to golden light, quick cuts, captions that appear word by word mid-frame, number callouts) for 'POV: you...' stories, history stories, before/after stories and product story ads. Free and local: Canvas 2D in headless Chromium, Kokoro voice, whisper.cpp word timing, ffmpeg. 9:16 and 16:9 from the same piece. Use when the user asks for a 2D cartoon story video, a POV short, an animated story ad, or this painted toon style."
argument-hint: "[topic or story] [9:16 | 16:9]"
---

# toon-pov

You make 30-90 s story videos where every frame is a small 2D painting built in code: people with big eyes, thick brows and readable hands, painted rooms and landscapes, light that tells the story (a lamp at night, a golden sunrise), quick cuts of 1-2 seconds, and white captions that appear word by word as the narrator speaks. The voice is the clock: each spoken line is a shot, and you cut again inside a line on a word.

Everything runs through `bin/toon-pov.mjs` in this skill folder. Call it `TP="node <this skill dir>/bin/toon-pov.mjs"`. Pieces live in the user's project, e.g. `<project>/pieces/<name>/`.

## 0. Setup check
`$TP doctor` checks Node, ffmpeg, Playwright + Chromium, whisper-cli + model and Kokoro (Python + model files), and prints the fix for anything missing. On Windows set `KOKORO_PY` to a Python that has `kokoro-onnx` and `soundfile` if `python` on PATH doesn't.

## 1. Script (facts first)
- 10-14 lines for a 45-60 s Short (about 3 words a second), 30-45 lines for a 3-4 minute video. One idea per line.
- POV stories work in second person ("POV: It's December 1848, and..."). Open on a hook with a date, a number or a strong image; build a before/after arc (night, struggle, turn, golden payoff).
- Check every claim against two reliable sources and keep the list for the description. When sources disagree, use the safer number or cut it.
- Write digits in `text` (they show in the captions) and the spoken form in `say` when Kokoro would misread them: `{ "id": "crowd", "text": "about 300,000 people", "say": "about three hundred thousand people" }`. `POV` is spoken fine as `"say": "P.O.V. ..."`.
- A line id can't be `voice`. Put the script in `voice/script.json`: `{ "lead": 0.25, "tail": 1.2, "lines": [{ "id": "hook", "text": "...", "after": 0.3 }] }`.

## 2. Voice + timing
`$TP new <project>/pieces/<name>` copies the starter (`--from gold-rush` copies the full worked example). Edit the script, then `$TP voice <piece> [--voice am_michael] [--speed 1.15]`.
- Kokoro writes one take per line, `voice.mjs` joins them, `align.mjs` times every word with whisper.cpp, one line at a time.
- Read the `align: N/M words heard` line (aim for 90%+). Reword anything misheard and redo just those lines with `--only id1,id2`.

## 3. Scenes
Write `story.js` in the piece folder. One `scenes.<line id> = (S) => { ... }` per line. Cut inside a line with `split(lineId, word, n, newKey)` and add `scenes[newKey]`. Aim for a new shot every 1-2.5 s. Read `examples/gold-rush/story.js` first: 24 shots with close-ups, POV hands, a storm at sea, a river at golden hour and a store.

World units are centimetres, y points down, and a set's floor line is y = 0, so a standing 175 cm person has feet at y = 0 and head top at y = -175. Everything in a shot is placed as the camera sees it at the start of the shot.

Every shot needs:
1. **A look:** `S.look(name)` first: `day, morning, golden, dusk, night, lamp, fridge, storm, indoor`. It sets the key light, shadow colour, rim light, bloom and colour grade.
2. **A set:** `const A = S.set('cabin', {...})` returns anchor points (table top, seat, lamp, window...). Or paint your own with `S.draw((ctx, t, k) => {...}, { depth, blur })` and core shapes.
3. **A subject that acts:** `S.char({...})` with expressions and poses that change on spoken words, or a prop close-up (`S.prop(name, {...})`).
4. **A moving camera:** `S.cam.set({ x, y, h })` (h = world height in view; it drifts in 4% by itself), `S.cam.push({ x, y, from, to })`, `S.cam.move({ from: {x,y,h,rot}, to: {...} })`, `S.cam.keys([[t|word, {x,y,h,rot}], ...])`, `.shake(a)`. Close-up h 30-60, medium 120-200, wide 400-900.
5. **A callout when a number or name is spoken:** `S.callout('5 MONTHS', { at: 'Five' })`, 1-3 words. Captions are automatic: move them per shot with `S.captions({ y: 0.66 })` when they would cover a face.
6. **Both formats:** the same h shows ~0.56 h of width in 9:16 and ~1.78 h in 16:9. Keep the subject inside the narrow 9:16 view and let the set fill the wide one (`S.wide` is true in 16:9 if a shot needs a different camera).

Layers: `S.layer(depth, draw, { blur, alpha, blend, screen, post })`. depth 1 = subject plane, < 1 further (moves less with the camera), > 1 foreground. `blur` = depth of field in reference px. `screen: true` draws in pixel space. `post: true` draws after bloom and grade (practical lights keep their colour).

## Characters (`engine/kit/char.js`)
`const you = S.char({ ... })` draws a person with feet at (x, y). Options:
- Placement: `x, y, scale, depth, blur, flip, seed` (the seed fixes blinks and texture; reuse it to keep a character the same across shots).
- Look: `body` slim | average | heavy | muscular, `height`, `headScale`, `fem: true`; `skin` (pale, light, fair, tan, olive, brown, deep or a colour), `eyes` (brown, hazel, green, blue, gray, dark, amber); `hair` short | messy | curly | sidepart | bald | buzz | long | bun, `hairColor`; `beard` none | stubble | full | mustache | chin | goatee | merchant; `nose` button | round | big | long; `jaw` round | narrow | heavy | square | soft.
- Clothes: `outfit` farmer1840 | farmerVest | miner1849 | merchant1840 | hoodie | tee | shirt | apron | dress | blouse, `colors: { shirt, pants, vest, coat }`, `hat` brim | top | cap | null.
- Start state: `expr, pose, poseOpts, stance` (stand | sit | crouch), `turn` (0 front, 0.5 three-quarter, 1 profile; negative faces left; 0.3-0.7 reads best), `gaze: [gx, gy]`, `tilt`, `nod`.

Actor methods (`at` = seconds into the shot or a spoken word; `blend` = seconds):
- `expr(name, at, blend)`: neutral, smile, grin, smirk, smug, sad, cry, worried, tired, exhausted, shock, surprised, awe, hope, determined, angry, disappointed, disgust, laugh, sick, sleep. Blinks, breathing and small eye moves run by themselves.
- `pose(name, at, blend, opts)`: down, hips, crossed, shrug, chest, point, wave, reach, hold-both `{ w, y, swirl }`, hold-one `{ dx, y }` (the right arm; y is measured down from the shoulder: 22 = chest, 55 = hanging, -40 = raised), facepalm, cheer, count, think, rub, run, write, fist, carry, hands-up.
- `stance(name, at, blend)`, `look(gx, gy, at, blend)`, `turn(v, at, blend)`, `turnHead(v, ...)`, `head({ tilt, nod }, at, blend)`, `move({ to: [x, y], t0, t1, gait: 'walk' | 'run' })`, `talk(t0, t1)`.
- `hold(draw(ctx, t, info), { hand: 'R' | 'L' | 'both' })` draws a prop in the hand (with `both`, `info.span` is the distance between the hands). `headPos(t)` gives the eye line for aiming the camera.
- POV hands: `S.char({ kind: 'hands', pose: 'hold' | 'reach' | 'one' | 'write' | 'rest', poseOpts: { w, y, x }, size })`, positions in fractions of the frame, with `.hold()`.
- Crowds: `S.char({ kind: 'crowd', n, x0, x1, y, spread, far, seed, actions: ['dig', 'pan', 'walk', 'stand', 'carry'] })`.

## Sets, props, effects

Sets return anchors so you can place people and props. All take `look`, `blur` ('auto' = sharp in wide shots, soft in close-ups) and `seed`.
- `cabin` (1840s log room): `window, lamp, lampLit, table, chair, fireplace, shelves, door: { x, open }, dust` -> `{ table: { x, y, top }, seat, lamp, window }`.
- `river` (foothills river): `sunX, tents, rocks, fg, flare` -> `{ water: { top, bottom }, bank, sun, horizon }`.
- `sea`: `ship, roll, waves, rain, lightning: [times or words], deck: true` -> `{ horizon, deckY }`.
- `camp` (mining camp): `tents, fire, river, clear` -> `{ ground, fire, tents }`.
- `store` (general store): `counter, prices: [chalkboard lines], scale, lantern` -> `{ counter: { top }, keeper, customer }`.
- `studio` (soft backdrop for close-ups): `color: [top, bottom], bokeh`.
- `kitchen` and `bedroom` (modern): `window, fridge, fridgeOpen, table, clutter, door` / `bed, phone, time, lampOn` -> `{ table, fridge, bed, nightstand, phone }`.

Props are real size in cm with the origin at the bottom centre: `S.prop(name, { x, y, scale, rot, flip, depth, ...options })`. table, chair, stool, oillamp, candle, newspaper (`headline` with `\n`, `date`, `mode: 'held' | 'flat'`), map, goldpan (`view: 'tilt' | 'top' | 'side'`, `flakes`), shovel, pickaxe, sack, barrel, crate (`label`), scale (`load: 'gold'`, `tilt`), coins, nuggets, pouch, bucket, tent, campfire, pinetree, rock, ship, phone (`screen: 'off' | 'alarm' | 'app' | 'chat' | 'home'` or your own `draw`), mug (`steam`), sticky, calendar (`checks`), notebook, laptop, bed, window, door, plant, fridge.

Effects: `S.fx(name, {...})`: light (lamp pool that darkens the rest), shafts (god rays), dust, rain, snow, glints, speed (motion streaks), fog, lightning (`at: [...]`), steam, smoke, embers, flare, flash (cut flash), bokeh.

Your own drawings use the painter in `engine/kit/core.js`: shapes `ellipse, circle, rect, rrect, poly, curve, capsule, blob, union, custom`, then `paint(ctx, shape, { fill, shade, rim, gloss, ink })` for the house finish (gradient body, soft cel shadow away from the light, rim light, ink outline that thickens in close-ups), `flat`, `line`, `glow`, `vgrad`, `text`, plus `RNG`, `noise1`, `span`, `mix`.

## 4. Check, then export
- `$TP still <piece> shots sheet.png --scale 0.25 --cols 6` renders every shot on one sheet (60% into each shot). Also render late frames (88% of each shot) and look at both. Add `--format 16:9` for the wide cut.
- `$TP check <piece>` must say `text: PASS` and `deterministic: true`. It flags captions or callouts outside the Shorts safe zone (y 0.08-0.80 of the height, and left of 0.86 of the width in the lower half) and overlaps.
- `$TP export <piece> out.mp4 [--format 16:9]` renders 1080x1920 (or 1920x1080) at 30 fps, H.264 + AAC at about -14 LUFS, writes `out.srt` from the word times, and deletes the frame cache.
- You can't hear the mix. Run whisper on the final MP4 and say so; ask the user to listen once.

## 5. Deliver
Give the MP4 and SRT paths, the shot sheet, the check numbers, the weakest shot, and the source list. Never post anywhere without the user's go-ahead.

## Gotchas
- Deterministic only: use `core.RNG(...keys)`, `core.noise1` and the shot time `t`; never `Math.random()` or the clock. Module-level caches must be keyed by every parameter that changes their output.
- Sets cache their still parts once per shot (covering every camera position of the shot), so a set's `extra(ctx)` callback must not animate; use `live`, `onTable` or `onCounter` for moving things.
- A character standing in front of a counter or table needs a depth above the furniture (`depth: 1.002`).
- Don't clone a channel's or an ad's signature characters, logos or fonts. The look here is a generic 2D cartoon style drawn from scratch.
