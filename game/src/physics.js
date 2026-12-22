// Kart motion: acceleration and braking, steering scaled to speed, drifting with a chargeable
// mini-turbo, surface grip (road, grass, the dirt shortcut), spin-outs that turn the kart exactly
// once, kart-against-kart pushes and the garden's hedge boundary. Pure simulation: numbers in,
// numbers out, nothing allocated after the grid is set.
import { KART, WORLD, GRID, TRACK } from './config.js';
import { nearestSample, arcNear, angDiff } from './track.js';

export const SURFACE_ROAD = 0;
export const SURFACE_GRASS = 1;
export const SURFACE_DIRT = 2;

export function createKart(teamIndex, isPlayer) {
  const team = teamIndex; // TEAMS lookup stays with the renderer; the sim only needs the index
  return {
    index: teamIndex,
    team,
    isPlayer,
    x: 0, y: 0, heading: 0, phi: 0, s: 0,
    drift: false, driftDir: 1, driftCharge: 0, hop: 0,
    boost: 0,
    spin: 0, spinDir: 1, immunity: 0,
    item: -1, itemCd: 0, wallHitCd: 0,
    pathId: 0, iM: -1, iS: 0, arcM: 0, arcS: 0, dist2: 0, roadW: TRACK_HALF,
    surface: SURFACE_ROAD,
    lapBase: 0, total: 0, prevArcM: 0,
    nextCp: 0, lapsDone: 0, lapStart: 0, lastLap: -1, bestLap: -1,
    finished: false, finishTime: -1, rank: teamIndex + 1,
    skill: 1, aiSpeedMult: 1, holdT: 0, useTimer: 2, revT: 0, stuckT: 0,
    planShortcut: false, planLap: -1,
    ctl: { throttle: 0, brake: 0, steer: 0, drift: false, wantItem: false },
  };
}

const TRACK_HALF = 76;

function approachAngle(cur, target, maxDelta) {
  const d = angDiff(cur, target);
  const step = Math.max(-maxDelta, Math.min(maxDelta, d));
  return cur + step;
}

/** Place every kart on its starting-grid slot (rivals at the front, the player's kart last). */
export function gridKarts(karts, track) {
  for (let i = 0; i < karts.length; i += 1) {
    const kart = karts[i];
    const slot = kart.isPlayer ? 5 : i - 1;
    const g = track.grid[slot];
    kart.x = g.x;
    kart.y = g.y;
    kart.heading = g.heading;
    kart.phi = g.heading;
    kart.s = 0;
    kart.drift = false;
    kart.driftCharge = 0;
    kart.hop = 0;
    kart.boost = 0;
    kart.spin = 0;
    kart.immunity = 0;
    kart.item = -1;
    kart.itemCd = 0;
    kart.wallHitCd = 0;
    kart.pathId = 0;
    kart.iM = nearestSample(track, 0, kart.x, kart.y, -1, 0);
    kart.iS = 0;
    kart.arcM = track.length - GRID.back - (slot >> 1) * GRID.rowGap;
    kart.arcS = 0;
    kart.dist2 = 0;
    kart.surface = SURFACE_ROAD;
    kart.lapBase = 0;
    kart.prevArcM = kart.arcM;
    kart.total = kart.arcM;
    kart.nextCp = 0;
    kart.lapsDone = 0;
    kart.lapStart = 0;
    kart.lastLap = -1;
    kart.bestLap = -1;
    kart.finished = false;
    kart.finishTime = -1;
    kart.rank = slot + 1;
    kart.aiSpeedMult = 1;
    kart.stuckT = 0;
    kart.planShortcut = false;
    kart.planLap = -1;
  }
}

function surfaceAt(track, kart) {
  if (kart.pathId === 1) {
    const near = arcNear(track, 1, kart.iS, kart.x, kart.y);
    kart.arcS = near.arc;
    kart.dist2 = near.dist2;
    return near.dist2 <= (TRACK.shortcutHalf + 6) * (TRACK.shortcutHalf + 6)
      ? SURFACE_DIRT : SURFACE_GRASS;
  }
  return kart.dist2 <= (kart.roadW + 6) * (kart.roadW + 6) ? SURFACE_ROAD : SURFACE_GRASS;
}

/**
 * One fixed step of motion for one kart. `ctl` is {throttle, brake, steer, drift}; while spinning
 * the kart ignores it. Path, arc and surface are refreshed at the end, ready for the next step.
 */
export function stepKart(kart, dt, ctl, track) {
  const spinning = kart.spin > 0;
  const steer = spinning ? 0 : Math.max(-1, Math.min(1, ctl.steer));

  // Drift: start it with the drift key held while turning at speed; release it to bank the charge.
  if (!spinning) {
    if (!kart.drift && ctl.drift && kart.s > KART.driftMinSpeed && Math.abs(steer) > 0.25) {
      kart.drift = true;
      kart.driftDir = steer > 0 ? 1 : -1;
      kart.driftCharge = 0;
      kart.hop = 0.16;
    }
    if (kart.drift) {
      const counter = steer !== 0 && (steer > 0 ? 1 : -1) !== kart.driftDir && Math.abs(steer) > 0.9;
      if (!ctl.drift || kart.s < KART.driftAbort || counter) {
        if (kart.driftCharge >= KART.boostTiers[0] && kart.s >= KART.driftAbort) {
          const tier = kart.driftCharge >= KART.boostTiers[1] ? 2 : 1;
          kart.boost = Math.max(kart.boost, KART.boostTimes[tier]);
        }
        kart.drift = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge = Math.min(1, kart.driftCharge + dt * (0.6 + 0.4 * Math.abs(steer)));
      }
    }
  }

  // Steering, scaled to speed: nothing at rest, full lock by steerFull, a shade steadier flat out.
  const speed = Math.abs(kart.s);
  const agility = Math.min(1, speed / KART.steerFull) * (1.08 - 0.32 * Math.min(1, speed / KART.topSpeed));
  const rate = kart.drift
    ? (kart.driftDir * 0.85 + steer * 0.45) * KART.steerMax * KART.driftSteer * Math.max(agility, 0.55)
    : steer * KART.steerMax * agility;
  kart.heading += rate * dt;

  // Longitudinal: surface caps the top speed, a boost lifts it again.
  if (kart.boost > 0) kart.boost = Math.max(0, kart.boost - dt);
  const boosting = kart.boost > 0;
  const surfMult = kart.surface === SURFACE_ROAD ? 1
    : kart.surface === SURFACE_DIRT ? KART.dirtSpeed : KART.grassSpeed;
  let top = KART.topSpeed * surfMult * kart.aiSpeedMult;
  if (boosting) top = Math.max(top, KART.topSpeed * KART.boostMult * surfMult);
  if (spinning) {
    kart.s = Math.max(60, kart.s - KART.drag * 2.2 * dt);
  } else if (ctl.brake > 0) {
    kart.s = Math.max(-KART.reverseSpeed, kart.s - KART.brake * dt);
  } else if (ctl.throttle > 0) {
    kart.s += KART.accel * (boosting ? 1.7 : 1) * dt;
    if (kart.s > top) kart.s = Math.max(top, kart.s - 320 * dt);
  } else {
    const drop = KART.drag * (kart.surface === SURFACE_GRASS ? 1.8 : 1) * dt;
    kart.s = kart.s > 0 ? Math.max(0, kart.s - drop) : Math.min(0, kart.s + drop);
  }

  // The velocity direction chases the nose; while drifting it lags behind, and the tail slides.
  if (!spinning) {
    kart.phi = approachAngle(kart.phi, kart.heading, (kart.drift ? KART.driftGrip : KART.grip) * dt);
  }
  if (kart.hop > 0) kart.hop -= dt;
  if (kart.spin > 0) kart.spin = Math.max(0, kart.spin - dt);
  if (kart.immunity > 0) kart.immunity -= dt;
  if (kart.itemCd > 0) kart.itemCd -= dt;
  if (kart.wallHitCd > 0) kart.wallHitCd -= dt;

  kart.x += Math.cos(kart.phi) * kart.s * dt;
  kart.y += Math.sin(kart.phi) * kart.s * dt;

  // The hedge around the garden: clamp and lose the velocity that pushed into it.
  const m = WORLD.inset + KART.radius + 10;
  let vx = Math.cos(kart.phi) * kart.s;
  let vy = Math.sin(kart.phi) * kart.s;
  let edge = false;
  if (kart.x < m) { kart.x = m; if (vx < 0) { vx = 0; edge = true; } }
  if (kart.x > WORLD.width - m) { kart.x = WORLD.width - m; if (vx > 0) { vx = 0; edge = true; } }
  if (kart.y < m) { kart.y = m; if (vy < 0) { vy = 0; edge = true; } }
  if (kart.y > WORLD.height - m) { kart.y = WORLD.height - m; if (vy > 0) { vy = 0; edge = true; } }
  if (edge) {
    kart.s = Math.hypot(vx, vy);
    if (kart.s > 4) kart.phi = Math.atan2(vy, vx);
  }

  // Where on the track is this kart? Track the nearest road sample (and the dirt when it is near).
  kart.iM = nearestSample(track, 0, kart.x, kart.y, kart.iM, 30);
  let nearM = arcNear(track, 0, kart.iM, kart.x, kart.y);
  if (nearM.dist2 > 40000) { // a stale hint after a big push: look properly
    kart.iM = nearestSample(track, 0, kart.x, kart.y, -1, 0);
    nearM = arcNear(track, 0, kart.iM, kart.x, kart.y);
  }
  kart.arcM = nearM.arc;
  let distM2 = nearM.dist2;
  let distS2 = Infinity;
  if (kart.x > track.short.bbox.minX && kart.x < track.short.bbox.maxX
    && kart.y > track.short.bbox.minY && kart.y < track.short.bbox.maxY) {
    kart.iS = nearestSample(track, 1, kart.x, kart.y, kart.iS, 30);
    let nearS = arcNear(track, 1, kart.iS, kart.x, kart.y);
    if (nearS.dist2 > 62500) { // a stale hint after teleporting in: look properly
      kart.iS = nearestSample(track, 1, kart.x, kart.y, -1, 0);
      nearS = arcNear(track, 1, kart.iS, kart.x, kart.y);
    }
    kart.arcS = nearS.arc;
    distS2 = nearS.dist2;
  }

  // Road or dirt, with a little hysteresis so karts do not flicker between the two at a junction.
  if (kart.pathId === 0) {
    if (distS2 < distM2 - 120) kart.pathId = 1;
  } else if (distM2 < distS2 - 120) {
    kart.pathId = 0;
  }
  kart.roadW = nearM.w;
  kart.dist2 = kart.pathId === 0 ? distM2 : distS2;
  kart.surface = surfaceAt(track, kart);
  kart.total = kart.lapBase * track.length + (kart.pathId === 0 ? kart.arcM : track.short.fromArc + kart.arcS);
}

/** Push overlapping karts apart and swap a little of their approach speed along the bump line. */
export function collideKarts(karts) {
  const min = KART.radius * 2;
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const vax = Math.cos(a.phi) * a.s;
      const vay = Math.sin(a.phi) * a.s;
      const vbx = Math.cos(b.phi) * b.s;
      const vby = Math.sin(b.phi) * b.s;
      const closing = (vax - vbx) * nx + (vay - vby) * ny;
      if (closing > 0) {
        const imp = closing * 0.6;
        a.s = Math.hypot(vax - nx * imp, vay - ny * imp);
        a.phi = a.s > 4 ? Math.atan2(vay - ny * imp, vax - nx * imp) : a.phi;
        b.s = Math.hypot(vbx + nx * imp, vby + ny * imp);
        b.phi = b.s > 4 ? Math.atan2(vby + ny * imp, vbx + nx * imp) : b.phi;
      }
    }
  }
}

/** A spin-out: exactly one full rotation, controls dead until it ends, then a grace period. */
export function spinKart(kart, dir) {
  if (kart.spin > 0 || kart.immunity > 0) return false;
  kart.spin = KART.spinTime;
  kart.spinDir = dir >= 0 ? 1 : -1;
  kart.immunity = KART.spinTime + KART.spinRecover;
  kart.drift = false;
  kart.driftCharge = 0;
  return true;
}
