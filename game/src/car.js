// Apex Tide GP — car.js
// One car on the road: its state and its arcade physics. The same step
// drives the player and the AI — the AI just feeds it different inputs.
// The model is deliberately forgiving: throttle pulls the car forward, the
// steering turns it, and the grip term pulls the velocity back toward the
// nose so the car feels planted until the handbrake breaks it loose.

import { PHYS } from './config.js';

export class Car {
  constructor(spec, track) {
    this.spec = spec;      // car definition from config.js (or a rival's)
    this.track = track;
    this.x = 0; this.y = 0;
    this.angle = 0;        // heading, radians
    this.vx = 0; this.vy = 0;
    this.steerVis = 0;     // smoothed steering for the drawn wheels
    this.nitro = 0.6;      // boost meter, 0..1
    this.boosting = false;
    this.drifting = false;
    this.offTrack = false;
    this.walled = false;
    this.lap = 1;
    this.s = 0;            // distance along the lap, unwrapped for progress
    this.progress = 0;     // total distance raced (laps included)
    this.finished = false;
    this.finishTime = 0;
    this.lastLapMs = 0;
    this.bestLapMs = 0;
    this.lapStart = 0;
    this.checkpoint = 0;   // furthest s reached this lap (anti-cutting)
  }

  // Park the car on the grid: slot 0 is the front row, on the start line.
  reset(slot, totalSlots) {
    const start = this.track.at(0);
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = 36 + row * 54;
    const across = side * 26;
    const nx = -Math.sin(start.angle);
    const ny = Math.cos(start.angle);
    this.x = start.x - Math.cos(start.angle) * back + nx * across;
    this.y = start.y - Math.sin(start.angle) * back + ny * across;
    this.angle = start.angle;
    this.vx = 0; this.vy = 0;
    this.nitro = 0.6;
    this.boosting = false;
    this.drifting = false;
    this.lap = 1;
    this.s = this.track.nearest(this.x, this.y).s;
    // Cars behind the line read a large s; unwrap so progress starts at 0.
    if (this.s > this.track.length / 2) this.s -= this.track.length;
    this.progress = this.s;
    this.finished = false;
    this.finishTime = 0;
    this.lastLapMs = 0;
    this.bestLapMs = 0;
    this.lapStart = 0;
    this.checkpoint = this.s;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  get kmh() {
    return Math.round(this.speed * 0.42);
  }

  // input: { throttle 0..1, brake 0..1, steer -1..1, handbrake bool,
  //          nitro bool }. dt in seconds. Returns nothing; reads
  // this.offTrack / this.drifting / this.boosting for effects.
  step(dt, input) {
    const car = this.spec;
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    const fwdSpeed = this.vx * fx + this.vy * fy;

    // Where the road is, and whether we are on it.
    const near = this.track.nearest(this.x, this.y);
    this.offTrack = Math.abs(near.lateral) > this.track.halfWidth + 6;
    this.walled = Math.abs(near.lateral) > this.track.halfWidth + 46;

    const boosting = input.nitro && this.nitro > 0.02 && fwdSpeed > 40;
    this.boosting = boosting;
    if (boosting) this.nitro = Math.max(0, this.nitro - PHYS.nitroDrain * dt);

    const top = car.top * (boosting ? PHYS.nitroTop : 1);
    const accel = car.accel * (boosting ? PHYS.nitroAccel : 1) *
      (this.offTrack ? PHYS.offTrackAccel : 1);

    // Throttle and brake.
    if (input.throttle > 0 && fwdSpeed < top) {
      const pull = accel * input.throttle * (1 - Math.max(0, fwdSpeed) / top);
      this.vx += fx * pull * dt;
      this.vy += fy * pull * dt;
    }
    if (input.brake > 0) {
      if (fwdSpeed > 12) {
        const dec = PHYS.brake * input.brake;
        this.vx -= fx * dec * dt;
        this.vy -= fy * dec * dt;
      } else {
        // Rolling back: reverse up to a crawl.
        const target = -PHYS.reverseTop * input.brake;
        const nv = fwdSpeed + (target - fwdSpeed) * Math.min(1, 3 * dt);
        this.vx += fx * (nv - fwdSpeed);
        this.vy += fy * (nv - fwdSpeed);
      }
    }

    // Steering: the faster the car, the less it yaws; the handbrake lets
    // the tail step out and the steering bite harder.
    this.drifting = input.handbrake && Math.abs(fwdSpeed) > 180 && Math.abs(input.steer) > 0.25;
    const speedFactor = Math.max(-1, Math.min(1, fwdSpeed / 200));
    const falloff = 1 - PHYS.steerFalloff * Math.min(1, Math.abs(fwdSpeed) / top);
    const steerMul = this.drifting ? PHYS.driftSteer : 1;
    const yaw = input.steer * PHYS.steerMax * car.steer * speedFactor * falloff * steerMul;
    this.angle += yaw * dt;
    this.steerVis += (input.steer - this.steerVis) * Math.min(1, 10 * dt);

    // Grip: bleed the sideways slide away. Loose while drifting, firm
    // otherwise, firmer still for grippy cars.
    const grip = (this.drifting ? PHYS.driftGrip : PHYS.gripBase * car.grip) * (this.offTrack ? 0.55 : 1);
    const nfx = Math.cos(this.angle);
    const nfy = Math.sin(this.angle);
    const nf = this.vx * nfx + this.vy * nfy;
    const nlx = -nfy;
    const nly = nfx;
    const lat = this.vx * nlx + this.vy * nly;
    const latAfter = lat * Math.exp(-grip * dt);
    this.vx = nfx * nf + nlx * latAfter;
    this.vy = nfy * nf + nly * latAfter;

    // Drag: rolling resistance plus aero drag, heavier off the road.
    const spd = Math.hypot(this.vx, this.vy);
    let drag = PHYS.rollDrag + PHYS.drag * spd;
    if (this.offTrack) drag += PHYS.offTrackDrag;
    if (this.walled) drag += 420;
    const keep = Math.max(0, 1 - (drag / Math.max(1, spd)) * dt * 0.28);
    this.vx *= keep;
    this.vy *= keep;

    // The wall: a soft shoulder, not a brick — it scrubs speed and pushes
    // the car back toward the asphalt instead of stopping it dead.
    if (this.walled) {
      const over = Math.abs(near.lateral) - (this.track.halfWidth + 46);
      const push = Math.min(over, 30) * 2.2 * dt;
      const sgn = near.lateral > 0 ? -1 : 1;
      this.x += -Math.sin(near.angle) * sgn * push * 8;
      this.y += Math.cos(near.angle) * sgn * push * 8;
      this.vx *= 1 - 0.5 * dt;
      this.vy *= 1 - 0.5 * dt;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Lap progress: unwrap the centreline distance so it grows smoothly
    // across the start line instead of jumping back to zero.
    const now = this.track.nearest(this.x, this.y);
    let ds = now.s - (this.s < 0 ? this.s + this.track.length : this.s);
    if (ds < -this.track.length / 2) ds += this.track.length;
    if (ds > this.track.length / 2) ds -= this.track.length;
    this.s = (this.s + ds + this.track.length) % this.track.length;
    this.progress += ds;
    this.checkpoint = Math.max(this.checkpoint, this.s);
  }

  // Called by the race when the car's progress crosses the start line
  // having covered the lap (checkpoint guards against cutting the course).
  crossLine(nowMs) {
    const lapMs = nowMs - this.lapStart;
    this.lastLapMs = lapMs;
    if (lapMs > 0 && (this.bestLapMs === 0 || lapMs < this.bestLapMs)) this.bestLapMs = lapMs;
    this.lapStart = nowMs;
    this.lap += 1;
    this.checkpoint = 0;
  }
}
