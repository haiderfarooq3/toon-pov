---
name: "toon-pov"
description: "Make a narrated 2D cartoon POV story video in a painted animated-film look (characters with big expressive faces and hands, soft cel shading, rim light, night-blue to golden light, quick cuts, captions that appear word by word mid-frame, number callouts) for 'POV: you...' stories, history stories, before/after stories and product story ads. Free and local: Canvas 2D in headless Chromium, Phonon or Kokoro voice, whisper.cpp word timing, ffmpeg. 9:16 and 16:9 from the same piece. Use when the user asks for a 2D cartoon story video, a POV short, an animated story ad, or this painted toon style."
argument-hint: "[topic or story] [9:16 | 16:9]"
---

# toon-pov

You make 30-90 s story videos where every frame is a small 2D painting built in code: people with big eyes, thick brows and readable hands, painted rooms and landscapes, light that tells the story (a lamp at night, a golden sunrise), quick cuts of 1-2 seconds, and white captions that appear word by word as the narrator speaks. The voice is the clock: each spoken line is a shot, and you cut again inside a line on a word.

Everything runs through `bin/toon-pov.mjs` in this skill folder. Call it `TP="node <this skill dir>/bin/toon-pov.mjs"`. Pieces live in the user's project, e.g. `<project>/pieces/<name>/`.

## 0. Setup check
`$TP doctor` checks Node, ffmpeg, Playwright + Chromium, whisper-cli + model and the narrator, and prints the fix for anything missing. No Phonon yet? `$TP voice --setup` installs it once (free, Python 3.9 or newer). The older Kokoro voices are optional: set `KOKORO_PY` to a Python that has `kokoro-onnx` and `soundfile` if `python` on PATH doesn't.

## 1. Script (facts first)
- 10-14 lines for a 45-60 s Short (about 3 words a second), 30-45 lines for a 3-4 minute video. One idea per line.
- POV stories work in second person ("POV: It's December 1848, and..."). Open on a hook with a date, a number or a strong image; build a before/after arc (night, struggle, turn, golden payoff).
- Check every claim against two reliable sources and keep the list for the description. When sources disagree, use the safer number or cut it.
- Write digits in `text` (they show in the captions) and the spoken form in `say` when the narrator would misread them: `{ "id": "crowd", "text": "about 300,000 people", "say": "about three hundred thousand people" }`. `POV` is spoken fine as `"say": "P.O.V. ..."`.
- A line id can't be `voice`. Put the script in `voice/script.json`: `{ "lead": 0.25, "tail": 1.2, "lines": [{ "id": "hook", "text": "...", "after": 0.3 }] }`.

## 2. Voice + timing
`$TP new <project>/pieces/<name>` copies the starter (`--from gold-rush` copies the full worked example). Edit the script, then `$TP voice <piece> [--voice Juniper] [--speed 1.15]`.
- The narrator writes one take per line, `voice.mjs` joins them, `align.mjs` times every word with whisper.cpp, one line at a time.
- Read the `align: N/M words heard` line (aim for 90%+). Reword anything misheard and redo just those lines with `--only id1,id2`.
- **The narrator** is Phonon, a small voice model that runs on the CPU and reads English only. The default here is `Juniper` at speed 1.15: warm and personal, which suits "POV: you ...". Others: `Miles` (drops low and comes back up: stories, twists, how things work), `Preston` (low, steady, clear: facts, numbers, news, documentary), `Sterling` (a showman: old newsreels, ads), `Micah` (bright and quick: light, funny videos). Pick one with `--voice`, or put `"voice": "Preston"` at the top of script.json; a line can have its own `"voice"` and `"speed"`. Phonon reads a year the way people say it (1849 is "eighteen forty-nine"); for a count, write 1,849 with the comma.
- **One line again:** `--only id1` keeps the voice of the lines around it, and `--seed 2` gives another reading. Put `"seed": 2` on that line in script.json to keep that reading when the whole script is read again.
- **Kokoro** still reads when a script or `--voice` names a Kokoro voice (`am_michael`, `af_heart`, `bm_george` ...), with `--engine kokoro`, when a line isn't in English (Kokoro then reads it with English sounds), and when Phonon isn't installed.

## 3. Scenes
Write `story.js` in the piece folder. One `scenes.<line id> = (S) => { ... }` per line. Cut inside a line with `split(lineId, word, n, newKey)` and add `scenes[newKey]`. Aim for a new shot every 1-2.5 s. Read `examples/gold-rush/story.js` first: 24 shots with close-ups, POV hands, a storm at sea, a river at golden hour and a store.

World units are centimetres, y points down, and a set's floor line is y = 0, so a standing 175 cm person has feet at y = 0 and head top at y = -175. Everything in a shot is placed as the camera sees it at the start of the shot.

Every shot needs:
1. **A look:** `S.look(name)` first: `day, morning, golden, dusk, night, lamp, fridge, storm, indoor`. It sets the key light, shadow colour, rim light, bloom and colour grade.
2. **A set:** `const A = S.set('cabin', {...})` returns anchor points (table top, seat, lamp, window...). Or paint your own with `S.draw((ctx, t, k) => {...}, { depth, blur })` and core shapes.
3. **A subject that acts:** `S.char({...})` with expressions and poses that change on spoken words, or a prop close-up (`S.prop(name, {...})`).
4. **A framed, moving camera:** for people use `S.cam.frame(actor or [actors and boxes], { shot, move, amt })` (see Framing below): it keeps them centred inside the safe area of the current format and adds a gentle eased move. For props and sets: `S.cam.set({ x, y, h })` (h = world height in view; it drifts in 4% by itself), `S.cam.push({ x, y, from, to })`, `S.cam.move({ from: {x,y,h,rot}, to: {...} })`, `S.cam.keys([[t|word, {x,y,h,rot}], ...])`, `.shake(a)`, or `S.cam.frame([[x0, y0, x1, y1]], { shot: 'fs', fill })` on a box. Close-up h 30-60, medium 120-200, wide 400-900.
5. **A callout when a number or name is spoken:** `S.callout('5 MONTHS', { at: 'Five' })`, 1-3 words. Captions are automatic: move them per shot with `S.captions({ y: 0.66 })` when they would cover a face.
6. **Both formats:** the same h shows ~0.56 h of width in 9:16 and ~1.78 h in 16:9. `S.cam.frame` works this out per format; with a hand-set camera keep the subject inside the narrow 9:16 view and let the set fill the wide one (`S.wide` is true in 16:9 if a shot needs a different camera).
7. **Declared subjects for prop close-ups:** `S.subject([x0, y0, x1, y1] or a prop handle, { name })` tells the check what must stay in frame and centred (people are checked automatically).

## Framing (`S.cam.frame`, `S.view`)
`S.cam.frame(subjects, { shot, fill, at, dx, dy, move, amt, ease, rot, rotTo })` works the view out after the scene function has run (call it anywhere in the scene).
- `shot`: `xcu` (face fills the frame), `cu` (head and shoulders), `mcu` (chest up), `ms` (waist up), sized on the first actor's head; `fs` (everything listed fits, ~62% of the height) and `ws` (~34%). `fill` overrides the size, `at` the eye-line height (default 0.29-0.42 of the frame, above the captions at 0.6).
- Every listed person's head, raised or working hands and held props stay inside the safe area (9:16: x 0.06-0.94, 0.06-0.86 in the lower half where the Shorts buttons are, y 0.06-0.80 above the title; 16:9: 0.05-0.95 / 0.06-0.80); the camera pulls back if they don't fit. Props held with `crop: true` (ropes, long poles) may run off the frame.
- `move`: `in` (default, a slow eased push), `out`, `left`, `right`, `none`; `amt` = how much (0.07). `S.view(...)` returns the same `{ x, y, h }` without setting the camera.
- Several people: list them all, e.g. `S.cam.frame([sam, buyer], { shot: 'ms' })`. A two-shot that can't fit at that size becomes wider, never cut off.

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
- `hold(draw(ctx, t, info), opts)` parents a prop to the hand (see Grips). `headPos(t)` gives the eye line, `headBox(t)` the head's world box.
- Sitting or standing at a table or counter: `pose: 'table', poseOpts: { top: A.table.top }` rests the forearms and hands on it; give the person `armsDepth: 1.004` so the arms draw over the table while the body stays behind it.
- `hold-one` places the grip point (where the prop sits) at `{ dx, y }`: keep it at least ~25 cm from the shoulder so the arm doesn't fold; the elbow points out for low holds and down for raised ones (`bend` overrides). `hold-both` centres the two grips on the body (`y`, `x`); a held prop with `anchors` sets the hand spacing itself.
- POV hands: `S.char({ kind: 'hands', pose: 'hold' | 'reach' | 'one' | 'write' | 'rest', poseOpts: { w, y, x }, size })`, positions in fractions of the frame, with `.hold()` (POV props size themselves from `info.span`: e.g. a newspaper exactly `info.span` wide has its side edges in the two pinch grips).

## Grips (props in hands)
A held prop is drawn in grip space: origin at the grip point, +x along the knuckle line (the handle, or the gripped edge), +y toward the fingertips. It moves and turns with the wrist, and the hand closes into the grip's shape. `actor.hold(draw, opts)`:
- `grip`: `wrap` (default for one hand: the prop is drawn first and the whole fist over it, so the fingers wrap the handle and it shows on both sides: tools, poles, ropes, mug handles), `pinch` (default for both hands: palm and fingers behind the prop, the thumb over its front: sheets, plates, a pan held at its rim, a small bead), `hook` (curled fingers a strap hangs from; the prop stays upright and swings while walking: bags, buckets, lanterns), `rest` (the prop sits on an open palm, drawn over the hand).
- `anchor: [x, y]`: the point of YOUR drawing that sits in the grip (a spot on the handle, the edge of a sheet, the rim of a pan, the top of a strap). Draw props so this point is meaningful; never grip a flat prop at its middle (the hand disappears behind it and the check fails).
- `angle` (deg): point the prop's axis this way on screen (-90 up, 0 right, 90 down) and the wrist turns to match. `axis` (default -90 = the prop's own up) says which direction of your drawing is the axis. `tilt` turns it in the hand, `ha` forces the hand angle.
- Both hands: `anchors: [[xL, yL], [xR, yR]]` = where each hand grips (e.g. the two ends of a pan rim): the hands are placed exactly there and the prop keeps its real size.
- `crop: true` (the prop may run off the frame), `name` (used in check messages), `at` / `until` (hold only for part of the shot), `upright`, `swing`, `dx` / `dy`, `mirror` (draw mirrored with a mirrored character; by default text on props stays readable).

## Motion
Characters are never frozen: breathing, a slow weight shift, small hand drift and blinks run by themselves (`idle: 0` turns them off). Poses, turns and head moves blend with a spring (a little overshoot and settle; `spring: false` for a plain ease); the head turns a beat before the body and the hands settle a beat after the arms. `move()` eases in and out by default and the walk cycle plants each foot while the body passes over it (feet don't slide). Use `S.cam.frame` moves or eased `cam.move`, and `core.span(t, t0, t1, 'out3')` / `core.EASE.back` for props that slide or drop, never a linear slide.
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
- `$TP check <piece>` must say `text: PASS`, `layout: PASS` and `deterministic: true`, in each format you export (`--format 16:9`). Text: captions or callouts outside the Shorts safe zone (y 0.08-0.80 of the height, and left of 0.86 of the width in the lower half) and overlaps. Layout (every shot, early, middle and late): a head out of frame, cut by the edge or outside the safe area; a person cut by the left or right edge (except close-ups); a raised or working hand cut off; a held prop more than 12% out of frame, floating off the hand, or burying the hand (`pinch` grip at the prop's middle); people or declared subjects off-centre. Warnings (not failures): the same person jumping more than 4x in size between neighbouring shots, a tiny person, a prop reaching under the Shorts title. Fix the scene (framing, anchors, poses), not the check.
- `$TP export <piece> out.mp4 [--format 16:9]` renders 1080x1920 (or 1920x1080) at 30 fps, H.264 + AAC at about -14 LUFS, writes `out.srt` from the word times, and deletes the frame cache.
- You can't hear the mix. Run whisper on the final MP4 and say so; ask the user to listen once.

## 5. Deliver
Give the MP4 and SRT paths, the shot sheet, the check numbers, the weakest shot, and the source list. Never post anywhere without the user's go-ahead.

## Gotchas
- Deterministic only: use `core.RNG(...keys)`, `core.noise1` and the shot time `t`; never `Math.random()` or the clock. Module-level caches must be keyed by every parameter that changes their output.
- Sets cache their still parts once per shot (covering every camera position of the shot), so a set's `extra(ctx)` callback must not animate; use `live`, `onTable` or `onCounter` for moving things.
- A character standing in front of a counter or table needs a depth above the furniture (`depth: 1.002`); one sitting behind it uses the 'table' pose plus `armsDepth`.
- Don't hand-place props near a hand (`S.draw` at a guessed spot): hold them, so they follow the wrist and the grip order keeps fingers on the right side of the prop.
- Don't clone a channel's or an ad's signature characters, logos or fonts. The look here is a generic 2D cartoon style drawn from scratch.
