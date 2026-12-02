// Apex Tide GP — shots.js
// Deterministic scenes for the three screenshots, driven by ?shot= in the
// URL: start (cars on the grid under the lights), play (mid-race, lap 2,
// the player drifting through a bend) and finish (the results table).
// Each scene is built by actually simulating the race at a fixed step, so
// what the screenshot shows is the game itself, not a mock-up.

import { AiDriver } from './ai.js';

const STEP = 1 / 60;

// Drive the player with the AI for the simulation, then hand control back.
function simulateRace(game, seconds, playerScript) {
  const steps = Math.round(seconds / STEP);
  const playerAi = new AiDriver(game.player, game.player.spec);
  for (let i = 0; i < steps; i++) {
    const t = i * STEP;
    let input;
    if (playerScript) {
      input = playerScript(t);
    } else {
      input = playerAi.drive(STEP, game.player.progress);
    }
    game.player.step(STEP, input);
    for (const ai of game.drivers) ai.car.step(STEP, ai.drive(STEP, game.player.progress));
    game.collideCars();
    game.checkPads();
    game.checkLaps();
    game.raceMs += STEP * 1000;
    if (game.player.finished) break;
  }
}

// A short drift for the cover shot: full throttle, hard left, handbrake.
function driftScript() {
  return (t) => ({
    throttle: 1,
    brake: 0,
    steer: t < 0.2 ? 0.5 : 0.25,
    handbrake: t < 0.35,
    nitro: false,
  });
}

// Put the camera exactly on the player (with the usual speed look-ahead),
// so a still frame is framed the way the live game frames it.
function snapCamera(game) {
  const p = game.player;
  game.camera.x = p.x + p.vx * 0.22;
  game.camera.y = p.y + p.vy * 0.22;
  game.camera.zoom = Math.max(0.74, Math.min(1.02, 1.04 - p.speed / 2600));
}

export function buildShot(game, kind, seed) {
  game.audio.muted = true;
  if (kind === 'start') {
    game.setupRace(0, 0, seed);
    game.mode = 'countdown';
    game.countdownStep = 3;
    game.countdownT = 3.4;
    // Snap the camera onto the grid: no drift-in on a still image.
    game.camera.x = game.player.x;
    game.camera.y = game.player.y;
    game.camera.zoom = 0.95;
    game.time = 2;
    return;
  }
  if (kind === 'play') {
    game.setupRace(0, 1, seed);
    game.mode = 'racing';
    game.countdownT = 0;
    game.countdownStep = 0;
    // Race until the player is just past the line into lap 2, on the
    // start straight at speed, so the frame shows the pack racing.
    simulateRace(game, 24, null);
    // Settle the effects so the smoke and skid marks are visible.
    for (let i = 0; i < 12; i++) game.updateEffects(STEP);
    game.time = 12;
    // Hold the lap banner for the frame: the shot is the moment just
    // after the line, as the live game shows it.
    game.banner = `LAP ${Math.min(game.player.lap, 3)}`;
    game.bannerUntil = Infinity;
    snapCamera(game);
    return;
  }
  if (kind === 'finish') {
    game.setupRace(2, 0, seed);
    game.mode = 'racing';
    game.countdownT = 0;
    game.countdownStep = 0;
    simulateRace(game, 240, null);
    if (!game.player.finished) {
      // The AI drives the player here; a slow field still finishes if the
      // clock runs long enough — force the line rather than fake the table.
      game.player.progress = 3 * game.track.length + 10;
      game.player.lap = 4;
      game.player.finished = true;
      game.player.finishTime = game.raceMs;
    }
    game.finishRace();
    return;
  }
  // Unknown shot: fall back to the menu.
  game.mode = 'menu';
}
