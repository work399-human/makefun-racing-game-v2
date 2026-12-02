// Ember Ridge Rush — car.js
// One car: position, heading, velocity vector, and the step function that
// moves it. The model is a velocity-vector car, not a slot car: throttle
// pushes along the heading, steering rotates the heading at a rate that
// falls with speed, lateral grip scrubs sideways slide, and the handbrake
// cuts that grip so the tail steps out. Off the asphalt the car drags
// hard and kicks up dust; the wall is soft — it strips only the velocity
// component pointing into the wall, so a scrape slides along it instead
// of stopping the car dead.

import { CAR, TRACK } from './config.js';
import { nearestSample } from './track.js';

export function createCar(spec) {
  return {
    name: spec.name,
    color: spec.color,
    dark: spec.dark,
    isPlayer: !!spec.isPlayer,
    x: spec.x ?? 0,
    y: spec.y ?? 0,
    angle: spec.angle ?? 0,
    vx: 0,
    vy: 0,
    // Race bookkeeping, owned by race.js but carried on the car.
    sample: 0,
    progress: 0,       // unwrapped distance travelled along the loop (px)
    lap: 1,
    checkpoints: 0,    // bitmask of checkpoints passed this lap
    finished: false,
    finishTime: null,
    bestLap: null,
    lastLap: null,
    lapStart: 0,
    offTrack: false,
    drifting: false,
    dust: 0,           // dust particles emitted this frame (render reads it)
  };
}

// Scalar speed along the heading — what the speedometer shows.
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

export function speedKmh(car) {
  return Math.max(0, Math.round(forwardSpeed(car) * 0.62));
}

// One physics step. `ctl` is { throttle: -1..1, steer: -1..1, handbrake }.
// `track` is the built track; `dt` is seconds (clamped by the caller).
export function stepCar(car, ctl, track, dt) {
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);
  const fwd = car.vx * fwdX + car.vy * fwdY;
  const latX = -fwdY;
  const latY = fwdX;
  const lat = car.vx * latX + car.vy * latY;

  // Longitudinal: throttle accelerates, brake is strong, reverse is capped.
  let accel = 0;
  if (ctl.throttle > 0) accel = CAR.accel * ctl.throttle;
  else if (ctl.throttle < 0) {
    accel = fwd > 12 ? -CAR.brake : CAR.reverseAccel * ctl.throttle;
  }
  car.vx += fwdX * accel * dt;
  car.vy += fwdY * accel * dt;

  // Steering: full lock at low speed, gentler at full speed; reversing
  // flips the steering sense, as in a real car.
  const speedAbs = Math.abs(fwd);
  const steerScale = CAR.steerRateHigh + (CAR.steerRateLow - CAR.steerRateHigh)
    * (1 - Math.min(1, speedAbs / CAR.steerSpeedRef));
  const steerSign = fwd >= 0 ? 1 : -1;
  car.angle += ctl.steer * steerScale * steerSign * dt * Math.min(1, 0.25 + speedAbs / 120);

  // Lateral grip: scrub sideways velocity. Handbrake cuts grip hard.
  const grip = ctl.handbrake ? CAR.gripHandbrake : (car.offTrack ? CAR.gripOffTrack : CAR.gripOnTrack);
  const latAfter = lat * Math.max(0, 1 - grip * dt);
  car.drifting = ctl.handbrake && Math.abs(lat) > 60;

  // Rebuild the velocity from forward + (scrubbed) lateral components.
  const fwdAfter = car.vx * fwdX + car.vy * fwdY;
  car.vx = fwdX * fwdAfter + latX * latAfter;
  car.vy = fwdY * fwdAfter + latY * latAfter;

  // Drag: light on asphalt, heavy on dirt, plus a handbrake scrub.
  let drag = car.offTrack ? CAR.dragOffTrack : CAR.dragOnTrack;
  if (ctl.handbrake) drag += CAR.dragHandbrake;
  const dragF = Math.max(0, 1 - drag * dt);
  car.vx *= dragF;
  car.vy *= dragF;

  // Off-track soft speed cap.
  if (car.offTrack) {
    const sp = Math.hypot(car.vx, car.vy);
    if (sp > CAR.offTrackMaxSpeed) {
      const k = CAR.offTrackMaxSpeed / sp;
      car.vx *= k;
      car.vy *= k;
    }
  }
  // Hard cap, and never let reverse run away.
  const fwdNow = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  if (fwdNow > CAR.maxSpeed) {
    const k = CAR.maxSpeed / fwdNow;
    car.vx *= k; car.vy *= k;
  }
  if (fwdNow < -CAR.maxReverse) {
    const k = -CAR.maxReverse / fwdNow;
    car.vx *= k; car.vy *= k;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Walls: if the car is past the wall line, push it back to the line and
  // strip only the velocity component pointing into the wall — a scrape
  // slides, it does not stop the car.
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const over = Math.abs(near.lateral) - TRACK.wallOffset;
  if (over > 0) {
    const nx = -Math.sin(near.sample.angle);
    const ny = Math.cos(near.sample.angle);
    const side = near.lateral >= 0 ? 1 : -1;
    car.x -= nx * side * over;
    car.y -= ny * side * over;
    const into = car.vx * nx * side + car.vy * ny * side;
    if (into > 0) {
      car.vx -= nx * side * into;
      car.vy -= ny * side * into;
    }
  }

  // Off-track + dust: dirt kicks up when sliding or driving on the dirt.
  const onAsphalt = Math.abs(near.lateral) <= TRACK.halfWidth + 4;
  car.offTrack = !onAsphalt;
  const spd = Math.hypot(car.vx, car.vy);
  car.dust = 0;
  if (car.offTrack && spd > 90) car.dust = 2;
  if (car.drifting) car.dust = 3;
  return near;
}

// Put the car back on the centreline at its current sample, stopped and
// pointing along the road — the R key.
export function resetCarToTrack(car, track) {
  const s = track.samples[car.sample];
  car.x = s.x;
  car.y = s.y;
  car.angle = s.angle;
  car.vx = 0;
  car.vy = 0;
}
