// Every tuning number, colour and name in one place. The game renders a fixed 1280x720 logical
// view (scaled to the window) onto a larger garden world the camera travels through, so no rule
// below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 3600, height: 2400, inset: 64 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const RACE = { laps: 3, karts: 6, countdown: 3.5, goHold: 0.8, banner: 3.6 };

export const KART = {
  radius: 20,
  topSpeed: 640, // px/s on the road
  grassSpeed: 0.45, // fraction of top speed on grass
  dirtSpeed: 0.62, // fraction on the dirt shortcut
  accel: 560,
  brake: 980,
  drag: 230, // coasting deceleration
  reverseSpeed: 150,
  steerMax: 2.7, // rad/s at full lock
  steerFull: 180, // speed at which steering reaches full lock
  grip: 9.5, // how fast the velocity direction follows the nose, per second
  driftGrip: 3.4, // ... while drifting: the tail slides
  driftSteer: 1.35, // steering multiplier while drifting
  driftMinSpeed: 300,
  driftAbort: 240, // drifting ends below this speed without a boost
  boostMult: 1.34,
  boostTiers: [0.4, 0.75], // charge thresholds: a nudge, then a proper mini-turbo
  boostTimes: [0, 0.7, 1.2],
  itemBoostTime: 1.7,
  spinTime: 1.05, // exactly one full rotation
  spinRecover: 1.5, // spin immunity after a spin ends
};

/** Where the karts wait on the starting grid, behind the line: back row last. */
export const GRID = { back: 50, rowGap: 58, colGap: 42 };

export const ITEM = { LEAF: 0, DROP: 1, HONEY: 2, WALL: 3 };
export const ITEM_NAMES = ['Leaf Pile', 'Water Droplet', 'Honey Drop', 'Stone Wall'];

/** Item boxes: pickup radius, respawn delay, row positions along the lap, and lane offsets across
 * the road (fractions of the usable half width) — spread wide so a row's three boxes never pile up. */
export const BOX = { radius: 24, respawn: 3, rows: [0.12, 0.37, 0.6, 0.87], lanes: [-0.95, 0, 0.95] };

/** Item odds by race position, 1st first (leaf pile, droplet, honey, wall): the back of the
 * race gets the chase items, the front gets the defensive ones. Each row sums to 1. */
export const ITEM_ODDS = [
  [0.45, 0.0, 0.2, 0.35],
  [0.35, 0.12, 0.25, 0.28],
  [0.22, 0.3, 0.3, 0.18],
  [0.14, 0.42, 0.32, 0.12],
  [0.08, 0.5, 0.34, 0.08],
  [0.05, 0.55, 0.35, 0.05],
];

export const DROP = { speed: 560, life: 3.2, radius: 11, ownGrace: 0.4, lead: 36 };
export const HAZARD = {
  pileLife: 24,
  pileUses: 2,
  pileRadius: 26,
  wallLife: 20,
  wallHalf: 46,
  wallHits: 2,
  wallImpact: 170,
  dropBehind: 44,
  armTime: 0.6,
};

/** Road geometry: sample spacing and half widths. The dirt shortcut is a straight cut across the
 * tightest "neck" of road found on the lap (two points close in the garden but shortcutSpanMin…
 * shortcutSpanMax of a lap apart along the road); lap checkpoints and item-box rows are placed
 * outside that window, so taking the dirt never skips a checkpoint. */
export const TRACK = {
  spacing: 8,
  halfWidth: 76,
  startHalfWidth: 92,
  shortcutHalf: 42,
  checkpointCount: 7,
  shortcutSpanMin: 0.115,
  shortcutSpanMax: 0.26,
  neckChordMin: 340,
};

export const CAMERA = { lookahead: 0.3, lerp: 5.5 };

/** The player drives Scarlet; the five rivals fill the rest of the grid in this order. */
export const TEAMS = [
  { name: 'Scarlet', body: '#e0453a', dark: '#a92f28', spot: '#f2907f' },
  { name: 'Emerald', body: '#2fae62', dark: '#1f7d45', spot: '#93dcac' },
  { name: 'Cobalt', body: '#3a6fe0', dark: '#28509f', spot: '#96b6f2' },
  { name: 'Amber', body: '#f2a032', dark: '#b57318', spot: '#f8cf8a' },
  { name: 'Onyx', body: '#3a3d44', dark: '#232529', spot: '#747781' },
  { name: 'Ivory', body: '#f2efe6', dark: '#b3af9f', spot: '#ffffff' },
];

export const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

export const PALETTE = {
  grass: '#7cbb54',
  grassStripe: '#74b24d',
  grassDeep: '#69a846',
  hedge: '#3f7d3c',
  hedgeDark: '#356a33',
  road: '#98917f',
  roadEdge: '#6e6857',
  curbRed: '#d94a3d',
  curbWhite: '#f5f1e3',
  checker: '#3a3a34',
  dirt: '#b98a55',
  dirtEdge: '#916337',
  box: '#f2b632',
  boxDark: '#8f6406',
  ink: '#2c3524',
  paper: '#f7f4e8',
  panel: 'rgba(28, 42, 25, 0.82)',
  panelEdge: '#141f12',
  accent: '#f2a032',
  gold: '#f2c14e',
  hud: '#ffffff',
  hudShadow: 'rgba(20, 30, 15, 0.6)',
  sky: '#aee3ff',
  sun: '#ffd95e',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the mute choice and the last picked track are kept (this browser only). */
export const MUTE_KEY = 'beetle-dash.mute';
export const TRACK_KEY = 'beetle-dash.track';

/** Lap and race times as m:ss.cc; a dash until there is a time to show. */
export function fmtTime(t) {
  if (t == null || t < 0) return '–:––.––';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
