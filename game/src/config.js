// Apex Tide GP — config.js
// Every tunable number of the game lives here: the cars, the tracks, the
// physics and the look. Nothing in this file touches the canvas or the DOM,
// so a track can be re-tuned by editing data alone.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const RACE_LAPS = 3;
export const TRACK_HALF_WIDTH = 52;
export const RUNOFF = 46; // soft shoulder beyond the asphalt before the wall bites

// World speed (units/second) shown to the player as km/h through this scale.
export const KMH_PER_UNIT = 0.42;

// The cars the player can pick. top: flat-out speed, accel: how hard it
// pulls, grip: how firmly it holds the road (1 = neutral), steer: how
// sharply it turns. Each also carries its paint and its silhouette trim.
export const CARS = [
  {
    id: 'comet',
    name: 'Comet S',
    blurb: 'Balanced all-rounder',
    top: 560, accel: 300, grip: 1.0, steer: 1.0,
    color: '#ffcf3d', dark: '#c78d12', trim: '#22242e',
  },
  {
    id: 'stingray',
    name: 'Stingray X',
    blurb: 'Top speed, loose tail',
    top: 615, accel: 265, grip: 0.86, steer: 1.06,
    color: '#37c8ff', dark: '#0f7fc2', trim: '#10202e',
  },
  {
    id: 'badger',
    name: 'Badger GT',
    blurb: 'Grippy, launches hard',
    top: 520, accel: 350, grip: 1.14, steer: 0.94,
    color: '#ff5d47', dark: '#b32a1c', trim: '#2e1616',
  },
];

// AI rivals. skill scales their cornering speed; the rubber band in ai.js
// keeps the field close whatever the player's pace.
export const RIVALS = [
  { name: 'Mara Voss', color: '#b06cff', dark: '#6d34b8', skill: 0.99 },
  { name: 'Kito Tanaka', color: '#3ddc84', dark: '#1d8a4c', skill: 0.97 },
  { name: 'Lena Marsh', color: '#ff8ad8', dark: '#c24a96', skill: 0.95 },
  { name: 'Dario Flint', color: '#ff9f2e', dark: '#c96a08', skill: 0.93 },
];

// A track is a loop of control points (world units, y down) that the
// Catmull-Rom sampler in track.js turns into a smooth centreline. The start
// line sits at the first control point, heading toward the second.
export const TRACKS = [
  {
    id: 'coral',
    name: 'Coral Coast',
    place: 'Sunset Bay',
    length: '3.9 km',
    difficulty: 'Flowing',
    palette: {
      ground: '#7fae5a', groundAlt: '#74a351', sand: '#e8d29a',
      sea: '#2f7fc4', seaDeep: '#1f5f9e', asphalt: '#3a3f4a',
      kerbA: '#e8443c', kerbB: '#f2f2f2', line: '#f7f7f7',
      tree: '#2f7a3d', treeDark: '#256b32', stand: '#e8e4da', roof: '#c94f43',
    },
    points: [
      [420, 560], [760, 420], [1180, 430], [1560, 360], [1960, 470],
      [2240, 700], [2180, 1020], [2320, 1280], [2080, 1520], [1640, 1470],
      [1380, 1620], [980, 1520], [620, 1620], [400, 1340], [560, 1060],
      [380, 820],
    ],
  },
  {
    id: 'harbor',
    name: 'Harbor Lights',
    place: 'Port Meridian',
    length: '3.1 km',
    difficulty: 'Technical',
    palette: {
      ground: '#5d6b8a', groundAlt: '#55627e', sand: '#9aa3b5',
      sea: '#22395e', seaDeep: '#182a47', asphalt: '#33363f',
      kerbA: '#ffcf3d', kerbB: '#22242e', line: '#ffd94d',
      tree: '#2c4a5e', treeDark: '#23404f', stand: '#cfd6e4', roof: '#3f6fb5',
    },
    points: [
      [520, 640], [900, 480], [1300, 540], [1620, 420], [1980, 560],
      [2160, 860], [1900, 1060], [2100, 1300], [1760, 1520], [1320, 1380],
      [1120, 1620], [760, 1480], [540, 1620], [380, 1300], [620, 1080],
      [360, 880],
    ],
  },
  {
    id: 'ridge',
    name: 'Palm Ridge',
    place: 'Highland Pass',
    length: '4.4 km',
    difficulty: 'Fast sweepers',
    palette: {
      ground: '#5da24e', groundAlt: '#549748', sand: '#d9c48a',
      sea: '#3f8f6a', seaDeep: '#2f7a58', asphalt: '#3c4048',
      kerbA: '#e8443c', kerbB: '#f2f2f2', line: '#f7f7f7',
      tree: '#2e6b2e', treeDark: '#245c26', stand: '#e8e0cc', roof: '#b5502e',
    },
    points: [
      [380, 700], [820, 420], [1420, 380], [1960, 460], [2320, 720],
      [2140, 1080], [2360, 1380], [1960, 1600], [1420, 1480], [1180, 1660],
      [720, 1560], [460, 1680], [300, 1300], [520, 1000], [320, 760],
    ],
  },
];

// Nitro pads: placed by distance along each track (fraction of lap length).
// Driving over one refills the boost meter.
export const NITRO_SPOTS = [0.22, 0.55, 0.84];

// Physics tuning shared by player and AI.
export const PHYS = {
  brake: 620,        // deceleration while braking (u/s^2)
  reverseTop: 140,   // fastest reverse speed
  drag: 0.32,        // aero drag coefficient (per second, scaled by speed)
  rollDrag: 26,      // rolling resistance
  offTrackDrag: 260, // extra drag on grass / sand
  offTrackAccel: 0.38, // throttle factor off the asphalt
  steerMax: 2.55,    // max yaw rate at low speed (rad/s)
  steerFalloff: 0.55,// how much steering fades with speed
  gripBase: 7.5,     // how fast velocity aligns to heading (per second)
  driftGrip: 2.1,    // grip while handbraking
  driftSteer: 1.45,  // steering multiplier while drifting
  wallSlow: 0.55,    // speed kept after a wall scrape
  nitroTop: 1.42,    // top-speed multiplier while boosting
  nitroAccel: 1.5,   // accel multiplier while boosting
  nitroDrain: 0.55,  // meter drained per second of boost
  nitroGain: 0.34,   // meter gained per pad
  carRadius: 17,
};
