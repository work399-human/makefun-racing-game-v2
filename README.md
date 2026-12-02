# Ember Ridge Rush

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/work399-human/makefun-racing-game-v2/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/work399-human/makefun-racing-game-v2/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D circuit racer set in a sunset canyon. Three laps against
three rivals on a closed loop with a long straight, a fast kink, a
hairpin and S-curves — checkpoint-gated laps, live positions, rubber-band
AI, handbrake drifting, dust, and a results screen with full standings.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

- **Arrows / WASD** — drive · **SPACE** — handbrake drift · **R** — reset
  to track · **P** — pause · **M** — mute · **ENTER** — start / restart
- Click **START RACE** on the title screen, or press ENTER.
- 3 laps, 4 cars (you start last on the grid). First across the line
  after lap 3 wins; the results screen shows total times and best laps.

## How it works

Vanilla canvas 2D, no libraries, no network, no build step — every file
the game loads lives under `game/`. All art is drawn from canvas
shapes; all sound is synthesised WebAudio (engine hum that follows
speed, skid noise, checkpoint beeps, finish fanfare).

| File | Job |
| --- | --- |
| `game/src/config.js` | every tunable number: track, physics, race, colours |
| `game/src/track.js` | Catmull-Rom loop (~624 samples), nearest-sample lookup, scenery |
| `game/src/car.js` | velocity-vector physics: accel/brake/reverse, speed-scaled steering, drift, off-track drag, soft walls |
| `game/src/ai.js` | rivals chase a look-ahead point, brake for corners, rubber-band to you |
| `game/src/race.js` | grid, countdown, checkpoint-gated laps, positions, timing, results |
| `game/src/render.js` | track, cars, dust, HUD, minimap, title/results screens |
| `game/src/audio.js` | WebAudio synth: engine, skid, beeps, fanfare |
| `game/src/input.js` | keyboard + mouse state |
| `game/src/shots.js` | deterministic `?shot=` staging for the screenshots |
| `game/src/main.js` | frame loop and screen flow |

Screenshots are real renders of the game's own code, staged by
`?shot=start|play|end&seed=20261202` (see `shots.json`).

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` via the
vendored `vendor/makefun-game.ts`. Run it with
`MAKEFUN_OUTPUT_DIR=out node main.ts`.

<sub>Entered on [make.fun](https://make.fun/?ref=hkg9x24b&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
