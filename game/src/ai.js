// Apex Tide GP — ai.js
// The rivals' driver: steer toward a point ahead on the centreline, brake
// for the bend coming up, and keep the field close with a rubber band —
// a rival far behind the player gets a little extra pace, one far ahead
// eases off, so the race stays a race to the line.

import { PHYS } from './config.js';

export class AiDriver {
  constructor(car, rival) {
    this.car = car;
    this.rival = rival;
    this.racingLine = 0; // lateral offset the driver prefers on this lap
    this.wobble = 0;
    this.nitroTimer = 0;
  }

  // playerProgress: the player's total race progress, for the rubber band.
  drive(dt, playerProgress) {
    const car = this.car;
    const track = car.track;
    const speed = car.speed;

    // Look ahead further the faster we go, and aim a touch off the centre
    // so the rivals do not all drive in a single file.
    const lookAhead = 90 + speed * 0.5;
    const target = track.at(car.s + lookAhead);
    const nx = -Math.sin(target.angle);
    const ny = Math.cos(target.angle);
    const aimX = target.x + nx * this.racingLine;
    const aimY = target.y + ny * this.racingLine;

    let want = Math.atan2(aimY - car.y, aimX - car.x) - car.angle;
    while (want > Math.PI) want -= Math.PI * 2;
    while (want < -Math.PI) want += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, want * 2.2));

    // How fast the next bend allows: tighter bend, slower entry — but
    // keep the pace high so the field races rather than parades.
    const bend = Math.abs(track.curvatureAt(car.s + 40, 110));
    const cornerSpeed = 760 / (1 + bend * 380);
    let targetSpeed = Math.min(car.spec.top * this.rival.skill, cornerSpeed);

    // Rubber band: within a window either side of the player, pace shifts
    // up to 9% so the field never strings out into a procession.
    const gap = playerProgress - car.progress;
    const band = Math.max(-0.07, Math.min(0.09, gap / 2400));
    targetSpeed *= 1 + band;

    const input = { throttle: 0, brake: 0, steer, handbrake: false, nitro: false };
    if (speed < targetSpeed) input.throttle = 1;
    else if (speed > targetSpeed + 26) input.brake = 0.85;
    else input.throttle = 0.35;

    // Nitro on a straight when the meter is full and the road ahead is clear.
    this.nitroTimer -= dt;
    const aheadBend = Math.abs(track.curvatureAt(car.s + 120, 160));
    if (car.nitro > 0.9 && aheadBend < 0.0006 && speed > 200 && this.nitroTimer <= 0) {
      input.nitro = true;
      this.nitroTimer = 3.5;
    }
    return input;
  }

  // A new preferred line each lap, so rivals take different arcs.
  newLap(rng) {
    this.racingLine = (rng() - 0.5) * 44;
  }
}
