// Items: honeycomb item boxes on the road, and the four things a beetle can carry —
// a Water Droplet that flies forward and spins whoever it tags, a Leaf Pile dropped behind
// to trip chasers, a Honey Drop for an instant boost, and a Stone Wall that blocks the road
// until two karts have hammered it. Rolls are weighted by race position: the last beetle
// gets the chase items, the leader gets defence. Deterministic: every draw comes from the
// seeded RNG handed in by the race.

import { ITEM, ITEM_ODDS, HAZARD, KART } from './config.js';
import { spinKart } from './physics.js';

export const I_SPIN = 1; // the player got spun
export const I_BOOST = 2; // the player boosted
export const I_THROW = 4; // the player threw a droplet

const TAU = Math.PI * 2;

export function createItems(track, rng, fx) {
  const sink = fx || { emit() {} };
  const boxes = track.boxes.map((b) => ({
    x: b.x, y: b.y,
    active: true, respawn: 0,
    phase: rng.next() * TAU,
  }));
  const drops = [];
  const piles = [];
  const walls = [];
  let flip = 1; // alternates spin directions, deterministically

  /** Weighted roll for a kart in position `rank` (1 = leader). */
  function roll(rank) {
    const row = ITEM_ODDS[Math.max(0, Math.min(ITEM_ODDS.length - 1, (rank || 1) - 1))];
    return rng.weighted(row);
  }

  /** Spend the held item. Returns I_* flags for player-owned events. */
  function useItem(kart, karts) {
    if (kart.item < 0 || kart.itemCd > 0) return 0;
    const kind = kart.item;
    kart.item = -1;
    kart.itemCd = 0.5;
    let flags = 0;
    if (kind === ITEM.HONEY) {
      kart.boost = Math.max(kart.boost, 1.15);
      if (kart.isPlayer) {
        flags |= I_BOOST;
        sink.emit('boost', kart.x, kart.y);
      }
    } else if (kind === ITEM.DROP) {
      const dx = Math.cos(kart.phi);
      const dy = Math.sin(kart.phi);
      drops.push({
        x: kart.x + dx * 50, y: kart.y + dy * 50,
        vx: dx * HAZARD.dropSpeed, vy: dy * HAZARD.dropSpeed,
        active: true, life: HAZARD.dropLife, arm: 0.25, owner: kart,
        dir: flip,
      });
      flip = -flip;
      if (kart.isPlayer) {
        flags |= I_THROW;
        sink.emit('throw', kart.x, kart.y);
      }
    } else if (kind === ITEM.LEAF) {
      piles.push({
        x: kart.x - Math.cos(kart.phi) * 70, y: kart.y - Math.sin(kart.phi) * 70,
        active: true, uses: HAZARD.pileUses, arm: HAZARD.arm, life: HAZARD.life,
        owner: kart, dir: flip,
      });
      flip = -flip;
      sink.emit('place', kart.x, kart.y);
    } else if (kind === ITEM.WALL) {
      walls.push({
        x: kart.x - Math.cos(kart.phi) * 78, y: kart.y - Math.sin(kart.phi) * 78,
        angle: kart.phi + Math.PI / 2,
        hp: HAZARD.wallHits, active: true, arm: HAZARD.arm, life: HAZARD.life,
        owner: kart,
      });
      sink.emit('place', kart.x, kart.y);
    }
    return flags;
  }

  /** Advance every box, projectile and hazard. Returns I_* flags for player events. */
  function step(dt, karts) {
    let flags = 0;

    // ---- item boxes: spin away, hand out rolls, respawn after a beat
    for (const box of boxes) {
      box.phase += dt * 2.2;
      if (!box.active) {
        box.respawn -= dt;
        if (box.respawn <= 0) box.active = true;
        continue;
      }
      for (const k of karts) {
        if (k.item >= 0 || k.itemCd > 0) continue;
        const dx = k.x - box.x;
        const dy = k.y - box.y;
        if (dx * dx + dy * dy < HAZARD.boxRadius * HAZARD.boxRadius) {
          box.active = false;
          box.respawn = HAZARD.boxRespawn;
          k.item = roll(k.rank);
          k.itemCd = 0.6;
          if (k.isPlayer) sink.emit('pickup', k.x, k.y);
          break;
        }
      }
    }

    // ---- water droplets: fly straight, spin the first kart they catch, then burst
    for (const d of drops) {
      if (!d.active) continue;
      d.life -= dt;
      d.arm -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.life <= 0) {
        d.active = false;
        continue;
      }
      for (const k of karts) {
        if (k === d.owner && d.arm > 0) continue;
        const dx = k.x - d.x;
        const dy = k.y - d.y;
        const r = HAZARD.dropRadius + KART.radius;
        if (dx * dx + dy * dy < r * r) {
          d.active = false;
          if (spinKart(k, d.dir) && k.isPlayer) flags |= I_SPIN;
          sink.emit('spin', k.x, k.y);
          break;
        }
      }
    }

    // ---- leaf piles: sit on the road, trip up to two karts that roll over them
    for (const p of piles) {
      if (!p.active) continue;
      p.arm -= dt;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.arm > 0) continue;
      for (const k of karts) {
        if (k.spin > 0 || k.immunity > 0) continue;
        const dx = k.x - p.x;
        const dy = k.y - p.y;
        if (dx * dx + dy * dy < HAZARD.pileRadius * HAZARD.pileRadius) {
          if (spinKart(k, p.dir)) {
            p.uses -= 1;
            if (p.uses <= 0) p.active = false;
            if (k.isPlayer) flags |= I_SPIN;
            sink.emit('spin', k.x, k.y);
          }
          break;
        }
      }
    }

    // ---- stone walls: block the road, crack after two solid hits
    for (const w of walls) {
      if (!w.active) continue;
      w.arm -= dt;
      w.life -= dt;
      if (w.life <= 0) {
        w.active = false;
        continue;
      }
      if (w.arm > 0) continue;
      const ax = Math.cos(w.angle);
      const ay = Math.sin(w.angle);
      for (const k of karts) {
        const rx = k.x - w.x;
        const ry = k.y - w.y;
        const along = Math.max(-1, Math.min(1, (rx * ax + ry * ay) / HAZARD.wallHalf));
        const cx = w.x + ax * along * HAZARD.wallHalf;
        const cy = w.y + ay * along * HAZARD.wallHalf;
        const dx = k.x - cx;
        const dy = k.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= HAZARD.wallRadius * HAZARD.wallRadius) continue;
        const d = Math.sqrt(d2) || 1;
        const nx = dx / d;
        const ny = dy / d;
        k.x = cx + nx * HAZARD.wallRadius; // always resolve the overlap
        k.y = cy + ny * HAZARD.wallRadius;
        const vx = Math.cos(k.phi) * k.s;
        const vy = Math.sin(k.phi) * k.s;
        const into = -(vx * nx + vy * ny);
        if (into > 60) {
          k.s *= 0.25;
          if (k.wallHitCd <= 0) {
            k.wallHitCd = HAZARD.wallCd;
            w.hp -= 1;
            sink.emit('thud', k.x, k.y);
            if (w.hp <= 0) {
              w.active = false;
              sink.emit('break', w.x, w.y);
              break;
            }
          }
        } else if (k.s > 0) {
          k.s = 0; // resting against the stones
        }
      }
    }

    return flags;
  }

  return { boxes, drops, piles, walls, roll, useItem, step };
}
