// Ember Ridge Rush — race.js
// Race state machine: grid, countdown, racing, finished, results. It owns
// lap counting (checkpoint-gated, so cutting the loop cannot count),
// positions (by total progress), and all the timers. It does not draw
// anything and does not know about keys — main.js feeds it input events
// and render.js reads its fields.

import { RACE, TRACK } from './config.js';
import { createCar, resetCarToTrack } from './car.js';

// Grid slots: two rows of two, just behind the start line (sample 0).
// Slots are placed behind the line so every car crosses it after GO.
function gridSlot(track, slot) {
  const back = 26 + Math.floor(slot / 2) * 46;
  const idx = (track.count - back) % track.count;
  const s = track.samples[idx];
  const side = slot % 2 === 0 ? -26 : 26;
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return {
    x: s.x + nx * side,
    y: s.y + ny * side,
    angle: s.angle,
    sample: idx,
  };
}

export function createRace(track, seed) {
  const race = {
    screen: 'title',      // title | countdown | racing | results
    countdown: 0,         // ms left in the countdown sequence
    countdownShown: '',
    time: 0,              // race clock, seconds (runs only while racing)
    cars: [],
    positions: [],        // car indices sorted best -> worst
    player: null,
    banner: '',           // centre banner text (FINAL LAP / FINISH! / ...)
    bannerUntil: 0,
    results: null,        // standings rows once finished
    track,
  };
  const specs = [
    { ...RACE.player, isPlayer: true },
    ...RACE.rivals.map((r) => ({ ...r, isPlayer: false })),
  ];
  // Grid order: player 4th (last) so the opening is a fight forward.
  // Shuffle the rivals with the seed so the grid varies per seed.
  const rivals = specs.slice(1);
  let s = seed;
  const rand = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = rivals.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
  }
  const order = [rivals[0], rivals[1], rivals[2], specs[0]];
  race.cars = order.map((spec, slot) => {
    const g = gridSlot(track, slot);
    const car = createCar({ ...spec, x: g.x, y: g.y, angle: g.angle });
    car.sample = g.sample;
    car.progress = -((track.count - g.sample) % track.count)
      * (track.length / track.count);
    return car;
  });
  race.player = race.cars[3];
  race.positions = [0, 1, 2, 3];
  return race;
}

export function startCountdown(race) {
  race.screen = 'countdown';
  race.countdown = RACE.countdownStepMs * 3; // 3, 2, 1, then GO
  race.countdownShown = '3';
  race.time = 0;
  race.banner = '';
  race.results = null;
  for (const car of race.cars) {
    car.lap = 1;
    car.lapsCompleted = 0;
    car.lapIndex = -1;
    car.checkpoints = 0;
    car.finished = false;
    car.finishTime = null;
    car.bestLap = null;
    car.lastLap = null;
    car.lapStart = 0;
    car.vx = 0;
    car.vy = 0;
  }
}

// Advance the countdown; returns true on the frame GO fires.
export function stepCountdown(race, dtMs) {
  race.countdown -= dtMs;
  if (race.countdown <= 0) {
    race.screen = 'racing';
    race.countdownShown = 'GO!';
    race.banner = 'GO!';
    race.bannerUntil = race.time + 0.9;
    for (const car of race.cars) car.lapStart = 0;
    return true;
  }
  race.countdownShown = race.countdown > RACE.countdownStepMs * 2 ? '3'
    : race.countdown > RACE.countdownStepMs ? '2' : '1';
  return false;
}

// Unwrapped progress: how far along the loop this car really is, in px.
// The raw sample index wraps at the line, so we carry a lap-aware total.
export function updateProgress(car, track, prevSample) {
  const n = track.count;
  let d = car.sample - prevSample;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  car.progress += d * (track.length / n);
  return car.sample;
}

// Checkpoint + lap logic. A lap counts only after the car has passed the
// 1/4, 1/2 and 3/4 checkpoints in order and then crosses the start line —
// cutting across the infield can never complete a lap. Progress starts
// negative on the grid (behind the line); lap 1 completes when progress
// first crosses one full loop length.
export function updateLap(car, track, now) {
  if (car.progress < 0) return false;
  const frac = car.progress / track.length;
  const lapFloat = Math.floor(frac);
  const inLap = frac - lapFloat;
  // Entering a new lap: the previous lap counts only if every checkpoint
  // was passed in order. Then the mask resets for the new lap.
  if (lapFloat > car.lapIndex) {
    if (car.lapIndex >= 0 && car.checkpoints >= TRACK.checkpoints.length) {
      const lapTime = now - car.lapStart;
      car.lastLap = lapTime;
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapsCompleted = lapFloat;
      car.lap = Math.min(RACE.laps, lapFloat + 1);
      car.lapStart = now;
      if (car.lapsCompleted >= RACE.laps && !car.finished) {
        car.finished = true;
        car.finishTime = now;
      }
      car.checkpoints = 0;
      car.lapIndex = lapFloat;
      return true; // a lap was completed
    }
    car.checkpoints = 0;
    car.lapIndex = lapFloat;
  }
  // Arm checkpoints by the in-lap fraction, in order, never backwards.
  let want = 0;
  for (let i = 0; i < TRACK.checkpoints.length; i++) {
    if (inLap >= TRACK.checkpoints[i]) want = i + 1;
    else break;
  }
  if (want > car.checkpoints) car.checkpoints = want;
  return false;
}

// Positions: most total progress wins; finished cars sort by finish time.
export function updatePositions(race) {
  const idx = race.cars.map((_, i) => i);
  idx.sort((a, b) => {
    const ca = race.cars[a];
    const cb = race.cars[b];
    if (ca.finished && cb.finished) return ca.finishTime - cb.finishTime;
    if (ca.finished) return -1;
    if (cb.finished) return 1;
    return cb.progress - ca.progress;
  });
  race.positions = idx;
}

export function playerPosition(race) {
  return race.positions.indexOf(race.cars.indexOf(race.player)) + 1;
}

export function formatTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

// Build the results table once the player finishes (or all cars finish).
export function buildResults(race) {
  const rows = race.cars.map((car) => ({
    name: car.name,
    color: car.color,
    isPlayer: car.isPlayer,
    total: car.finishTime ?? race.time,
    best: car.bestLap,
    finished: car.finished,
  }));
  rows.sort((a, b) => {
    if (a.finished && b.finished) return a.total - b.total;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return 0;
  });
  race.results = rows;
  race.screen = 'results';
  return rows;
}

export { resetCarToTrack };
