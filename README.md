# toon-pov

Make 2D cartoon POV story videos in code: painted characters with big expressive faces, light that goes from night blue to golden morning, quick cuts, and captions that appear word by word as the narrator speaks. It is a Claude Code skill: you give Claude a story, it writes the script, voices it, builds every shot in code and exports the MP4.

Free and local. Frames are drawn with Canvas 2D in headless Chromium, the voice is Kokoro, word timing comes from whisper.cpp and ffmpeg encodes the result. No API keys, no paid models, no stock footage. One piece renders both a 9:16 Short and a 16:9 video.

Demo: https://youtube.com/shorts/Q_bOpLHRPmY (a 46 second Short made from `examples/gold-rush`, public from December 5, 2026)

Write-up: https://haiderfarooq.dev/blog/toon-pov-2d-cartoon-story-videos-in-code

![Frames from the demo](docs/demo-frames.jpg)

## What's in it

- **Characters** drawn from shapes: eyes that blink and look around, eyebrows and mouths that change expression on a spoken word (smile, sad, cry, shock, awe, tired, determined and more), arms with big readable hands, front, three-quarter and side views, several builds and outfits (1840s farmer and merchant, hoodie, t-shirt, shirt, dress). Sleeves grow out of the shoulders without seams, and the far arm of a turned body goes behind it.
- **Props that sit in the hands**: a grip system parents each held prop to the hand at a grip point. Fists close around handles, sheets and pan rims are pinched with the thumb in front, bags hang from curled fingers and swing as you walk, and two-handed props put each hand on its own handle. Hands can rest on tables and counters.
- **Framing** that keeps people and their props centred inside the safe area of both 9:16 and 16:9 (`S.cam.frame(actor, { shot: 'cu' })`), with gentle eased camera moves.
- **Natural motion**: eased walks with planted feet, spring-eased poses with a little follow-through, the head turning before the body, breathing, weight shifts and idle drift.
- **Painted sets**: cabin, river, stormy sea, mining camp, general store, kitchen, bedroom and a soft studio backdrop for close-ups.
- **Looks** for day, morning, golden hour, dusk, night, lamp light, fridge glow and storms: soft cel shading, rim light, bloom, light shafts, dust, rain, lightning and glints.
- **Captions** that appear word by word mid-frame, number callouts that pop on the spoken word, and an SRT file.
- **A check step** that fails text outside the Shorts safe zone, heads or held props leaving the frame or safe area, props floating off a hand or burying it, people cut by the frame edges, subjects off-centre, and frames that don't render the same twice.

## Install

```bash
git clone https://github.com/haiderfarooq3/toon-pov ~/.claude/skills/toon-pov
cd ~/.claude/skills/toon-pov
npm install
npx playwright install chromium
node bin/toon-pov.mjs doctor
```

`doctor` checks Node 18+, ffmpeg, Playwright + Chromium, whisper.cpp (`whisper-cli` and `ggml-base.en.bin` in `~/.cache/whisper/`) and Kokoro (`pip install kokoro-onnx soundfile`, plus `kokoro-v1.0.onnx` and `voices-v1.0.bin` in `~/.cache/kokoro/models` and `~/.cache/kokoro/voices`). It prints the fix for anything missing.

## Use it

Ask Claude Code for a story ("make a 45 second POV Short about the Gold Rush in the toon-pov style"), or run the steps yourself:

```bash
TP="node ~/.claude/skills/toon-pov/bin/toon-pov.mjs"
$TP new pieces/my-story                 # or: --from gold-rush for the full example
# edit pieces/my-story/voice/script.json, then:
$TP voice pieces/my-story --voice am_michael --speed 1.15
# write pieces/my-story/story.js (one scene per voice line), then:
$TP still pieces/my-story shots sheet.png --scale 0.25 --cols 6
$TP check pieces/my-story
$TP export pieces/my-story my-story.mp4                 # 1080x1920
$TP export pieces/my-story my-story-wide.mp4 --format 16:9
```

`SKILL.md` has the full scene API: characters, expressions, poses, sets, props, effects, camera moves and captions.

## Tested on

- Windows 11 laptop (Intel Iris Xe), Node 24, Chromium from Playwright. Set `KOKORO_PY` to a Python that has `kokoro-onnx` and `soundfile` if `python` on your PATH doesn't (PowerShell: `$env:KOKORO_PY = "C:/path/to/python.exe"`).
- macOS should work the same way (same Node, Chromium and ffmpeg), but this release was not tested there yet.

## Credits

MIT licensed. The look is a generic 2D cartoon style, drawn from scratch in code: no characters, logos, fonts or artwork from anyone else. See `NOTICE.md` for the open source tools it uses.
