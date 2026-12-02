// Apex Tide GP — game.js
// The race itself: menu, countdown, racing, results. Owns the cars, the
// camera, the particles and skid marks, the lap and position bookkeeping,
// and the collisions. Rendering lives in render.js, physics in car.js.

import { CARS, RIVALS, TRACKS, RACE_LAPS, VIEW_W, VIEW_H, PHYS } from './config.js';
import { Track } from './track.js';
import { Car } from './car.js';
import { AiDriver } from './ai.js';
import { makeRng } from './random.js';

const STEP = 1 / 60;
const BEST_KEY = (trackId) => `apextide.best.${trackId}`;

export class Game {
  constructor(input, audio, renderer) {
    this.input = input;
    this.audio = audio;
    this.renderer = renderer;
    this.mode = 'menu';
    this.time = 0;
    this.menuTime = 0;
    this.trackDefs = TRACKS;
    this.carDefs = CARS;
    this.trackIndex = 0;
    this.carIndex = 0;
    this.track = new Track(TRACKS[0]);
    this.cars = [];
    this.player = null;
    this.drivers = [];
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.particles = [];
    this.skidMarks = [];
    this.groundBlobs = [];
    this.raceMs = 0;
    this.countdownT = 0;
    this.countdownStep = 3;
    this.banner = '';
    this.bannerUntil = 0;
    this.paused = false;
    this.standings = [];
    this.playerWon = false;
    this.trackBestMs = 0;
    this.finishDelay = 0;
    this.rng = makeRng(20261202);
    this.accum = 0;
  }

  loadTrackBest() {
    try {
      this.trackBestMs = Number(localStorage.getItem(BEST_KEY(this.track.def.id))) || 0;
    } catch {
      this.trackBestMs = 0;
    }
  }

  saveTrackBest() {
    if (this.player.bestLapMs > 0 && (this.trackBestMs === 0 || this.player.bestLapMs < this.trackBestMs)) {
      this.trackBestMs = this.player.bestLapMs;
      try {
        localStorage.setItem(BEST_KEY(this.track.def.id), String(this.trackBestMs));
      } catch { /* storage unavailable: bests just do not persist */ }
    }
  }

  // ---- setup ----

  setupRace(trackIndex, carIndex, seed = 20261202) {
    this.trackIndex = trackIndex;
    this.carIndex = carIndex;
    this.track = new Track(TRACKS[trackIndex]);
    this.rng = makeRng(seed);
    this.loadTrackBest();
    this.cars = [];
    this.drivers = [];
    this.particles = [];
    this.skidMarks = [];
    this.groundBlobs = this.makeGroundBlobs();
    this.raceMs = 0;
    this.banner = '';
    this.bannerUntil = 0;
    this.paused = false;
    this.standings = [];
    this.playerWon = false;
    this.finishDelay = 0;

    // The player first, then the four rivals, shuffled onto the grid.
    const order = [0, 1, 2, 3, 4].sort(() => this.rng() - 0.5);
    const playerSpec = { ...CARS[carIndex], name: 'You' };
    const gridSpecs = [];
    gridSpecs[order[0]] = playerSpec;
    let r = 0;
    for (let slot = 0; slot < 5; slot++) {
      if (slot === order[0]) continue;
      const rival = RIVALS[r++];
      gridSpecs[slot] = {
        top: 548, accel: 292, grip: 1.0, steer: 1.0,
        color: rival.color, dark: rival.dark, trim: '#22242e',
        name: rival.name, skill: rival.skill,
      };
    }
    for (let slot = 0; slot < 5; slot++) {
      const spec = gridSpecs[slot];
      const car = new Car(spec, this.track);
      car.reset(slot, 5);
      car.isPlayer = spec === playerSpec;
      if (car.isPlayer) this.player = car;
      else this.drivers.push(new AiDriver(car, spec));
      this.cars.push(car);
    }
    // Camera starts on the grid.
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
    this.camera.zoom = 0.95;
    this.mode = 'countdown';
    this.countdownT = 3.6;
    this.countdownStep = 3;
    this.lastBeepStep = 4;
  }

  makeGroundBlobs() {
    const blobs = [];
    const b = this.track.decor.bounds;
    for (let i = 0; i < 46; i++) {
      blobs.push({
        x: b.minX + this.rng() * (b.maxX - b.minX),
        y: b.minY + this.rng() * (b.maxY - b.minY),
        rx: 60 + this.rng() * 150,
        ry: 40 + this.rng() * 100,
        rot: this.rng() * Math.PI,
      });
    }
    return blobs;
  }

  // ---- per-frame update ----

  update(dt) {
    this.time += dt;
    if (this.mode === 'menu') {
      this.menuTime += dt;
      this.updateMenu();
      return;
    }
    if (this.mode === 'results') {
      this.updateResults();
      return;
    }
    if (this.mode !== 'countdown' && this.mode !== 'racing') return;

    // Pause toggles only while a race is live.
    if (this.input.wasPressed('p') || this.input.wasPressed('escape')) {
      this.paused = !this.paused;
      if (!this.paused) this.audio.unlock();
    }
    if (this.input.wasPressed('m')) {
      this.audio.unlock();
      this.audio.toggleMute();
    }
    if (this.paused) {
      this.input.consumePressed();
      this.audio.engineOff();
      return;
    }

    if (this.mode === 'countdown') {
      this.countdownT -= dt;
      const step = Math.max(0, Math.ceil(this.countdownT - 0.6));
      if (step !== this.countdownStep) {
        this.countdownStep = step;
        if (step !== this.lastBeepStep) {
          this.audio.unlock();
          this.audio.countdown(step === 0);
          this.lastBeepStep = step;
        }
      }
      if (this.countdownT <= 0) {
        this.mode = 'racing';
        for (const car of this.cars) car.lapStart = 0;
      }
      this.updateCamera(dt);
      this.input.consumePressed();
      return;
    }

    // Racing: fixed-step physics, then the bookkeeping.
    this.accum = Math.min(this.accum + dt, 0.12);
    while (this.accum >= STEP) {
      this.accum -= STEP;
      this.stepRace(STEP);
    }
    this.input.consumePressed();
  }

  stepRace(dt) {
    this.raceMs += dt * 1000;
    const drive = this.input.drive();
    const playerInput = {
      throttle: drive.up ? 1 : 0,
      brake: drive.down ? 1 : 0,
      steer: (drive.left ? -1 : 0) + (drive.right ? 1 : 0),
      handbrake: drive.handbrake,
      nitro: drive.nitro,
    };
    this.player.step(dt, playerInput);
    for (const ai of this.drivers) {
      ai.car.step(dt, ai.drive(dt, this.player.progress));
    }
    this.collideCars();
    this.checkPads();
    this.checkLaps();
    this.updateEffects(dt);
    this.updateCamera(dt);

    // Engine and skid sounds follow the player.
    this.audio.unlock();
    this.audio.engine(this.player.speed, playerInput.throttle, this.player.drifting);

    if (this.banner && this.time > this.bannerUntil) this.banner = '';

    // The player finishing ends the race shortly after, so the result
    // screen lands while the moment is still fresh.
    if (this.player.finished) {
      this.finishDelay += dt;
      if (this.finishDelay > 1.6) this.finishRace();
    }
  }

  collideCars() {
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PHYS.carRadius * 2;
        if (d > 0.01 && d < min) {
          const nx = dx / d;
          const ny = dy / d;
          const push = (min - d) / 2;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          // Exchange a little of the closing speed along the normal.
          const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) {
            const imp = -rel * 0.4;
            a.vx -= nx * imp; a.vy -= ny * imp;
            b.vx += nx * imp; b.vy += ny * imp;
            if ((a.isPlayer || b.isPlayer) && rel < -60) this.audio.bump();
          }
        }
      }
    }
  }

  checkPads() {
    for (const pad of this.track.nitro) {
      if (pad.taken) continue;
      for (const car of this.cars) {
        const d = Math.hypot(car.x - pad.x, car.y - pad.y);
        if (d < 42) {
          car.nitro = Math.min(1, car.nitro + PHYS.nitroGain);
          pad.taken = true;
          this.burst(pad.x, pad.y, '#37e0ff', 10);
          break;
        }
      }
    }
  }

  checkLaps() {
    for (const car of this.cars) {
      if (car.finished) continue;
      if (car.progress >= car.lap * this.track.length && car.checkpoint > this.track.length * 0.6) {
        car.crossLine(this.raceMs);
        if (car.isPlayer) {
          if (car.lap <= RACE_LAPS) {
            this.audio.lapChime();
            this.showBanner(car.lap === RACE_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`, 2.2);
          }
          // Fresh nitro pads every lap.
          for (const pad of this.track.nitro) pad.taken = false;
        } else {
          const driver = this.drivers.find((d) => d.car === car);
          if (driver) driver.newLap(this.rng);
        }
        if (car.lap > RACE_LAPS) {
          car.finished = true;
          car.finishTime = this.raceMs;
        }
      }
    }
  }

  updateEffects(dt) {
    // Skid marks and smoke from a drifting car, dust off the road.
    for (const car of this.cars) {
      if (car.drifting && car.speed > 120) {
        const bx = car.x - Math.cos(car.angle) * 14;
        const by = car.y - Math.sin(car.angle) * 14;
        const px = -Math.sin(car.angle);
        const py = Math.cos(car.angle);
        for (const side of [-1, 1]) {
          const wx = bx + px * side * 12;
          const wy = by + py * side * 12;
          this.skidMarks.push({
            x1: wx - car.vx * dt, y1: wy - car.vy * dt,
            x2: wx, y2: wy, life: 1,
          });
        }
        if (Math.random() < 0.6) {
          this.particles.push({
            x: bx + (Math.random() - 0.5) * 16, y: by + (Math.random() - 0.5) * 16,
            vx: -car.vx * 0.12, vy: -car.vy * 0.12,
            life: 0.7, maxLife: 0.7, size: 9 + Math.random() * 7, color: '#e8e8e8',
          });
        }
      }
      if (car.offTrack && car.speed > 140 && Math.random() < 0.35) {
        this.particles.push({
          x: car.x + (Math.random() - 0.5) * 20, y: car.y + (Math.random() - 0.5) * 20,
          vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: 8 + Math.random() * 6, color: '#c9b183',
        });
      }
      if (car.boosting && Math.random() < 0.5) {
        this.particles.push({
          x: car.x - Math.cos(car.angle) * 26, y: car.y - Math.sin(car.angle) * 26,
          vx: -Math.cos(car.angle) * 60, vy: -Math.sin(car.angle) * 60,
          life: 0.3, maxLife: 0.3, size: 6 + Math.random() * 5, color: '#37e0ff',
        });
      }
    }
    for (const mark of this.skidMarks) mark.life -= dt / 4;
    this.skidMarks = this.skidMarks.filter((m) => m.life > 0);
    if (this.skidMarks.length > 900) this.skidMarks.splice(0, this.skidMarks.length - 900);
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += 14 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * 90, vy: Math.sin(a) * 90,
        life: 0.5, maxLife: 0.5, size: 6, color,
      });
    }
  }

  updateCamera(dt) {
    const p = this.player;
    const lookX = p.x + p.vx * 0.22;
    const lookY = p.y + p.vy * 0.22;
    const k = Math.min(1, 4.5 * dt);
    this.camera.x += (lookX - this.camera.x) * k;
    this.camera.y += (lookY - this.camera.y) * k;
    const targetZoom = Math.max(0.74, Math.min(1.02, 1.04 - p.speed / 2600));
    this.camera.zoom += (targetZoom - this.camera.zoom) * Math.min(1, 2.5 * dt);
  }

  showBanner(text, seconds) {
    this.banner = text;
    this.bannerUntil = this.time + seconds;
  }

  positionOf(car) {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    return sorted.indexOf(car) + 1;
  }

  finishRace() {
    this.audio.engineOff();
    this.audio.finishJingle();
    this.saveTrackBest();
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    const fmt = (ms) => {
      if (!ms || ms <= 0) return '--:--.---';
      const m = Math.floor(ms / 60000);
      const s = Math.floor((ms % 60000) / 1000);
      const t = Math.floor(ms % 1000);
      return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
    };
    this.standings = sorted.map((car) => ({
      name: car.isPlayer ? 'You' : car.spec.name,
      isPlayer: car.isPlayer,
      timeText: car.finished ? fmt(car.finishTime) : `Lap ${Math.min(car.lap, RACE_LAPS)}/${RACE_LAPS}`,
    }));
    this.playerWon = sorted[0] === this.player;
    this.mode = 'results';
  }

  // ---- menu ----

  updateMenu() {
    const input = this.input;
    if (input.wasPressed('arrowleft') || input.wasPressed('a')) {
      this.carIndex = (this.carIndex + CARS.length - 1) % CARS.length;
    }
    if (input.wasPressed('arrowright') || input.wasPressed('d')) {
      this.carIndex = (this.carIndex + 1) % CARS.length;
    }
    if (input.wasPressed('arrowup') || input.wasPressed('w')) {
      this.trackIndex = (this.trackIndex + TRACKS.length - 1) % TRACKS.length;
      this.track = new Track(TRACKS[this.trackIndex]);
      this.loadTrackBest();
    }
    if (input.wasPressed('arrowdown') || input.wasPressed('s')) {
      this.trackIndex = (this.trackIndex + 1) % TRACKS.length;
      this.track = new Track(TRACKS[this.trackIndex]);
      this.loadTrackBest();
    }
    if (input.consumeClick()) {
      const { x, y } = input.mouse;
      for (const card of this.trackCards || []) {
        if (x >= card.x && x <= card.x + card.w && y >= card.y && y <= card.y + card.h) {
          this.trackIndex = card.index;
          this.track = new Track(TRACKS[this.trackIndex]);
          this.loadTrackBest();
        }
      }
      for (const card of this.carCards || []) {
        if (x >= card.x && x <= card.x + card.w && y >= card.y && y <= card.y + card.h) {
          this.carIndex = card.index;
        }
      }
      const b = this.startButton;
      if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        this.audio.unlock();
        this.setupRace(this.trackIndex, this.carIndex);
        this.input.consumePressed();
        return;
      }
    }
    if (input.wasPressed('enter') || input.wasPressed(' ')) {
      this.audio.unlock();
      this.setupRace(this.trackIndex, this.carIndex);
    }
    this.input.consumePressed();
  }

  updateResults() {
    if (this.input.wasPressed('r')) {
      this.setupRace(this.trackIndex, this.carIndex);
    } else if (this.input.wasPressed('m') || this.input.wasPressed('escape')) {
      this.mode = 'menu';
      this.track = new Track(TRACKS[this.trackIndex]);
      this.loadTrackBest();
    }
    this.input.consumePressed();
  }

  // ---- frame ----

  render() {
    this.renderer.draw(this);
  }
}
