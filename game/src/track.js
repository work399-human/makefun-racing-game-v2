// Ember Ridge Rush — track.js
// Builds the closed-loop centreline from the config control points with a
// Catmull-Rom spline, samples it, and answers the questions the physics,
// AI and race logic ask every frame: where am I on the loop, how far off
// the asphalt, which way does the road point. It also owns the scenery:
// trees, rocks, tyre walls and the grandstand, placed once from a seed so
// every run of the same seed draws the same canyon.

import { TRACK, WORLD, makeRng } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline into N evenly-stepped centreline points. Each
// sample carries its position, the road heading (tangent angle) and the
// cumulative distance along the loop, so progress is measured in metres.
export function buildTrack() {
  const pts = TRACK.controlPoints;
  const n = pts.length;
  const samples = [];
  const perSeg = TRACK.samples / n;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg;
      const [x, y] = catmullRom(p0, p1, p2, p3, t);
      samples.push({ x, y, angle: 0, dist: 0 });
    }
  }
  // Tangents from neighbours, then cumulative distance.
  const N = samples.length;
  let total = 0;
  for (let i = 0; i < N; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % N];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    if (i > 0) {
      const p = samples[i - 1];
      total += Math.hypot(a.x - p.x, a.y - p.y);
    }
    a.dist = total;
  }
  total += Math.hypot(samples[0].x - samples[N - 1].x, samples[0].y - samples[N - 1].y);
  return { samples, length: total, count: N };
}

// Nearest centreline sample to a world point. A full scan is 624 distance
// checks — cheap — but we start from the caller's last index and walk
// outwards, so a car moving at speed finds its neighbour in a few steps.
export function nearestSample(track, x, y, hint = 0) {
  const { samples, count } = track;
  let best = hint % count;
  let bestD = Infinity;
  const check = (i) => {
    const s = samples[(i + count) % count];
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = (i + count) % count; }
  };
  check(hint);
  for (let r = 1; r <= 40; r++) {
    const before = bestD;
    check(hint + r);
    check(hint - r);
    // Once the ring stops improving on both sides we have the minimum.
    if (r > 4 && bestD === before) {
      // Keep walking a little: near a hairpin the nearest point can sit
      // a few samples past a local dip.
      if (r > 12) break;
    }
  }
  // Fall back to a full scan if the hint walk landed suspiciously far.
  if (bestD > 400 * 400) {
    for (let i = 0; i < count; i++) check(i);
  }
  const s = samples[best];
  const dx = x - s.x;
  const dy = y - s.y;
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return {
    index: best,
    lateral: dx * nx + dy * ny, // + = left of travel direction
    along: dx * Math.cos(s.angle) + dy * Math.sin(s.angle),
    dist: Math.sqrt(bestD),
    sample: s,
  };
}

// True when the point is on asphalt (inside the half-width, with a small
// margin so kerb-riding still counts as on-track).
export function onTrackAt(track, x, y, hint) {
  const near = nearestSample(track, x, y, hint);
  return { onTrack: Math.abs(near.lateral) <= TRACK.halfWidth + 4, near };
}

// Scenery: deterministic per seed. Trees and rocks are scattered over the
// ground but rejected if they would land on asphalt, on the start straight
// apron, or inside the grandstand plot. Tyre stacks line both walls.
export function buildScenery(track, seed) {
  const rng = makeRng(seed);
  const trees = [];
  const rocks = [];
  let guard = 0;
  while (trees.length < 90 && guard < 3000) {
    guard++;
    const x = 60 + rng() * (WORLD.width - 120);
    const y = 60 + rng() * (WORLD.height - 120);
    const near = nearestSample(track, x, y, 0);
    if (Math.abs(near.lateral) < TRACK.wallOffset + 26) continue;
    // Keep the start/finish apron and the grandstand plot clear.
    if (x > 240 && x < 760 && y > 1420 && y < 1620) continue;
    if (x > 1250 && x < 1750 && y > 1480 && y < 1660) continue;
    trees.push({ x, y, r: 13 + rng() * 12, shade: rng() });
  }
  guard = 0;
  while (rocks.length < 46 && guard < 2000) {
    guard++;
    const x = 50 + rng() * (WORLD.width - 100);
    const y = 50 + rng() * (WORLD.height - 100);
    const near = nearestSample(track, x, y, 0);
    if (Math.abs(near.lateral) < TRACK.wallOffset + 18) continue;
    rocks.push({ x, y, r: 6 + rng() * 10, shade: rng() });
  }
  // Tyre stacks: one every ~7 samples, alternating sides, hugging the wall.
  const tyres = [];
  for (let i = 0; i < track.count; i += 7) {
    const s = track.samples[i];
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    for (const side of [-1, 1]) {
      // Skip the start straight so the gantry and grid stay visible.
      if (i < 14 || i > track.count - 10) continue;
      tyres.push({
        x: s.x + nx * TRACK.wallOffset * side,
        y: s.y + ny * TRACK.wallOffset * side,
        r: 9 + ((i * 7) % 5),
      });
    }
  }
  return { trees, rocks, tyres };
}
