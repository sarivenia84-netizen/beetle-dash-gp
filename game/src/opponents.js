// The five rival beetle drivers, and the autopilot that steers the player's kart for the
// deterministic screenshot scenes (and takes over once a kart has finished its laps).
// Pure pursuit down the path ahead, braking for bends read from the centreline's curvature,
// drifting the sweeping ones, rubber-banding against the player's progress, and simple item
// play when a rival wants to spend what it's holding.

import { KART, ITEM } from './config.js';
import { pointAt, curvatureAhead, angDiff } from './track.js';

const CORNER_V = 680; // corner-speed constant: v = sqrt(CORNER_V / curvature)
const aim = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };

/** Rubber-banded pace for a rival: chase when behind, ease off when ahead — but never
 * faster than the autopilot's own cruise, so a staged race still has a fair winner.
 * `kart.quirk` is a tiny per-race offset the race draws from its seeded RNG. */
function bandPace(kart, state) {
  const gap = state.player.total - kart.total;
  const pull = gap > 0 ? Math.min(0.09, gap / 9000) : -Math.min(0.1, (-gap) / 7000);
  return Math.max(0.84, Math.min(0.965, 0.9 + pull + (kart.quirk || 0)));
}

/** Shared driving brain: steer at a lookahead point, brake for bends, drift the sweepers. */
function drive(kart, state, brave) {
  const track = state.track;
  const arc = kart.pathId === 0 ? kart.arcM : kart.arcS;
  const look = 120 + kart.s * 0.33;
  pointAt(track, kart.pathId, arc + look, aim);
  const want = Math.atan2(aim.y - kart.y, aim.x - kart.x);
  const steer = Math.max(-1, Math.min(1, angDiff(kart.heading, want) * 2.6));
  const bend = curvatureAhead(track, kart.pathId, arc + 40, 300);
  const corner = Math.sqrt(CORNER_V / Math.max(bend, 1e-6));
  const limit = kart.pathId === 1 ? KART.topSpeed * KART.dirtSpeed : KART.topSpeed;
  const target = Math.min(limit * kart.pace, corner * (brave ? 1.06 : 1));
  return {
    throttle: kart.s < target ? 1 : 0,
    brake: kart.s > target + 60 ? 1 : 0,
    steer,
    drift: Math.abs(bend) > 1 / 340 && kart.s > 400 && Math.abs(steer) > 0.3,
    use: false,
  };
}

/** The player's kart, driven by the garden's own gremlin pilot. The pilot glugs honey
 * after a per-pickup hold delay drawn from the race's RNG — so staged races differ per
 * seed — and keeps anything spicier as a souvenir. */
export function pilotControls(kart, state) {
  kart.pace = 0.99;
  if (kart.item !== kart.lastItem) {
    kart.lastItem = kart.item;
    kart.holdT = Math.round((1.2 + (state.rng ? state.rng.next() * 2.4 : 1.2)) * 60);
  }
  const use = kart.item === ITEM.HONEY && kart.holdT <= 0;
  kart.holdT -= 1;
  const ctl = drive(kart, state, true);
  ctl.use = use;
  return ctl;
}

/** A rival kart: rubber-banded pace plus the same driving brain. */
export function rivalControls(kart, state) {
  kart.pace = bandPace(kart, state);
  return drive(kart, state, false);
}

/** Would this rival spend its held item right now? (Only consulted in real races; the
 * staged screenshot scenes keep their items as souvenirs.) */
export function wantsItem(kart, state) {
  const karts = state.karts;
  if (kart.item === ITEM.HONEY) return true;
  if (kart.item === ITEM.DROP) {
    for (const other of karts) {
      if (other === kart) continue;
      const gap = other.total - kart.total;
      if (gap > 60 && gap < 800) {
        const angle = Math.atan2(other.y - kart.y, other.x - kart.x);
        if (Math.abs(angDiff(kart.heading, angle)) < 0.45) return true;
      }
    }
    return false;
  }
  // leaf piles and stone walls: drop them when someone is breathing down our neck
  for (const other of karts) {
    if (other === kart) continue;
    const gap = kart.total - other.total;
    if (gap > 10 && gap < 450) return true;
  }
  return false;
}
