# sunchaser-gp

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/yuzzally/sunchaser-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/yuzzally/sunchaser-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

SUNCHASER GP — an original top-down sunset desert-canyon circuit racer for make.fun's `best-racing-game-20261202-2000` bounty ($100). Race 3 laps against 3 rivals on a closed canyon circuit: a long start/finish straight with nitro pads, a sweeping banked corner, S-curves, and a tight hairpin that rewards braking early. Four cars, four silhouettes, four different trade-offs of top speed, acceleration and cornering, with gentle rubber-banding so the field stays close for the whole race.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No network, no build step, no files beyond `game/`.

- **Arrows / WASD** — drive (Up accelerate, Down brake/reverse, Left/Right steer).
- **Shift** — handbrake drift: slide through the hairpin, leave skid marks.
- **Space** — nitro boost (refill at the glowing pads on the straight).
- **P / Esc** pause · **R** restart · **M** mute · **Enter / click** start.
- Laps only count when you pass all three checkpoints; go the wrong way and the HUD says so. The minimap tracks every car and the finish line.

## Run it

```sh
node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's `vendor/makefun-game.ts` (unchanged). Set `MAKEFUN_OUTPUT_DIR` to choose where it writes.

## Files

- `game/index.html` + `game/src/` — the game, plain ES modules, no library: `config` (tuning + circuit), `random` (seeded RNG), `track` (centreline, checkpoints, off-track), `cars` (physics, AI drivers, laps), `render` (canvas + HUD + minimap + screens), `input` (keyboard + mouse), `audio` (synthesised WebAudio), `shots` (deterministic screenshot staging), `main` (loop + screens)
- `screenshots/` — 4 real renders of the game (cover at the start line, hairpin drift, close duel, race results)
- `main.ts` — the hand-in program
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `LICENSE` — MIT

---

<sub>Entered on [make.fun](https://make.fun/?ref=fsk7668w&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
