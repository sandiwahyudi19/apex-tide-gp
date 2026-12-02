// Apex Tide GP — track.js
// Turns a track's control points into a smooth closed centreline and
// answers the questions the race needs: where am I on the track, how far
// from the centreline, which way does the road bend ahead.

import { TRACK_HALF_WIDTH } from './config.js';

const SAMPLES_PER_SEGMENT = 24;

// Catmull-Rom interpolation of four points at t in [0, 1].
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor(def) {
    this.def = def;
    this.halfWidth = TRACK_HALF_WIDTH;
    this.points = this.buildCentreline(def.points);
    this.length = this.points[this.points.length - 1].s;
    this.nitro = this.nitroPads();
    this.decor = this.scatterDecor();
  }

  buildCentreline(control) {
    const n = control.length;
    const pts = [];
    let s = 0;
    let prev = null;
    for (let i = 0; i < n; i++) {
      const p0 = control[(i - 1 + n) % n];
      const p1 = control[i];
      const p2 = control[(i + 1) % n];
      const p3 = control[(i + 2) % n];
      for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
        const [x, y] = catmull(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT);
        if (prev) s += Math.hypot(x - prev[0], y - prev[1]);
        pts.push({ x, y, s, angle: 0 });
        prev = [x, y];
      }
    }
    // Heading at each sample, from its neighbours.
    const m = pts.length;
    for (let i = 0; i < m; i++) {
      const a = pts[(i - 1 + m) % m];
      const b = pts[(i + 1) % m];
      pts[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
    }
    return pts;
  }

  // Distance along the centreline of the sample nearest (x, y), plus how
  // far off the centreline the point sits (signed: positive = left of the
  // direction of travel) and the sample index itself.
  nearest(x, y) {
    const pts = this.points;
    let best = -1;
    let bestD = Infinity;
    // Coarse pass first: every 8th sample, then refine around the winner.
    for (let i = 0; i < pts.length; i += 8) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    const m = pts.length;
    for (let k = -8; k <= 8; k++) {
      const i = (best + k + m) % m;
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    const p = pts[best];
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const lateral = (x - p.x) * nx + (y - p.y) * ny;
    return { s: p.s, index: best, lateral, dist: Math.sqrt(bestD), angle: p.angle };
  }

  // Centreline point at distance s along the lap (wraps around).
  at(s) {
    const pts = this.points;
    const total = this.length;
    let t = ((s % total) + total) % total;
    // Binary search on the cumulative distances.
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].s < t) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(1, lo);
    const a = pts[i - 1];
    const b = pts[i];
    const f = b.s > a.s ? (t - a.s) / (b.s - a.s) : 0;
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      angle: a.angle + (b.angle - a.angle) * f,
    };
  }

  // How sharply the road bends sAhead units ahead of distance s:
  // returns the heading change per unit length (signed).
  curvatureAt(s, sAhead = 90) {
    const a = this.at(s);
    const b = this.at(s + sAhead);
    let d = b.angle - a.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d / sAhead;
  }

  // Nitro pad positions: world coordinates plus their lap distance.
  nitroPads() {
    const spots = [0.22, 0.55, 0.84];
    return spots.map((f) => {
      const p = this.at(f * this.length);
      return { x: p.x, y: p.y, angle: p.angle, s: f * this.length, taken: false };
    });
  }

  // Scenery placed once per track: trees, stands and rocks kept clear of
  // the asphalt (at least 130 units from the centreline).
  scatterDecor() {
    const trees = [];
    const stands = [];
    const rocks = [];
    let seed = 1234567 + this.def.points.length * 7919;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
    for (const [x, y] of this.def.points) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    for (let i = 0; i < 260; i++) {
      const x = minX - 120 + rnd() * (maxX - minX + 240);
      const y = minY - 120 + rnd() * (maxY - minY + 240);
      const near = this.nearest(x, y);
      if (near.dist < 150) continue;
      const r = rnd();
      if (r < 0.62) trees.push({ x, y, size: 14 + rnd() * 16 });
      else if (r < 0.72) rocks.push({ x, y, size: 8 + rnd() * 10 });
      else if (r < 0.8 && stands.length < 6) stands.push({ x, y, angle: rnd() * Math.PI * 2 });
    }
    return { trees, stands, rocks, bounds: { minX: minX - 160, maxX: maxX + 160, minY: minY - 160, maxY: maxY + 160 } };
  }
}
