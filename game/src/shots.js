// Ember Ridge Rush — shots.js
// Deterministic `?shot=` staging for the screenshots. Each scene sets the
// race into a fixed state for the given seed, then the normal render loop
// draws it — the screenshots are real renders of the game's own code, not
// mock-ups. `window.__shotReady` flips true once the scene is staged and
// one frame has been drawn, so the screenshot script knows when to fire.

import { RACE } from './config.js';
import { startCountdown, buildResults, updatePositions } from './race.js';
import { speedKmh } from './car.js';

// Place a car at a fraction of the loop, at a lateral offset, moving at a
// given speed along the road direction.
function placeAt(game, car, frac, lateral, speed) {
  const n = game.track.count;
  const idx = Math.floor(frac * n) % n;
  const s = game.track.samples[idx];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  car.x = s.x + nx * lateral;
  car.y = s.y + ny * lateral;
  car.angle = s.angle;
  car.vx = Math.cos(s.angle) * speed;
  car.vy = Math.sin(s.angle) * speed;
  car.sample = idx;
  car.progress = frac * game.track.length;
  car.lap = 1;
  car.lapsCompleted = 0;
  car.lapIndex = Math.floor(frac);
  car.checkpoints = frac > 0.75 ? 3 : frac > 0.5 ? 2 : frac > 0.25 ? 1 : 0;
}

export function applyShot(game, shot, seed) {
  const { race } = game;
  if (shot === 'start') {
    // Title screen over the grid: all four cars lined up behind the line.
    race.screen = 'title';
    game.bannerText = '';
    return;
  }
  if (shot === 'play') {
    // Lap 2, mid-pack fight: the player 3rd, a rival alongside on the
    // outside of the S-curves, dust in the air, speed on the clock.
    startCountdown(race);
    race.screen = 'racing';
    race.time = 74.532;
    // race.cars is [rival, rival, rival, player]; the player is cars[3].
    const p = race.player;
    const [a, b, c] = race.cars.filter((car) => !car.isPlayer);
    placeAt(game, p, 0.62, -18, 210);
    p.lap = 2; p.lapsCompleted = 1; p.lapIndex = 1; p.checkpoints = 2;
    p.lapStart = 41.2; p.bestLap = 38.412; p.lastLap = 39.105;
    placeAt(game, a, 0.625, 22, 216);
    a.lap = 2; a.lapsCompleted = 1; a.lapIndex = 1; a.checkpoints = 2;
    placeAt(game, b, 0.645, -8, 220);
    b.lap = 2; b.lapsCompleted = 1; b.lapIndex = 1; b.checkpoints = 2;
    placeAt(game, c, 0.585, 14, 204);
    c.lap = 2; c.lapsCompleted = 1; c.lapIndex = 1; c.checkpoints = 2;
    // Dust puffs behind the two lead cars, as if they just drifted.
    for (let i = 0; i < 14; i++) {
      game.particles.push({
        x: a.x - Math.cos(a.angle) * (10 + i * 9) + (i % 3 - 1) * 8,
        y: a.y - Math.sin(a.angle) * (10 + i * 9) + (i % 2) * 10,
        r: 5 + (i % 4) * 2,
        life: 0.5 + (i % 5) * 0.1,
        max: 1,
        vx: 0, vy: 0,
      });
    }
    game.bannerText = '';
    updatePositions(race);
    return;
  }
  if (shot === 'end') {
    // Results screen: the player won by a nose, best lap on the board.
    startCountdown(race);
    race.screen = 'racing';
    race.time = 118.204;
    const p = race.player;
    const [a, b, c] = race.cars.filter((car) => !car.isPlayer);
    placeAt(game, p, 0.02, -10, 232);
    p.lap = 3; p.lapsCompleted = 3; p.lapIndex = 3;
    p.finished = true; p.finishTime = 118.204;
    p.bestLap = 37.891; p.lastLap = 38.020; p.lapStart = 80.184;
    placeAt(game, a, 0.995, 18, 226);
    a.lap = 3; a.lapsCompleted = 2; a.lapIndex = 2;
    a.finished = true; a.finishTime = 119.631;
    a.bestLap = 38.455; a.lastLap = 38.9;
    placeAt(game, b, 0.97, -20, 222);
    b.lap = 3; b.lapsCompleted = 2; b.lapIndex = 2;
    b.finished = true; b.finishTime = 121.044;
    b.bestLap = 38.902; b.lastLap = 39.4;
    placeAt(game, c, 0.93, 8, 214);
    c.lap = 3; c.lapsCompleted = 2; c.lapIndex = 2;
    c.finished = true; c.finishTime = 124.870;
    c.bestLap = 39.512; c.lastLap = 40.1;
    buildResults(race);
    updatePositions(race);
    game.bannerText = '';
    return;
  }
  // Unknown ?shot=: leave the game on its title screen.
  race.screen = 'title';
}

// Exposed for the playtest scripts: a compact snapshot of race state.
export function gameState(game) {
  const { race } = game;
  return {
    screen: race.screen,
    time: Math.round(race.time * 1000) / 1000,
    lap: race.player.lap,
    pos: race.positions.indexOf(race.cars.indexOf(race.player)) + 1,
    speedKmh: speedKmh(race.player),
    bestLap: race.player.bestLap,
    lastLap: race.player.lastLap,
    finished: race.player.finished,
    countdown: race.countdownShown,
  };
}
