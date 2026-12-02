# apex-tide-gp

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/sandiwahyudi19/apex-tide-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/sandiwahyudi19/apex-tide-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

APEX TIDE GP is a top-down arcade racing game: pick one of three cars, pick
one of three coastal circuits, and race three laps against four rivals who
rubber-band to keep the field close. Brake early for the hairpins, drift
the sweepers, hit the glowing nitro pads, and mind the grass — it eats your
speed. Best lap per track is saved on your machine.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. Arrows / WASD drive,
SPACE drifts, N fires the nitro, P pauses, M mutes. Touch controls appear
on touch screens.

## What is in here

- `game/index.html` + `game/src/*.js` — the whole game, plain static files,
  no library and no network request. `config.js` holds the cars, tracks and
  tuning; `track.js` builds each circuit's centreline; `car.js` is the
  arcade physics; `ai.js` drives the rivals; `render.js` draws the world,
  cars and HUD; `game.js` runs the race; `audio.js` synthesises every sound;
  `shots.js` builds the deterministic screenshot scenes.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`.
- `screenshots/` — three captures of the game itself: mid-race, the start
  lights, and the results table.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
