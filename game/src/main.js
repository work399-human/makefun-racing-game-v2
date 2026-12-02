// Ember Ridge Rush — main.js
// Glue: builds the game object, runs the frame loop, and owns the screen
// flow (title -> countdown -> racing -> results) plus pause, reset, mute
// and the ?shot= staging. Physics and race rules live in their own
// modules; this file only wires them together and reads input.

import { WORLD, SHOT_SEED, RACE } from './config.js';
import { buildTrack, buildScenery } from './track.js';
import { createRace, startCountdown, stepCountdown, updateProgress, updateLap, updatePositions, buildResults, formatTime } from './race.js';
import { stepCar, resetCarToTrack, speedKmh } from './car.js';
import { createAi, stepAi } from './ai.js';
import { renderFrame } from './render.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { applyShot, gameState } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  // Fixed logical size; CSS scales it to the window (letterboxed).
  canvas.width = WORLD.viewWidth;
  canvas.height = WORLD.viewHeight;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || SHOT_SEED) || SHOT_SEED;
const shot = params.get('shot') || '';

const track = buildTrack();
const scenery = buildScenery(track, seed);
const race = createRace(track, seed);
const ais = race.cars
  .filter((c) => !c.isPlayer)
  .map((c, i) => createAi(c, [1.0, 0.98, 0.955][i], i * 2.1 + 0.7));
const audio = createAudio();
const input = createInput(canvas);
input.attach();

const game = {
  track,
  scenery,
  race,
  particles: [],
  paused: false,
  // A ?shot= scene is a staged still: the frame loop renders it but never
  // advances physics, timers or race logic, so the screenshot is the same
  // on every run.
  frozen: shot !== '',
  bannerText: '',
  bannerSub: '',
  bannerColor: '#ffffff',
  startButton: null,
  restartButton: null,
  muted: false,
};

let prevSamples = race.cars.map((c) => c.sample);
let lastCountdownLabel = '';
let finalLapShown = false;
let finishShown = false;

function setBanner(text, sub, color, seconds) {
  game.bannerText = text;
  game.bannerSub = sub || '';
  game.bannerColor = color || '#ffffff';
  game.bannerUntil = race.time + seconds;
}

function emitDust(car) {
  if (!car.dust) return;
  for (let i = 0; i < car.dust; i++) {
    game.particles.push({
      x: car.x - Math.cos(car.angle) * 16 + (Math.random() - 0.5) * 14,
      y: car.y - Math.sin(car.angle) * 16 + (Math.random() - 0.5) * 14,
      r: 4 + Math.random() * 4,
      life: 0.7,
      max: 0.7,
      vx: (Math.random() - 0.5) * 30,
      vy: (Math.random() - 0.5) * 30,
    });
  }
}

function stepParticles(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function playerControl() {
  return {
    throttle: input.up ? 1 : input.down ? -1 : 0,
    steer: input.left ? -1 : input.right ? 1 : 0,
    handbrake: input.handbrake,
  };
}

function clickInside(btn) {
  if (!btn || !input.mouse.clicked) return false;
  const { clickX, clickY } = input.mouse;
  return clickX >= btn.x && clickX <= btn.x + btn.w && clickY >= btn.y && clickY <= btn.y + btn.h;
}

let last = performance.now();
function frame(now) {
  const dtMs = Math.min(50, now - last);
  const dt = dtMs / 1000;
  last = now;

  // Global keys, any screen.
  if (input.wasPressed('KeyM')) {
    audio.ensure();
    game.muted = audio.toggleMute();
  }
  if (input.wasPressed('KeyP') && (race.screen === 'racing' || race.screen === 'countdown')) {
    game.paused = !game.paused;
  }

  if (!game.paused && !game.frozen) {
    if (race.screen === 'title') {
      if (input.wasPressed('Enter') || clickInside(game.startButton)) {
        audio.ensure();
        startCountdown(race);
        lastCountdownLabel = '3';
        audio.countdown(false);
      }
    } else if (race.screen === 'countdown') {
      const go = stepCountdown(race, dtMs);
      if (race.countdownShown !== lastCountdownLabel) {
        lastCountdownLabel = race.countdownShown;
        if (!go) audio.countdown(false);
        else audio.countdown(true);
      }
      if (go) {
        finalLapShown = false;
        finishShown = false;
      }
    } else if (race.screen === 'racing') {
      race.time += dt;
      // Player.
      const ctl = playerControl();
      if (input.wasPressed('KeyR')) resetCarToTrack(race.player, track);
      stepCar(race.player, ctl, track, dt);
      emitDust(race.player);
      // Rivals.
      for (const ai of ais) {
        const actl = stepAi(ai, track, race.player.progress, dt, race.time);
        stepCar(ai.car, actl, track, dt);
        emitDust(ai.car);
      }
      // Progress, laps, positions.
      race.cars.forEach((car, i) => {
        prevSamples[i] = updateProgress(car, track, prevSamples[i]);
        if (updateLap(car, track, race.time)) {
          if (car.isPlayer) {
            audio.checkpoint();
            if (car.lap === RACE.laps && !finalLapShown) {
              finalLapShown = true;
              setBanner('FINAL LAP', '', '#ffb347', 1.6);
            }
          }
        }
      });
      updatePositions(race);
      // Banner expiry.
      if (game.bannerText && race.time > game.bannerUntil) {
        game.bannerText = '';
        game.bannerSub = '';
      }
      // Finish: the player crossing the line ends the race for the table.
      if (race.player.finished && !finishShown) {
        finishShown = true;
        setBanner('FINISH!', `Your time ${formatTime(race.player.finishTime)}`, '#ffd23f', 2.2);
        audio.fanfare();
        setTimeout(() => buildResults(race), 2200);
      } else if (race.cars.every((c) => c.finished)) {
        buildResults(race);
      }
      audio.engine(speedKmh(race.player), race.player.drifting, true);
    } else if (race.screen === 'results') {
      if (input.wasPressed('Enter') || clickInside(game.restartButton)) {
        audio.ensure();
        const fresh = createRace(track, seed + Math.floor(Math.random() * 1000));
        // Keep the same objects the renderer holds: swap contents in place.
        race.cars = fresh.cars;
        race.player = fresh.player;
        race.positions = fresh.positions;
        prevSamples = race.cars.map((c) => c.sample);
        ais.length = 0;
        race.cars.filter((c) => !c.isPlayer).forEach((c, i) =>
          ais.push(createAi(c, [1.0, 0.98, 0.955][i], i * 2.1 + 0.7)));
        startCountdown(race);
        lastCountdownLabel = '3';
        audio.countdown(false);
      }
      audio.engine(0, false, false);
    }
    stepParticles(dt);
  }

  renderFrame(ctx, game);
  window.__gameState = gameState(game);
  window.__cars = race.cars;
  window.__shotReady = true;
  input.endFrame();
  requestAnimationFrame(frame);
}

// ?shot= staging happens before the first frame so the screenshot script
// sees the finished scene immediately.
if (shot) applyShot(game, shot, seed);
window.__gameState = gameState(game);
window.__cars = race.cars;
window.__trackSamples = track.samples;
window.__shotReady = false;
requestAnimationFrame(frame);
