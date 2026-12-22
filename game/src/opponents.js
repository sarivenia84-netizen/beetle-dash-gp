// The five rival beetle drivers: pure-pursuit steering along the road ahead, braking for bends by
// reading the road's curvature, rubber-banding toward the player, a little per-driver skill,
// occasional runs down the dirt shortcut and simple item play. Controls are written into each
// kart's own scratch object; nothing is allocated per step.
import { KART, ITEM } from './config.js';
import { pointAt, curvatureAhead, angDiff } from './track.js';

/** Lateral acceleration a rival is willing to carry through a bend, px/s². */
const CORNER_GRIP = 950;

const aim = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };

export function assignSkills(karts, random) {
  for (let i = 1; i < karts.length; i += 1) karts[i].skill = 0.96 + random() * 0.07;
}

/** Would this rival spend its held item right now? */
function wantsToUse(kart, ctx) {
  const item = kart.item;
  if (item === ITEM.HONEY) return true;
  const karts = ctx.karts;
  if (item === ITEM.DROP) {
    for (let i = 0; i < karts.length; i += 1) {
      const other = karts[i];
      if (other === kart) continue;
      const gap = other.total - kart.total;
      if (gap > 80 && gap < 750) {
        const angle = Math.atan2(other.y - kart.y, other.x - kart.x);
        if (Math.abs(angDiff(kart.heading, angle)) < 0.38) return true;
      }
    }
    return false;
  }
  // Leaf pile or stone wall: drop them when someone is breathing down our neck.
  for (let i = 0; i < karts.length; i += 1) {
    const other = karts[i];
    if (other === kart) continue;
    const gap = kart.total - other.total;
    if (gap > 10 && gap < 300) return true;
  }
  return false;
}

/**
 * Decide one step of driving for a rival. Rubber-banding keeps the race close: karts well behind
 * the player get a speed allowance, karts well ahead lose a little.
 */
export function think(kart, dt, ctx) {
  const track = ctx.track;
  const ctl = kart.ctl;
  ctl.wantItem = false;

  const gap = ctx.player.total - kart.total;
  kart.aiSpeedMult = kart.skill * 0.897 * Math.max(0.88, Math.min(1.12, 1 + gap * 0.00022));

  const onShort = kart.pathId === 1;
  const arc = onShort ? kart.arcS : kart.arcM;

  // Plan a run down the dirt once a lap: some drivers like the gamble, some never take it.
  if (!onShort && kart.planLap !== kart.lapBase && kart.lapBase >= 1
    && kart.arcM > track.short.fromArc - 900 && kart.arcM < track.short.fromArc - 320) {
    kart.planLap = kart.lapBase;
    kart.planShortcut = ctx.random() < 0.3 + kart.skill * 0.35;
  }

  let aimPath = kart.pathId;
  let aimArc;
  if (!onShort && kart.planShortcut && kart.arcM > track.short.fromArc - 240 && kart.arcM < track.short.fromArc) {
    aimPath = 1;
    aimArc = 30;
  } else if (onShort && kart.arcS > track.short.length - 180) {
    aimPath = 0;
    aimArc = track.short.toArc + 70;
  } else {
    aimArc = arc + 130 + kart.s * 0.32;
  }
  pointAt(track, aimPath, aimArc, aim);
  const curv = curvatureAhead(track, kart.pathId, arc + 40, 240);
  const bias = Math.max(-0.6, Math.min(0.6, -curv * 700)) * (aim.w - 26) * 0.4;
  const want = Math.atan2(aim.y + aim.ny * bias - kart.y, aim.x + aim.nx * bias - kart.x);
  ctl.steer = Math.max(-1, Math.min(1, angDiff(kart.heading, want) * 2.6));

  const bend = curvatureAhead(track, kart.pathId, arc + 60, 280);
  const vmax = Math.sqrt(CORNER_GRIP / Math.max(Math.abs(bend), 1e-5));
  const target = Math.min(KART.topSpeed, vmax) * kart.aiSpeedMult;
  ctl.throttle = kart.s < target ? 1 : 0;
  ctl.brake = kart.s > target + 70 ? 1 : 0;
  ctl.drift = false;

  // Beaten by a hedge or a wall? Reverse out for a moment, then try again.
  if (Math.abs(kart.s) < 30 && ctl.throttle > 0) kart.stuckT += dt;
  else kart.stuckT = 0;
  if (kart.revT > 0) {
    kart.revT -= dt;
    ctl.throttle = 0;
    ctl.brake = 1;
    ctl.steer = -ctl.steer;
  } else if (kart.stuckT > 1.4) {
    kart.revT = 0.9;
  }

  // Item play: a decision every couple of seconds, or once the item has sat around too long.
  if (kart.item >= 0) {
    kart.holdT += dt;
    kart.useTimer -= dt;
    if (kart.useTimer <= 0 || kart.holdT > 7) {
      if (wantsToUse(kart, ctx)) ctl.wantItem = true;
      kart.useTimer = 1.6 + ctx.random() * 3.0;
    }
  } else {
    kart.holdT = 0;
  }
}
