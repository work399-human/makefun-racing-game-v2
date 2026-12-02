// Ember Ridge Rush — config.js
// Every tunable number for the game lives here: world, track, physics,
// race rules, colours and HUD. No other module hard-codes a magic number
// for these; change a value here and the whole game follows it.

export const WORLD = {
  width: 2600,
  height: 1700,
  // Logical canvas size. The canvas element is resized to the window and
  // the camera transform maps world -> screen; HUD is drawn in screen space.
  viewWidth: 1280,
  viewHeight: 720,
};

export const TRACK = {
  // Closed-loop control points, in travel order (sample 0 sits just after
  // the start/finish line, on the long bottom straight). The loop has a
  // long straight along the bottom, a fast kink on the right, S-curves
  // across the top and a tight hairpin down the left side.
  controlPoints: [
    [300, 1350], [900, 1400], [1500, 1400], [2100, 1350],
    [2350, 1150], [2300, 800], [2150, 550], [1900, 400],
    [1500, 300], [1100, 320], [800, 450], [550, 650],
    [400, 900], [350, 1100],
  ],
  samples: 624,          // centreline samples around the loop
  halfWidth: 58,         // asphalt half-width in world px
  kerbWidth: 10,         // red/white kerb band outside the asphalt edge
  wallOffset: 84,        // tyre-wall line from the centreline
  checkpoints: [0.25, 0.5, 0.75], // fractions of the loop that gate a lap
};

export const CAR = {
  length: 36,
  width: 20,
  // px/s^2, px/s: the player car's longitudinal model. Top speed and
  // track length are tuned together: a clean lap takes ~30 s.
  accel: 260,
  brake: 520,
  reverseAccel: 160,
  maxSpeed: 300,
  maxReverse: 120,
  // Steering: radians per second at full lock, scaled by speed so the car
  // is twitchy at low speed and stable at full speed.
  steerRateLow: 3.4,
  steerRateHigh: 1.7,
  steerSpeedRef: 300,
  // Lateral grip: how fast sideways velocity is scrubbed (per second).
  gripOnTrack: 7.5,
  gripOffTrack: 3.2,
  gripHandbrake: 1.6,
  dragOnTrack: 0.12,    // linear drag coefficient (per second, on speed)
  dragOffTrack: 1.15,   // heavy drag once the car leaves the asphalt
  dragHandbrake: 0.55,
  offTrackMaxSpeed: 150, // soft cap while on dirt
};

export const RACE = {
  laps: 3,
  rivals: [
    { name: 'NOVA', color: '#19c8c8', dark: '#0d7a7a' },
    { name: 'VEX', color: '#a55cff', dark: '#6d2fd1' },
    { name: 'PIP', color: '#a8e10c', dark: '#6f9a05' },
  ],
  player: { name: 'YOU', color: '#ff7a1a', dark: '#c24e00' },
  countdownStepMs: 750,  // 3, 2, 1, GO each last this long
  // Rubber-banding: an AI further behind the player gets a target-speed
  // boost, one ahead gets a cut, clamped to these factors.
  rubberBandMax: 1.16,
  rubberBandMin: 0.90,
  rubberBandPerMetre: 0.00045,
};

export const COLORS = {
  skyTop: '#2b1a4d',
  skyMid: '#b83a5e',
  skyLow: '#ff8c42',
  ground: '#c96f3f',
  groundDark: '#a8542c',
  dirt: '#8a5a33',
  asphalt: '#3d3d46',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d92626',
  kerbWhite: '#f2f2f2',
  grass: '#5d7a3a',
  tree: '#2f6b2f',
  treeDark: '#235223',
  rock: '#8d8578',
  tyre: '#1c1c22',
  tyreRing: '#3a3a42',
  grandstand: '#7a4a8f',
  startWhite: '#f5f5f5',
  startBlack: '#141414',
  hudBg: 'rgba(12, 12, 20, 0.72)',
  hudText: '#ffffff',
  hudAccent: '#ffb347',
};

export const SHOT_SEED = 20261202;

// Seeded RNG (mulberry32) so ?shot= scenes and decorations are identical
// for a given seed — screenshots must be reproducible.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
