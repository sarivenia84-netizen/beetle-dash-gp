// Beetle Dash GP — every tunable number the garden runs on, in one place.
// Units are pixels and seconds: a kart pixel is roughly a beetle-centimetre.

/** Fixed simulation step. The whole race (physics, AI, items) advances only in these. */
export const STEP = 1 / 60;

/** The picture the game is composed for: renderer and screenshot frames agree on this. */
export const FIELD = { width: 1280, height: 720 };

/** The garden itself. The camera may lean CAM_PAD px past the world edge so the track can
 * sit close to the border without the player ever losing sight of their own kart. */
export const WORLD = { width: 3200, height: 3000 };
export const CAM_PAD = 90;

export const RACE = {
  karts: 6,
  laps: 3,
  countdown: 3.5, // the 3-2-1-GO beat; countT runs up to this
  banner: 1.5, // how long the FINISH banner holds before the results board
};

export const TRACK = {
  halfWidth: 80, // road is 160px wide, curbs included
  shortcutHalf: 46, // the dirt cut is narrower than the road
  spacing: 10, // distance between centreline samples
  checkpointCount: 4,
};

export const KART = {
  topSpeed: 620,
  accel: 560,
  brakeDecel: 1100,
  coastDecel: 260,
  reverseSpeed: 140,
  turnRate: 2.75, // rad/s at full lock, scaled up to full by speed
  grip: 9.5, // how fast the velocity heading chases the nose, per second
  driftGrip: 3.4, // ...while drifting: the tail slides
  driftTurn: 1.35, // sharper facing turn while drifting
  driftMinSpeed: 170, // drift cancels below this speed
  chargeRate: 0.62, // mini-turbo charge per second while drifting
  chargeSteer: 0.45, // extra charge for holding full lock
  turbo1: 0.7, // charge tier 1
  turbo2: 1.5, // charge tier 2: longer boost
  boostT1: 0.85,
  boostT2: 1.4,
  boostSpeed: 1.22, // top speed multiplier while boosting
  boostAccel: 720,
  grassSpeed: 0.42, // top speed fraction on the lawn
  grassDecel: 900,
  dirtSpeed: 0.62, // top speed fraction on the dirt cut
  dirtDecel: 420,
  radius: 16,
  spinTime: 1.0, // exactly one full rotation
  spinGrace: 0.8, // immunity that outlives the spin a little
  bumpSfx: 130, // closing speed that earns a bump sound
};

/** Items. DROP chases, LEAF trips, HONEY pushes, WALL blocks. */
export const ITEM = { DROP: 0, LEAF: 1, HONEY: 2, WALL: 3 };

export const ITEM_INFO = [
  { name: 'Water Droplet', hint: 'fly it forward' },
  { name: 'Leaf Pile', hint: 'drop it behind' },
  { name: 'Honey Drop', hint: 'glug for speed' },
  { name: 'Stone Wall', hint: 'pile it behind' },
];

/** Roll weights per rank (rows: 1st..6th, columns: DROP, LEAF, HONEY, WALL).
 * The leader never rolls the chase droplet; the last beetle is loaded with them. */
export const ITEM_ODDS = [
  [0.0, 0.3, 0.55, 0.15],
  [0.05, 0.25, 0.5, 0.2],
  [0.15, 0.25, 0.4, 0.2],
  [0.3, 0.25, 0.3, 0.15],
  [0.45, 0.2, 0.25, 0.1],
  [0.65, 0.15, 0.15, 0.05],
];

export const HAZARD = {
  wallHits: 2, // solid hits before a stone wall crumbles
  wallHalf: 46, // half-length of the wall segment
  wallRadius: 36, // contact distance (kart centre to wall segment)
  wallCd: 0.6, // per-kart cooldown between hazard hits
  arm: 0.55, // hazard arm time, so droppers never trip their own trap
  life: 22, // hazards fade away after this long
  pileUses: 2, // a leaf pile trips two karts before scattering
  pileRadius: 30,
  dropRadius: 12,
  dropSpeed: 780,
  dropLife: 2.2,
  boxRadius: 36,
  boxRespawn: 5,
};

/** The field: six beetle karts, named after their shells. */
export const KART_NAMES = ['Scarlet', 'Emerald', 'Cobalt', 'Amber', 'Onyx', 'Ivory'];
export const KART_COLORS = ['#e0453a', '#2e9e5b', '#2f6fd0', '#e8a020', '#3a4048', '#efe6d0'];
export const KART_DARK = ['#8f231c', '#175532', '#1b3f80', '#96630c', '#1b1f24', '#9a917c'];

export const TRACK_NAMES = ['Clover Loop', 'Thistle Rush'];
export const TRACK_BLURBS = [
  'a gentle parade ring around the clover beds',
  'a long thorny gallop with one brambles cut',
];
