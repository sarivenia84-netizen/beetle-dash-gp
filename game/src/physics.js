// Kart physics: acceleration, surfaces, steering, drifting with mini-turbos, spin-outs and
// kart-against-kart shoving. Everything here is deterministic and canvas-free — the rule
// tests drive it directly in plain Node.

import { KART, TRACK } from './config.js';
import { nearestSample, arcNear, angDiff } from './track.js';

const TAU = Math.PI * 2;

export const SURFACE_ROAD = 0;
export const SURFACE_DIRT = 1;
export const SURFACE_GRASS = 2;

const STEER_FULL_SPEED = 260; // speed at which steering reaches full lock

/** A beetle kart, fresh out of the paddock. */
export function createKart(i, isPlayer) {
  return {
    id: i,
    isPlayer: !!isPlayer,
    x: 0, y: 0,
    heading: 0, // where the nose points
    phi: 0, // where the velocity actually goes (they diverge in a drift)
    s: 0, // signed speed along phi
    iM: 0, // nearest-sample hint on the current path
    arcM: 0, prevArcM: 0, // arc along the road (prev = last step's)
    arcS: 0, prevArcS: 0, // arc along the dirt cut
    pathId: 0, // 0 = road, 1 = dirt cut
    surface: SURFACE_ROAD,
    nearDist2: 0,
    drift: false, driftDir: 1, driftCharge: 0,
    boost: 0,
    boostPow: 0, // how strong the granted boost burns (drives the flame's size — visual only)
    spin: 0, spinDir: 1, immunity: 0,
    wallHitCd: 0,
    item: -1, itemCd: 0,
    holdT: 0, lastItem: -2, // the autopilot's item-hold timing (drawn from the race RNG)
    nextCp: 0, lapsDone: 0, lapBase: 0,
    lapStart: 0, lapTimes: [], bestLap: 0,
    finishTime: 0, finished: false,
    rank: i + 1, total: 0,
    pace: 1, // AI pace factor (1 for humans)
    dist: 0, // odometer, for leg animation
    name: '', color: '', dark: '',
  };
}

/** Line the field up on the starting grid: two columns of three, just behind the line. */
export function gridKarts(karts, track) {
  for (let i = 0; i < karts.length && i < track.grid.length; i += 1) {
    const k = karts[i];
    const slot = track.grid[i];
    k.x = slot.x;
    k.y = slot.y;
    k.heading = slot.heading;
    k.phi = slot.heading;
    k.s = 0;
    k.pathId = 0;
    k.iM = nearestSample(track, 0, k.x, k.y, -1, 0);
    k.arcM = k.iM * TRACK.spacing;
    k.prevArcM = k.arcM;
    k.surface = SURFACE_ROAD;
  }
}

/** One rotation, brief loss of control, then a grace period. Returns false if the kart is
 * already spinning or still shaking off the last one. */
export function spinKart(kart, dir) {
  if (kart.spin > 0 || kart.immunity > 0) return false;
  kart.spin = KART.spinTime;
  kart.spinDir = dir >= 0 ? 1 : -1;
  kart.immunity = KART.spinTime + KART.spinGrace;
  kart.drift = false;
  kart.driftCharge = 0;
  kart.boost = 0;
  kart.boostPow = 0;
  return true;
}

/** Which surface a point sits on: road, the dirt cut, or the lawn. */
export function surfaceAt(track, pathId, x, y, nearDist2) {
  if (pathId === 0) {
    if (nearDist2 <= TRACK.halfWidth * TRACK.halfWidth) return SURFACE_ROAD;
    const j = nearestSample(track, 1, x, y, -1, 0);
    const q = track.short.pts[j];
    const dx = x - q.x;
    const dy = y - q.y;
    if (dx * dx + dy * dy <= TRACK.shortcutHalf * TRACK.shortcutHalf) return SURFACE_DIRT;
    return SURFACE_GRASS;
  }
  if (nearDist2 <= TRACK.shortcutHalf * TRACK.shortcutHalf) return SURFACE_DIRT;
  const j = nearestSample(track, 0, x, y, -1, 0);
  const q = track.pts[j];
  const dx = x - q.x;
  const dy = y - q.y;
  if (dx * dx + dy * dy <= TRACK.halfWidth * TRACK.halfWidth) return SURFACE_ROAD;
  return SURFACE_GRASS;
}

/** Advance one kart by dt under the given input {throttle, brake, steer, drift}.
 * Returns { turbo } when a mini-turbo fired on a drift release this step. */
export function stepKart(kart, dt, input, track) {
  const ctl = input || { throttle: 0, brake: 0, steer: 0, drift: false };
  let turbo = false;

  kart.immunity = Math.max(0, kart.immunity - dt);
  kart.wallHitCd = Math.max(0, kart.wallHitCd - dt);
  kart.itemCd = Math.max(0, kart.itemCd - dt);
  kart.boost = Math.max(0, kart.boost - dt);
  if (kart.boost <= 0) kart.boostPow = 0;

  if (kart.spin > 0) {
    // out of control: one full rotation, sliding to a crawl
    kart.spin = Math.max(0, kart.spin - dt);
    kart.heading += kart.spinDir * (TAU / KART.spinTime) * dt;
    kart.s = Math.max(0, kart.s - 380 * dt);
  } else {
    // ---- drifting: hold the drift key in a turn, charge builds, release fires a turbo
    const wantDrift = !!ctl.drift && Math.abs(ctl.steer) > 0.2 && kart.s > KART.driftMinSpeed;
    if (wantDrift && !kart.drift) {
      kart.drift = true;
      kart.driftDir = ctl.steer >= 0 ? 1 : -1;
    } else if (!wantDrift && kart.drift) {
      if (kart.driftCharge >= KART.turbo1) {
        const full = kart.driftCharge >= KART.turbo2;
        kart.boost = Math.max(kart.boost, full ? KART.boostT2 : KART.boostT1);
        kart.boostPow = full ? 1 : 0.5; // flame strength only — the boost timer is unchanged
        turbo = true;
      }
      kart.drift = false;
      kart.driftCharge = 0;
    }
    if (kart.drift) {
      if (kart.s < KART.driftMinSpeed) {
        kart.drift = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge += dt * (KART.chargeRate + KART.chargeSteer * Math.abs(ctl.steer));
      }
    }

    // ---- surface and speed
    const sf = kart.surface === SURFACE_GRASS ? KART.grassSpeed
      : kart.surface === SURFACE_DIRT ? KART.dirtSpeed : 1;
    let target = KART.topSpeed * (kart.pace || 1) * sf;
    let accel = KART.accel;
    if (kart.boost > 0) {
      target = KART.topSpeed * KART.boostSpeed * (kart.pace || 1);
      accel = KART.boostAccel;
    }
    if (ctl.throttle > 0) {
      if (kart.s > target) {
        const over = kart.surface === SURFACE_GRASS ? KART.grassDecel
          : kart.surface === SURFACE_DIRT ? KART.dirtDecel : KART.coastDecel * 1.4;
        kart.s = Math.max(target, kart.s - over * dt);
      } else {
        kart.s = Math.min(target, kart.s + accel * dt);
      }
    } else if (ctl.brake > 0) {
      kart.s = Math.max(-KART.reverseSpeed, kart.s - KART.brakeDecel * dt);
    } else {
      kart.s = kart.s > 0
        ? Math.max(0, kart.s - KART.coastDecel * dt)
        : Math.min(0, kart.s + KART.coastDecel * dt);
    }

    // ---- steering, scaled to speed; the tail slides while drifting
    const lock = Math.min(1, Math.abs(kart.s) / STEER_FULL_SPEED);
    const dirSign = kart.s < 0 ? -1 : 1;
    let turn;
    if (kart.drift) {
      turn = KART.turnRate * KART.driftTurn * kart.driftDir * (0.55 + 0.45 * Math.abs(ctl.steer));
    } else {
      turn = KART.turnRate * ctl.steer;
    }
    kart.heading += turn * lock * dirSign * dt;
    const grip = kart.drift ? KART.driftGrip : KART.grip;
    kart.phi += angDiff(kart.phi, kart.heading) * Math.min(1, grip * dt);
  }

  // ---- integrate
  kart.x += Math.cos(kart.phi) * kart.s * dt;
  kart.y += Math.sin(kart.phi) * kart.s * dt;
  kart.dist += Math.abs(kart.s) * dt;

  // ---- track the path
  kart.iM = nearestSample(track, kart.pathId, kart.x, kart.y, kart.iM, 30);
  const near = arcNear(track, kart.pathId, kart.iM, kart.x, kart.y);
  kart.nearDist2 = near.dist2;
  if (kart.pathId === 0) {
    kart.prevArcM = kart.arcM;
    kart.arcM = near.arc;
  } else {
    kart.prevArcS = kart.arcS;
    kart.arcS = near.arc;
  }
  kart.surface = surfaceAt(track, kart.pathId, kart.x, kart.y, near.dist2);

  return { turbo };
}

/** Push overlapping karts apart and dampen the bump a touch. */
export function collideKarts(karts) {
  const minD = KART.radius * 2;
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (minD - d) / 2 + 0.5;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      a.s *= 0.985;
      b.s *= 0.985;
    }
  }
}
