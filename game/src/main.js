// Apex Tide GP — main.js
// Bootstrap: canvas setup, the game loop, and the ?shot= screenshot mode.
// The canvas runs at a fixed 1280x720 and is letterboxed to the window, so
// a screenshot is exactly the game at its native size.

import { VIEW_W, VIEW_H } from './config.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Renderer } from './render.js';
import { buildShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const input = new Input(canvas);
const audio = new AudioEngine();
const renderer = new Renderer(ctx);
const game = new Game(input, audio, renderer);
game.loadTrackBest();

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);

if (shot) {
  // Screenshot mode: build the scene synchronously, draw it once, and say
  // so for the screenshot tool. No loop, no audio, no randomness beyond
  // the seed.
  buildShot(game, shot, seed);
  game.render();
  window.__shotReady = true;
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    game.update(dt);
    game.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
