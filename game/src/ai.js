// Ember Ridge Rush — ai.js
// The three rivals. Each one chases a look-ahead point on the centreline,
// steers toward it, and picks a target speed from how sharply the road
// bends ahead — so they brake for the hairpin and fly down the straight.
// Rubber-banding keeps the fight close: a rival far behind the player
// gets a faster target, one far ahead gets a slower one. Each rival has a
// small skill factor so they do not all drive identically, and a wobble so
// their lines are not perfectly on rails.

import { CAR, RACE } from './config.js';

export function createAi(car, skill, wobblePhase) {
  return { car, skill, wobblePhase, steer: 0, throttle: 0 };
}

// Steer angle error between the car's heading and the direction to a
// point, wrapped to [-PI, PI].
function angleTo(car, x, y) {
  let d = Math.atan2(y - car.y, x - car.x) - car.angle;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// How much the road turns over the next `ahead` samples — a curvature
// estimate the AI uses to choose a cornering speed.
function curvatureAhead(track, sample, ahead) {
  const n = track.count;
  const a0 = track.samples[sample % n].angle;
  const a1 = track.samples[(sample + ahead) % n].angle;
  let d = a1 - a0;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
}

export function stepAi(ai, track, playerProgress, dt, time) {
  const car = ai.car;
  const n = track.count;
  const fwd = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  const speed = Math.abs(fwd);

  // Look-ahead grows with speed so the car aims further down the road
  // when it is going fast.
  const look = Math.round(14 + speed * 0.045);
  const target = track.samples[(car.sample + look) % n];
  // A slow sinusoidal wobble on the lateral offset keeps the line human.
  const wob = Math.sin(time * 0.7 + ai.wobblePhase) * 14;
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * wob;
  const ty = target.y + ny * wob;

  const err = angleTo(car, tx, ty);
  ai.steer = Math.max(-1, Math.min(1, err * 2.4));

  // Cornering speed: sharp bend ahead -> slow down; straight -> flat out.
  const bend = curvatureAhead(track, car.sample, 26);
  const cornerSpeed = CAR.maxSpeed - Math.min(185, bend * 350);
  let targetSpeed = Math.min(CAR.maxSpeed * 0.97, cornerSpeed) * ai.skill;

  // Rubber-band against the player's progress (px along the loop).
  const gap = playerProgress - car.progress;
  const band = Math.max(RACE.rubberBandMin,
    Math.min(RACE.rubberBandMax, 1 + gap * RACE.rubberBandPerMetre));
  targetSpeed *= band;

  // Throttle or brake toward the target speed; brake hard if the error is
  // huge (the car is pointing the wrong way) so it recovers instead of
  // ploughing into the wall.
  if (Math.abs(err) > 1.1 && speed > 60) ai.throttle = -1;
  else if (fwd < targetSpeed) ai.throttle = 1;
  else if (fwd > targetSpeed + 25) ai.throttle = -0.7;
  else ai.throttle = 0.25;

  return { throttle: ai.throttle, steer: ai.steer, handbrake: false };
}
