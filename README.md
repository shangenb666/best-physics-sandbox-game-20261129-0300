# Tumbleworks — a physics sandbox game

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/shangenb666/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/shangenb666/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

An entry for [make.fun's best physics sandbox game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300): build contraptions out of blocks, planks, balls and motorised wheels, bridge the ditch, and drive a cart up the ramp to the flag.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open http://localhost:8080). No network is needed; every file the game loads sits under `game/`.

- **Pick a part** on the toolbar (or press 1–7): wood block, steel block, plank, ball, motor wheel, rope, eraser.
- **Click** to place the part where the ghost preview shows it. **R** rotates the ghost.
- **Drag** a placed part to move it.
- **Rope**: click one part, then another, to tie them together. A rope snaps when it is stretched too far.
- **Hold SPACE** to drive every motor wheel. Build a cart (two wheels, a plank, something on top) and drive it up the ramp.
- **G** switches gravity between Earth and Moon. **P** pauses. **C** clears the yard.
- **Reach the flag** on the raised platform: the result panel shows your time, parts used, tallest tower and score. A fast run with few parts and a tall tower scores best.
- **Tower came down?** Build tall and a collapse is part of the fun — the game tells you when a tower you raised comes crashing down.

## How it is built

- `game/src/physics.js` — a small 2D rigid-body engine written for this game: circle and box bodies, SAT box-box collision, circle-box collision, impulse plus Coulomb friction at contact points, rope springs that snap when overstretched, and a 4-iteration relaxation loop so tall stacks settle instead of sagging.
- `game/src/world.js` — the yard (floor, ditch, ramp, flag platform), spawning, scoring, flag detection and collapse detection.
- `game/src/render.js` — all the drawing: sunny yard, wood grain, steel rivets, spinning wheel spokes, waving flag, toolbar, HUD, title and result panels.
- `game/src/input.js` — mouse and keyboard: toolbar picks, ghost placement, dragging, rope tying, erasing.
- `game/src/audio.js` — every sound synthesised with WebAudio; no audio files.
- `game/src/shots.js` — the four deterministic screenshot scenes behind `?shot=start|build|collapse|result`.
- `game/src/config.js` — every tuning number, colour and tool definition in one place.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `/output/dossier.json` with the vendored make.fun library.

## Screenshots

The four screenshots in `screenshots/` are real renders of the game's own code:

1. `1-start.jpg` — the title over a settled yard.
2. `2-build.jpg` — a tower standing, a cart driving up the ramp, a ball mid-air.
3. `3-collapse.jpg` — a tower mid-topple with its wrecking ball.
4. `4-result.jpg` — the flag taken, with the score.

## License

MIT — see [LICENSE](LICENSE).
