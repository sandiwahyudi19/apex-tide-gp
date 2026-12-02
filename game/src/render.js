// Apex Tide GP — render.js
// Everything the eye sees, drawn on one canvas: the world (ground, sea,
// track, scenery), the cars with their smoke and skid marks, the HUD
// (lap, position, speed, nitro, minimap), and the menu, countdown and
// results screens. All coordinates are world units until the HUD, which
// draws in screen space.

import { VIEW_W, VIEW_H, RACE_LAPS } from './config.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
    this.trackPath = null;   // Path2D of the asphalt, rebuilt per track
    this.trackKey = '';
    this.edgePath = null;
  }

  buildTrackPaths(track) {
    const key = track.def.id;
    if (key === this.trackKey) return;
    this.trackKey = key;
    const pts = track.points;
    const path = new Path2D();
    path.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) path.lineTo(pts[i].x, pts[i].y);
    path.closePath();
    this.trackPath = path;
  }

  draw(game) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (game.mode === 'menu') {
      this.drawMenuBackdrop(game);
      this.drawMenu(game);
      return;
    }
    this.drawWorld(game);
    this.drawHud(game);
    if (game.paused) {
      const ctx = this.ctx;
      ctx.fillStyle = 'rgba(8,10,16,0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.font = '800 64px sans-serif';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 20);
      ctx.fillStyle = '#c8d2e0';
      ctx.font = '600 18px sans-serif';
      ctx.fillText('Press P to keep racing', VIEW_W / 2, VIEW_H / 2 + 40);
      return;
    }
    if (game.mode === 'results') this.drawResults(game);
    if (game.mode === 'countdown' || game.mode === 'racing') this.drawCentreMessage(game);
    if (game.input.isTouch && game.mode === 'racing') this.drawTouchButtons(game);
  }

  // ---- world ----

  drawWorld(game) {
    const ctx = this.ctx;
    const track = game.track;
    const pal = track.def.palette;
    const cam = game.camera;
    this.buildTrackPaths(track);

    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // Ground and sea: fill a wide area with grass first so no black shows
    // at the world's edges, then the sea hugs the left edge of the world.
    const b = track.decor.bounds;
    ctx.fillStyle = pal.ground;
    ctx.fillRect(cam.x - 2400, cam.y - 1800, 4800, 3600);
    ctx.fillStyle = pal.seaDeep;
    ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    ctx.fillStyle = pal.sea;
    ctx.fillRect(b.minX, b.minY, 210, b.maxY - b.minY);
    ctx.fillStyle = pal.ground;
    ctx.fillRect(b.minX + 210, b.minY, b.maxX - b.minX - 210, b.maxY - b.minY);
    // Sandy beach where the sea meets the land.
    ctx.fillStyle = pal.sand;
    ctx.fillRect(b.minX + 196, b.minY, 26, b.maxY - b.minY);

    // Patchy grass: soft darker blobs for texture.
    ctx.fillStyle = pal.groundAlt;
    for (const blob of game.groundBlobs) {
      ctx.beginPath();
      ctx.ellipse(blob.x, blob.y, blob.rx, blob.ry, blob.rot, 0, Math.PI * 2);
      ctx.fill();
    }

    // Grandstands near the start line.
    for (const stand of track.decor.stands) {
      ctx.save();
      ctx.translate(stand.x, stand.y);
      ctx.rotate(stand.angle);
      ctx.fillStyle = pal.stand;
      ctx.fillRect(-70, -26, 140, 52);
      ctx.fillStyle = pal.roof;
      ctx.fillRect(-70, -26, 140, 12);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 0; i < 5; i++) ctx.fillRect(-62 + i * 26, -8, 18, 22);
      ctx.restore();
    }

    // Rocks and trees.
    for (const rock of track.decor.rocks) {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.arc(rock.x, rock.y, rock.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a9a9b0';
      ctx.beginPath();
      ctx.arc(rock.x - rock.size * 0.25, rock.y - rock.size * 0.25, rock.size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const tree of track.decor.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.arc(tree.x + 4, tree.y + 5, tree.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tree.dark ? pal.treeDark : pal.tree;
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(tree.x - tree.size * 0.3, tree.y - tree.size * 0.3, tree.size * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // Asphalt: one thick round-joined stroke of the centreline.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.asphalt;
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke(this.trackPath);
    // Edge lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.stroke(this.trackPath);
    // Centre dashes.
    ctx.save();
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    ctx.stroke(this.trackPath);
    ctx.restore();

    // Kerbs: red/white ticks on the outside of sharp bends.
    const pts = track.points;
    for (let i = 0; i < pts.length; i += 6) {
      const bend = Math.abs(track.curvatureAt(pts[i].s, 60));
      if (bend < 0.0022) continue;
      const p = pts[i];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const side = track.curvatureAt(pts[i].s, 60) > 0 ? 1 : -1;
      const cx = p.x + nx * side * (track.halfWidth - 2);
      const cy = p.y + ny * side * (track.halfWidth - 2);
      ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? pal.kerbA : pal.kerbB;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p.angle);
      ctx.fillRect(-9, -7, 18, 14);
      ctx.restore();
    }

    // Start / finish line: a checkered band across the asphalt.
    const start = track.at(0);
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(start.angle);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        ctx.fillRect(-8 + r * 8, -track.halfWidth + c * (track.halfWidth * 2 / 8), 8, track.halfWidth * 2 / 8);
      }
    }
    ctx.restore();

    // Nitro pads: glowing chevrons on the road.
    for (const pad of track.nitro) {
      const pulse = 0.55 + 0.35 * Math.sin(game.time * 5 + pad.s);
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.globalAlpha = pad.taken ? 0.15 : pulse;
      ctx.fillStyle = '#37e0ff';
      ctx.beginPath();
      ctx.moveTo(-14, -26); ctx.lineTo(10, 0); ctx.lineTo(-14, 26);
      ctx.lineTo(-4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Skid marks, oldest first so fresh ones draw on top.
    for (const mark of game.skidMarks) {
      ctx.strokeStyle = `rgba(20,20,24,${(mark.life * 0.5).toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
      ctx.stroke();
    }

    // Particles: smoke and dust.
    for (const p of game.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.55;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - p.life / p.maxLife * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Cars, worst-placed first so the leaders draw on top. Only the two
    // rivals next to the player in the standings get a name tag, so a
    // bunched pack does not pile its labels on top of each other.
    const playerRank = game.positionOf(game.player);
    game.tagRanks = new Set([playerRank - 1, playerRank + 1]);
    const order = [...game.cars].sort((a, b) => b.progress - a.progress);
    for (const car of order) this.drawCar(game, car);

    ctx.restore();
  }

  drawCar(game, car) {
    const ctx = this.ctx;
    const spec = car.spec;
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(car.x + 3, car.y + 4, 24, 13, car.angle, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);

    // Wheels: the front pair turns with the steering.
    ctx.fillStyle = '#14151a';
    const fw = car.steerVis * 0.38;
    for (const [wx, wy, steer] of [[13, -13, fw], [13, 13, fw], [-13, -13, 0], [-13, 13, 0]]) {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(steer);
      ctx.fillRect(-6, -3.5, 12, 7);
      ctx.restore();
    }

    // Body: a rounded wedge with a painted top and darker skirt.
    const grad = ctx.createLinearGradient(0, -12, 0, 12);
    grad.addColorStop(0, spec.color);
    grad.addColorStop(1, spec.dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(15, -11);
    ctx.lineTo(-16, -12);
    ctx.lineTo(-21, -7);
    ctx.lineTo(-21, 7);
    ctx.lineTo(-16, 12);
    ctx.lineTo(15, 11);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Cabin glass and roof.
    ctx.fillStyle = 'rgba(190,225,245,0.9)';
    ctx.beginPath();
    ctx.moveTo(8, -8); ctx.lineTo(-2, -8); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6); ctx.lineTo(-2, 8); ctx.lineTo(8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = spec.trim;
    ctx.fillRect(-8, -9, 4, 18);

    // Spoiler.
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-23, -13, 4, 26);
    // Headlights.
    ctx.fillStyle = '#fff6c8';
    ctx.fillRect(20, -8, 2.5, 4);
    ctx.fillRect(20, 4, 2.5, 4);
    // Number on the roof for the player's car.
    if (car.isPlayer) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1', 2, 0);
    }
    ctx.restore();

    // Boost flame.
    if (car.boosting) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);
      ctx.fillStyle = 'rgba(80,200,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(-23, -6);
      ctx.lineTo(-34 - Math.random() * 10, 0);
      ctx.lineTo(-23, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Name tag above rivals, on a dark pill so bunched cars stay readable.
    // Only the rivals just ahead and just behind the player wear one.
    if (!car.isPlayer && game.camera.zoom > 0.62 && game.tagRanks && game.tagRanks.has(game.positionOf(car))) {
      const label = car.spec.name;
      ctx.font = 'bold 11px sans-serif';
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(10,12,18,0.65)';
      rr(ctx, car.x - w / 2, car.y - 40, w, 16, 8);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(label, car.x, car.y - 31);
    }
  }

  // ---- HUD (screen space) ----

  drawHud(game) {
    const ctx = this.ctx;
    const player = game.player;
    const pos = game.positionOf(player);
    const total = game.cars.length;

    // Top-left: position and lap.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(10,12,18,0.55)';
    rr(ctx, 18, 16, 196, 92, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 44px sans-serif';
    ctx.fillText(ordinal(pos), 34, 22);
    ctx.font = '600 15px sans-serif';
    ctx.fillStyle = '#c8d2e0';
    ctx.fillText(`of ${total}`, 118, 40);
    ctx.font = '800 22px sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(`LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`, 34, 72);
    ctx.font = '600 14px sans-serif';
    ctx.fillStyle = '#c8d2e0';
    ctx.fillText(fmtTime(game.raceMs), 128, 76);

    // Top-right: minimap.
    this.drawMinimap(game);

    // Bottom-right: speed and nitro.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(10,12,18,0.55)';
    rr(ctx, VIEW_W - 218, VIEW_H - 108, 200, 92, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 52px sans-serif';
    ctx.fillText(String(player.kmh), VIEW_W - 66, VIEW_H - 100);
    ctx.font = '600 14px sans-serif';
    ctx.fillStyle = '#c8d2e0';
    ctx.fillText('km/h', VIEW_W - 30, VIEW_H - 66);
    // Nitro bar.
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rr(ctx, VIEW_W - 198, VIEW_H - 40, 160, 12, 6);
    ctx.fill();
    ctx.fillStyle = player.nitro > 0.02 ? '#37e0ff' : '#5a6a7a';
    if (player.nitro > 0.02) {
      rr(ctx, VIEW_W - 198, VIEW_H - 40, 160 * player.nitro, 12, 6);
      ctx.fill();
    }
    ctx.fillStyle = '#c8d2e0';
    ctx.font = '700 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('NITRO [N]', VIEW_W - 198, VIEW_H - 58);

    // Bottom-left: lap times.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(10,12,18,0.55)';
    rr(ctx, 18, VIEW_H - 84, 250, 68, 12);
    ctx.fill();
    ctx.font = '600 14px sans-serif';
    ctx.fillStyle = '#c8d2e0';
    ctx.fillText(`LAST  ${fmtTime(player.lastLapMs)}`, 32, VIEW_H - 72);
    ctx.fillText(`BEST  ${fmtTime(player.bestLapMs)}`, 32, VIEW_H - 48);
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(`TRACK BEST  ${fmtTime(game.trackBestMs)}`, 32, VIEW_H - 24);

    // Controls hint, fading after the first seconds of the race.
    if (game.mode === 'racing' && game.raceMs < 9000) {
      ctx.globalAlpha = Math.max(0, 1 - game.raceMs / 9000);
      ctx.fillStyle = '#fff';
      ctx.font = '600 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Arrows / WASD drive · SPACE drift · N nitro · P pause · M mute', VIEW_W / 2, VIEW_H - 18);
      ctx.globalAlpha = 1;
    }
  }

  drawMinimap(game) {
    const ctx = this.ctx;
    const track = game.track;
    const b = track.decor.bounds;
    const mw = 208;
    const mh = 132;
    const mx = VIEW_W - mw - 18;
    const my = 16;
    const scale = Math.min(mw / (b.maxX - b.minX), mh / (b.maxY - b.minY));
    const ox = mx + (mw - (b.maxX - b.minX) * scale) / 2;
    const oy = my + (mh - (b.maxY - b.minY) * scale) / 2;
    const px = (x) => ox + (x - b.minX) * scale;
    const py = (y) => oy + (y - b.minY) * scale;

    ctx.fillStyle = 'rgba(10,12,18,0.55)';
    rr(ctx, mx, my, mw, mh, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const pts = track.points;
    ctx.moveTo(px(pts[0].x), py(pts[0].y));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(px(pts[i].x), py(pts[i].y));
    ctx.closePath();
    ctx.stroke();
    // Start line tick.
    const s0 = track.at(0);
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px(s0.x) - 5, py(s0.y));
    ctx.lineTo(px(s0.x) + 5, py(s0.y));
    ctx.stroke();
    // Car dots, player on top.
    const order = [...game.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of order) {
      ctx.fillStyle = car.isPlayer ? '#fff' : car.spec.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  drawCentreMessage(game) {
    const ctx = this.ctx;
    if (game.mode === 'countdown') {
      const step = game.countdownStep;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Start lights.
      const cy = 150;
      for (let i = 0; i < 3; i++) {
        const lit = step >= 3 - i;
        ctx.fillStyle = 'rgba(10,12,18,0.6)';
        ctx.beginPath();
        ctx.arc(VIEW_W / 2 - 60 + i * 60, cy, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = lit ? '#ff3b30' : '#3a3f4a';
        ctx.beginPath();
        ctx.arc(VIEW_W / 2 - 60 + i * 60, cy, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff';
      ctx.font = '800 84px sans-serif';
      ctx.fillText(step > 0 ? String(step) : 'GO!', VIEW_W / 2, 235);
      return;
    }
    if (game.banner) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 54px sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText(game.banner, VIEW_W / 2 + 3, 133);
      ctx.fillStyle = '#ffd94d';
      ctx.fillText(game.banner, VIEW_W / 2, 130);
    }
  }

  drawTouchButtons(game) {
    const ctx = this.ctx;
    const t = game.input.touch;
    const btn = (x, y, w, h, label, active) => {
      ctx.fillStyle = active ? 'rgba(255,217,77,0.5)' : 'rgba(10,12,18,0.45)';
      rr(ctx, x, y, w, h, 12);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '800 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    };
    btn(20, 580, 100, 100, '◀', t.left);
    btn(130, 580, 100, 100, '▶', t.right);
    btn(660, 580, 100, 100, '▼', t.down);
    btn(770, 580, 100, 100, '▲', t.up);
    btn(880, 580, 100, 100, 'N₂O', t.nitro);
    ctx.textBaseline = 'alphabetic';
  }

  // ---- menu ----

  drawMenuBackdrop(game) {
    const ctx = this.ctx;
    const track = game.track;
    const pal = track.def.palette;
    const b = track.decor.bounds;
    // A slow pan over the track as the backdrop.
    const t = game.menuTime * 0.02;
    const cx = (b.minX + b.maxX) / 2 + Math.sin(t) * 260;
    const cy = (b.minY + b.maxY) / 2 + Math.cos(t * 0.7) * 180;
    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(0.55, 0.55);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = pal.ground;
    ctx.fillRect(b.minX - 200, b.minY - 200, b.maxX - b.minX + 400, b.maxY - b.minY + 400);
    ctx.strokeStyle = pal.asphalt;
    ctx.lineWidth = track.halfWidth * 2;
    ctx.lineJoin = 'round';
    const path = new Path2D();
    const pts = track.points;
    path.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) path.lineTo(pts[i].x, pts[i].y);
    path.closePath();
    ctx.stroke(path);
    ctx.restore();
    ctx.fillStyle = 'rgba(8,10,16,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  drawMenu(game) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 64px sans-serif';
    ctx.fillText('APEX TIDE GP', VIEW_W / 2, 36);
    ctx.fillStyle = '#fff';
    ctx.font = '600 19px sans-serif';
    ctx.fillText('Three laps. Five cars. One tide to beat.', VIEW_W / 2, 112);

    // Track cards.
    ctx.font = '700 13px sans-serif';
    ctx.fillStyle = '#c8d2e0';
    ctx.textAlign = 'left';
    ctx.fillText('TRACK', 90, 168);
    ctx.fillText('CAR', 90, 356);
    game.trackCards = [];
    game.carCards = [];
    const tracks = game.trackDefs;
    for (let i = 0; i < tracks.length; i++) {
      const x = 90 + i * 380;
      const y = 190;
      const sel = game.trackIndex === i;
      ctx.fillStyle = sel ? 'rgba(255,217,77,0.22)' : 'rgba(10,12,18,0.6)';
      rr(ctx, x, y, 360, 140, 14);
      ctx.fill();
      ctx.strokeStyle = sel ? '#ffd94d' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = sel ? 3 : 1.5;
      rr(ctx, x, y, 360, 140, 14);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '800 26px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(tracks[i].name, x + 20, y + 16);
      ctx.fillStyle = '#c8d2e0';
      ctx.font = '600 15px sans-serif';
      ctx.fillText(`${tracks[i].place} · ${tracks[i].length}`, x + 20, y + 52);
      ctx.fillText(tracks[i].difficulty, x + 20, y + 78);
      ctx.fillStyle = sel ? '#ffd94d' : '#8a94a6';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(sel ? '● SELECTED' : '○ click to pick', x + 20, y + 108);
      game.trackCards.push({ x, y, w: 360, h: 140, index: i });
    }

    // Car cards.
    const cars = game.carDefs;
    for (let i = 0; i < cars.length; i++) {
      const x = 90 + i * 380;
      const y = 378;
      const sel = game.carIndex === i;
      ctx.fillStyle = sel ? 'rgba(255,217,77,0.22)' : 'rgba(10,12,18,0.6)';
      rr(ctx, x, y, 360, 140, 14);
      ctx.fill();
      ctx.strokeStyle = sel ? '#ffd94d' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = sel ? 3 : 1.5;
      rr(ctx, x, y, 360, 140, 14);
      ctx.stroke();
      // Car swatch.
      ctx.fillStyle = cars[i].color;
      rr(ctx, x + 20, y + 22, 74, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '800 24px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(cars[i].name, x + 108, y + 20);
      ctx.fillStyle = '#c8d2e0';
      ctx.font = '600 14px sans-serif';
      ctx.fillText(cars[i].blurb, x + 20, y + 66);
      ctx.fillStyle = sel ? '#ffd94d' : '#8a94a6';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(sel ? '● SELECTED' : '○ click to pick', x + 20, y + 108);
      // Stat bars: top speed / accel / grip.
      const stats = [
        ['TOP', cars[i].top / 620],
        ['ACC', cars[i].accel / 350],
        ['GRIP', cars[i].grip / 1.14],
      ];
      stats.forEach(([label, v], k) => {
        const bx = x + 210 + k * 48;
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(bx, y + 96, 40, 6);
        ctx.fillStyle = cars[i].color;
        ctx.fillRect(bx, y + 96, 40 * Math.min(1, v), 6);
        ctx.fillStyle = '#c8d2e0';
        ctx.font = '700 9px sans-serif';
        ctx.fillText(label, bx, y + 112);
      });
      game.carCards.push({ x, y, w: 360, h: 140, index: i });
    }

    // Start button and hints.
    const bx = VIEW_W / 2 - 150;
    const by = 548;
    ctx.fillStyle = '#ffd94d';
    rr(ctx, bx, by, 300, 56, 14);
    ctx.fill();
    ctx.fillStyle = '#1a1c22';
    ctx.font = '800 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('START RACE', VIEW_W / 2, by + 15);
    game.startButton = { x: bx, y: by, w: 300, h: 56 };
    ctx.fillStyle = '#c8d2e0';
    ctx.font = '600 14px sans-serif';
    ctx.fillText('Enter to start · ← → pick car · ↑ ↓ pick track · best times are saved on this machine', VIEW_W / 2, 626);
    ctx.fillText('Arrows / WASD drive · SPACE drift · N nitro · P pause · M mute', VIEW_W / 2, 650);
  }

  // ---- results ----

  drawResults(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,10,16,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const x = VIEW_W / 2 - 330;
    const y = 92;
    ctx.fillStyle = 'rgba(16,19,26,0.95)';
    rr(ctx, x, y, 660, 480, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2;
    rr(ctx, x, y, 660, 480, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 40px sans-serif';
    ctx.fillText(game.playerWon ? 'YOU WIN!' : 'RACE OVER', VIEW_W / 2, y + 26);
    ctx.fillStyle = '#c8d2e0';
    ctx.font = '600 16px sans-serif';
    ctx.fillText(`${game.track.def.name} · ${game.track.def.place}`, VIEW_W / 2, y + 76);

    // Standings table.
    const rows = game.standings;
    ctx.textAlign = 'left';
    ctx.font = '600 18px sans-serif';
    rows.forEach((row, i) => {
      const ry = y + 116 + i * 46;
      if (row.isPlayer) {
        ctx.fillStyle = 'rgba(255,217,77,0.16)';
        rr(ctx, x + 18, ry - 8, 624, 40, 8);
        ctx.fill();
      }
      ctx.fillStyle = i === 0 ? '#ffd94d' : '#fff';
      ctx.font = '800 20px sans-serif';
      ctx.fillText(ordinal(i + 1), x + 36, ry + 12);
      ctx.fillStyle = row.isPlayer ? '#ffd94d' : '#fff';
      ctx.font = '600 19px sans-serif';
      ctx.fillText(row.name, x + 110, ry + 12);
      ctx.fillStyle = '#c8d2e0';
      ctx.font = '600 17px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(row.timeText, x + 624, ry + 12);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '600 16px sans-serif';
    ctx.fillText(`Your best lap ${fmtTime(game.player.bestLapMs)} · Track best ${fmtTime(game.trackBestMs)}`, VIEW_W / 2, y + 116 + rows.length * 46 + 12);
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 20px sans-serif';
    ctx.fillText('R — race again      M — back to menu', VIEW_W / 2, y + 116 + rows.length * 46 + 48);
  }
}
