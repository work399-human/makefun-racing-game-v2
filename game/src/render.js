// Ember Ridge Rush — render.js
// Everything the player sees. World drawing (ground, track, scenery,
// cars, dust) happens in world space under the camera transform; the HUD
// (top bar, speed, minimap, banners, title and results screens) is drawn
// in screen space on top. All art is canvas shapes — no images, no fonts
// beyond the system sans-serif stack.

import { COLORS, RACE, TRACK, WORLD } from './config.js';
import { formatTime, playerPosition } from './race.js';
import { speedKmh } from './car.js';

const ZOOM = 0.92;

// Camera: follow the player, clamped so the view never leaves the world.
export function cameraFor(player) {
  const vw = WORLD.viewWidth / ZOOM;
  const vh = WORLD.viewHeight / ZOOM;
  const x = Math.max(vw / 2, Math.min(WORLD.width - vw / 2, player.x));
  const y = Math.max(vh / 2, Math.min(WORLD.height - vh / 2, player.y));
  return { x, y, zoom: ZOOM, vw, vh };
}

function strokePath(ctx, samples, close = true) {
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  if (close) ctx.closePath();
  ctx.stroke();
}

function drawGround(ctx, cam) {
  // Sunset canyon floor: warm dirt with a darker vignette band, plus a
  // few baked-in dirt patches so the infield is not flat colour.
  const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  g.addColorStop(0, COLORS.ground);
  g.addColorStop(1, COLORS.groundDark);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i < 26; i++) {
    const x = (i * 397) % WORLD.width;
    const y = (i * 251) % WORLD.height;
    ctx.beginPath();
    ctx.ellipse(x, y, 180 + (i % 5) * 40, 90 + (i % 3) * 30, i, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrack(ctx, track) {
  const s = track.samples;
  // Dirt runoff: the band the cars may slide onto outside the asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.dirt;
  ctx.lineWidth = (TRACK.wallOffset + 14) * 2;
  strokePath(ctx, s);
  // Asphalt.
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = TRACK.halfWidth * 2;
  strokePath(ctx, s);
  // Kerbs: red/white dashes hugging both asphalt edges.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = side > 0 ? 0 : 26;
    ctx.strokeStyle = side > 0 ? COLORS.kerbRed : COLORS.kerbWhite;
    ctx.lineWidth = TRACK.kerbWidth;
    ctx.beginPath();
    for (let i = 0; i <= s.length; i++) {
      const p = s[i % s.length];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const x = p.x + nx * (TRACK.halfWidth + TRACK.kerbWidth / 2) * side;
      const y = p.y + ny * (TRACK.halfWidth + TRACK.kerbWidth / 2) * side;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  // Edge lines.
  ctx.strokeStyle = COLORS.asphaltEdge;
  ctx.lineWidth = 2;
  ctx.setLineDash([]);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= s.length; i++) {
      const p = s[i % s.length];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const x = p.x + nx * (TRACK.halfWidth - 4) * side;
      const y = p.y + ny * (TRACK.halfWidth - 4) * side;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Centre dashes.
  ctx.save();
  ctx.setLineDash([30, 34]);
  ctx.strokeStyle = 'rgba(232,232,232,0.85)';
  ctx.lineWidth = 4;
  strokePath(ctx, s);
  ctx.restore();
  drawStartLine(ctx, track);
}

function drawStartLine(ctx, track) {
  const s0 = track.samples[0];
  const nx = -Math.sin(s0.angle);
  const ny = Math.cos(s0.angle);
  const fx = Math.cos(s0.angle);
  const fy = Math.sin(s0.angle);
  // Checkered band across the asphalt.
  const cols = 8;
  const rows = 2;
  const w = (TRACK.halfWidth * 2) / cols;
  const h = 14;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? COLORS.startWhite : COLORS.startBlack;
      const cx = s0.x + nx * (-TRACK.halfWidth + c * w) + fx * (r * h - h);
      const cy = s0.y + ny * (-TRACK.halfWidth + c * w) + fy * (r * h - h);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s0.angle);
      ctx.fillRect(0, 0, h + 1, w + 1);
      ctx.restore();
    }
  }
  // Gantry: two posts and a beam over the line, with the race name.
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  ctx.fillStyle = '#22222a';
  ctx.fillRect(-8, -TRACK.halfWidth - 26, 16, 22);
  ctx.fillRect(-8, TRACK.halfWidth + 4, 16, 22);
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(-10, -TRACK.halfWidth - 28, 20, 14);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER RIDGE', 0, -TRACK.halfWidth - 16);
  ctx.restore();
}

function drawScenery(ctx, scenery) {
  // Grandstand: stepped rows beside the start straight, south side.
  ctx.save();
  ctx.fillStyle = '#3a2a4d';
  ctx.fillRect(1250, 1500, 500, 130);
  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = r % 2 === 0 ? COLORS.grandstand : '#8f5aa8';
    ctx.fillRect(1260 + r * 4, 1508 + r * 28, 480 - r * 8, 24);
    // Crowd dots.
    ctx.fillStyle = ['#ffd23f', '#4ecdc4', '#ff6b6b', '#f7fff7'][r % 4];
    for (let i = 0; i < 26; i++) {
      ctx.fillRect(1270 + i * 18 + (r % 2) * 6, 1514 + r * 28, 5, 5);
    }
  }
  ctx.restore();
  for (const rock of scenery.rocks) {
    ctx.fillStyle = rock.shade > 0.5 ? COLORS.rock : '#7a7266';
    ctx.beginPath();
    ctx.ellipse(rock.x, rock.y, rock.r, rock.r * 0.7, rock.shade * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const tree of scenery.trees) {
    ctx.fillStyle = tree.shade > 0.5 ? COLORS.tree : COLORS.treeDark;
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a3d22';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const tyre of scenery.tyres) {
    ctx.fillStyle = COLORS.tyre;
    ctx.beginPath();
    ctx.arc(tyre.x, tyre.y, tyre.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.tyreRing;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tyre.x, tyre.y, tyre.r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const L = 36;
  const W = 20;
  // Wheels.
  ctx.fillStyle = '#101014';
  for (const [wx, wy] of [[-11, -W / 2 - 2], [11, -W / 2 - 2], [-11, W / 2 - 4], [11, W / 2 - 4]]) {
    ctx.fillRect(wx - 5, wy, 10, 6);
  }
  // Body: rounded nose, main colour, darker rear.
  ctx.fillStyle = car.dark;
  ctx.beginPath();
  ctx.roundRect(-L / 2, -W / 2, L, W, 6);
  ctx.fill();
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.roundRect(-L / 2 + 3, -W / 2 + 2, L - 6, W - 4, 5);
  ctx.fill();
  // Cockpit + windshield.
  ctx.fillStyle = '#101826';
  ctx.beginPath();
  ctx.roundRect(-4, -7, 12, 14, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,220,255,0.85)';
  ctx.fillRect(6, -6, 3, 12);
  // Rear wing.
  ctx.fillStyle = car.dark;
  ctx.fillRect(-L / 2 - 2, -W / 2 - 2, 4, W + 4);
  // Nose stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(L / 2 - 8, -2, 6, 4);
  ctx.restore();
  // Name tag above AI cars; the player gets a white arrow marker.
  ctx.save();
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  if (car.isPlayer) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 30);
    ctx.lineTo(car.x - 7, car.y - 42);
    ctx.lineTo(car.x + 7, car.y - 42);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(car.name).width + 10;
    ctx.fillRect(car.x - w / 2, car.y - 40, w, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(car.name, car.x, car.y - 28);
  }
  ctx.restore();
}

function drawDust(ctx, particles) {
  for (const p of particles) {
    ctx.fillStyle = `rgba(214, 178, 132, ${Math.max(0, p.life / p.max)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (1 + (1 - p.life / p.max) * 1.6), 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- HUD (screen space) ----

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.hudBg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function drawHud(ctx, game) {
  const { race } = game;
  const p = race.player;
  const W = WORLD.viewWidth;
  // Top bar: LAP / POS / TIME / BEST / LAST.
  panel(ctx, 16, 12, 560, 52);
  ctx.fillStyle = COLORS.hudText;
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText('LAP', 30, 30);
  ctx.fillText('POS', 130, 30);
  ctx.fillText('TIME', 230, 30);
  ctx.fillText('BEST', 360, 30);
  ctx.fillText('LAST', 470, 30);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`${Math.min(p.lap, RACE.laps)}/${RACE.laps}`, 30, 56);
  ctx.fillText(`${ordinal(playerPosition(race))}/4`, 130, 56);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(formatTime(race.time), 230, 55);
  ctx.fillText(formatTime(p.bestLap), 360, 55);
  ctx.fillText(formatTime(p.lastLap), 470, 55);
  // Speed, bottom-right: big number + bar.
  const kmh = speedKmh(p);
  panel(ctx, W - 216, WORLD.viewHeight - 96, 200, 80);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(String(kmh), W - 76, WORLD.viewHeight - 40);
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText('km/h', W - 30, WORLD.viewHeight - 40);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(W - 200, WORLD.viewHeight - 28, 168, 8);
  ctx.fillStyle = kmh > 160 ? '#ff5a3c' : '#ffb347';
  ctx.fillRect(W - 200, WORLD.viewHeight - 28, 168 * Math.min(1, kmh / 210), 8);
  drawMinimap(ctx, game);
  // Centre banner.
  if (game.bannerText) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(game.bannerText, W / 2 + 3, 203);
    ctx.fillStyle = game.bannerColor || '#ffffff';
    ctx.fillText(game.bannerText, W / 2, 200);
    if (game.bannerSub) {
      ctx.font = 'bold 22px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(game.bannerSub, W / 2, 236);
    }
  }
  // Mute + pause hints, bottom-left.
  ctx.textAlign = 'left';
  ctx.font = '13px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('SPACE handbrake · R reset · P pause · M mute', 16, WORLD.viewHeight - 16);
}

function drawMinimap(ctx, game) {
  const { track, race } = game;
  const mw = 210;
  const mh = 138;
  const x0 = WORLD.viewWidth - mw - 16;
  const y0 = 76;
  panel(ctx, x0, y0, mw, mh);
  const sx = (mw - 24) / WORLD.width;
  const sy = (mh - 24) / WORLD.height;
  const k = Math.min(sx, sy);
  const ox = x0 + 12 + (mw - 24 - WORLD.width * k) / 2;
  const oy = y0 + 12 + (mh - 24 - WORLD.height * k) / 2;
  ctx.strokeStyle = '#9a9aa8';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const x = ox + s.x * k;
    const y = oy + s.y * k;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const s0 = track.samples[0];
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox + s0.x * k - 5, oy + s0.y * k);
  ctx.lineTo(ox + s0.x * k + 5, oy + s0.y * k);
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * k, oy + car.y * k, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

// ---- Screens ----

export function drawTitle(ctx, game) {
  const W = WORLD.viewWidth;
  const H = WORLD.viewHeight;
  ctx.fillStyle = 'rgba(20, 8, 32, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('EMBER RIDGE', W / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('RUSH', W / 2, 280);
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('A top-down circuit racer · 3 laps · 3 rivals · sunset canyon', W / 2, 330);
  // START RACE button (also clickable; Enter works too).
  const bw = 300;
  const bh = 64;
  const bx = W / 2 - bw / 2;
  const by = 400;
  game.startButton = { x: bx, y: by, w: bw, h: bh };
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('START RACE', W / 2, by + 42);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '18px sans-serif';
  ctx.fillText('Arrows / WASD to drive · SPACE handbrake · R reset · P pause', W / 2, 510);
  ctx.fillText('Press ENTER or click START RACE', W / 2, 540);
}

export function drawResults(ctx, game) {
  const W = WORLD.viewWidth;
  const H = WORLD.viewHeight;
  ctx.fillStyle = 'rgba(12, 8, 24, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  const rows = game.race.results || [];
  const you = rows.findIndex((r) => r.isPlayer);
  ctx.fillStyle = you === 0 ? '#ffd23f' : '#ffffff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText(you === 0 ? 'YOU WIN!' : 'RACE COMPLETE', W / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  const p = game.race.player;
  ctx.fillText(`Your time ${formatTime(p.finishTime ?? game.race.time)}   ·   Best lap ${formatTime(p.bestLap)}`, W / 2, 172);
  // Standings table.
  const tw = 520;
  const tx = W / 2 - tw / 2;
  let ty = 210;
  panel(ctx, tx, ty, tw, 46 + rows.length * 44);
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  rows.forEach((r, i) => {
    const y = ty + 34 + i * 44;
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(tx + 28, y - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = r.isPlayer ? '#ffb347' : '#ffffff';
    const label = r.isPlayer && r.name !== 'YOU' ? `${r.name} (YOU)` : r.name;
    ctx.fillText(`${i + 1}.  ${label}`, tx + 48, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(r.finished ? formatTime(r.total) : 'DNF', tx + tw - 24, y);
    ctx.textAlign = 'left';
  });
  const bw = 300;
  const bh = 56;
  const bx = W / 2 - bw / 2;
  const by = ty + 46 + rows.length * 44 + 28;
  game.restartButton = { x: bx, y: by, w: bw, h: bh };
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE AGAIN', W / 2, by + 37);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Press ENTER to race again', W / 2, by + 82);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10, 10, 18, 0.6)';
  ctx.fillRect(0, 0, WORLD.viewWidth, WORLD.viewHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('PAUSED', WORLD.viewWidth / 2, 330);
  ctx.font = '22px sans-serif';
  ctx.fillText('Press P to resume', WORLD.viewWidth / 2, 380);
}

// Full frame: world under the camera, then the HUD and screen overlays.
export function renderFrame(ctx, game) {
  const { track, scenery, race, particles } = game;
  const cam = cameraFor(race.player);
  ctx.clearRect(0, 0, WORLD.viewWidth, WORLD.viewHeight);
  ctx.save();
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x + cam.vw / 2, -cam.y + cam.vh / 2);
  drawGround(ctx, cam);
  drawTrack(ctx, track);
  drawScenery(ctx, scenery);
  drawDust(ctx, particles);
  // Draw the back markers first so the leaders sit on top.
  const order = [...race.positions].reverse();
  for (const i of order) drawCar(ctx, race.cars[i]);
  ctx.restore();
  if (race.screen === 'title') drawTitle(ctx, game);
  else if (race.screen === 'results') drawResults(ctx, game);
  else drawHud(ctx, game);
  if (game.paused) drawPaused(ctx);
}
