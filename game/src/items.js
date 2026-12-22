// Items: the spinning honeycomb boxes on the road, the four things a kart can carry (Leaf Pile,
// Water Droplet, Honey Drop, Stone Wall), their projectiles and hazards, and the position-weighted
// item roll — the back of the race gets the chase items, the front gets the defensive ones.
// step() advances everything and returns flags for the sounds and sprites the player cares about.
// All pools are allocated once; nothing here allocates during a race.
import { BOX, DROP, HAZARD, ITEM, ITEM_ODDS, KART, WORLD } from './config.js';
import { spinKart } from './physics.js';

export const I_PICKUP = 1;
export const I_BOOST = 2;
export const I_SPIN = 4;
export const I_WALL = 8;
export const I_BREAK = 16;
export const I_SPLASH = 32;
export const I_THROW = 64;

const DROPS = 24;
const PILES = 16;
const WALLS = 12;

export function createItems(track, random, fx) {
  const boxes = [];
  for (const b of track.boxes) boxes.push({ x: b.x, y: b.y, active: true, respawn: 0, phase: random() * 6.28 });
  const drops = [];
  const piles = [];
  const walls = [];
  for (let i = 0; i < DROPS; i += 1) drops.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, owner: null, grace: 0, life: 0 });
  for (let i = 0; i < PILES; i += 1) piles.push({ active: false, x: 0, y: 0, owner: null, arm: 0, life: 0, age: 0, uses: 0, rot: 0 });
  for (let i = 0; i < WALLS; i += 1) walls.push({ active: false, x: 0, y: 0, angle: 0, owner: null, hp: 0, life: 0, arm: 0 });

  function free(list) {
    for (let i = 0; i < list.length; i += 1) if (!list[i].active) return list[i];
    return null;
  }

  function roll(rank) {
    const odds = ITEM_ODDS[Math.max(0, Math.min(ITEM_ODDS.length - 1, rank - 1))];
    let r = random();
    for (let i = 0; i < odds.length; i += 1) {
      r -= odds[i];
      if (r < 0) return i;
    }
    return ITEM.HONEY;
  }

  /** Spend the kart's held item; returns sound flags when the player was involved. */
  function useItem(kart, karts) {
    if (kart.item < 0 || kart.itemCd > 0) return 0;
    const item = kart.item;
    kart.item = -1;
    kart.itemCd = 0.35;
    const dirX = Math.cos(kart.phi);
    const dirY = Math.sin(kart.phi);

    if (item === ITEM.HONEY) {
      kart.boost = Math.max(kart.boost, KART.itemBoostTime);
      for (let i = 0; i < 7; i += 1) {
        const spread = (i - 3) * 0.22;
        fx.emit(7, kart.x - dirX * 16, kart.y - dirY * 16,
          (-dirX + Math.cos(kart.phi + spread) * 0.3) * 150, (-dirY + Math.sin(kart.phi + spread) * 0.3) * 150, 0.32, 9);
      }
      return kart.isPlayer ? I_BOOST : 0;
    }
    if (item === ITEM.DROP) {
      const drop = free(drops);
      if (drop) {
        drop.active = true;
        drop.x = kart.x + dirX * (KART.radius + DROP.lead);
        drop.y = kart.y + dirY * (KART.radius + DROP.lead);
        const speed = DROP.speed + Math.max(0, kart.s) * 0.45;
        drop.vx = dirX * speed;
        drop.vy = dirY * speed;
        drop.owner = kart;
        drop.grace = DROP.ownGrace;
        drop.life = DROP.life;
      }
      return kart.isPlayer ? I_THROW : 0;
    }
    if (item === ITEM.LEAF) {
      const pile = free(piles);
      if (pile) {
        pile.active = true;
        pile.x = kart.x - dirX * (HAZARD.dropBehind + KART.radius);
        pile.y = kart.y - dirY * (HAZARD.dropBehind + KART.radius);
        pile.owner = kart;
        pile.arm = HAZARD.armTime;
        pile.life = HAZARD.pileLife;
        pile.age = 0;
        pile.uses = HAZARD.pileUses;
        pile.rot = random() * Math.PI * 2;
      }
      return 0;
    }
    const wall = free(walls);
    if (wall) {
      wall.active = true;
      wall.x = kart.x - dirX * (HAZARD.dropBehind + 22);
      wall.y = kart.y - dirY * (HAZARD.dropBehind + 22);
      wall.angle = kart.heading + Math.PI / 2;
      wall.owner = kart;
      wall.hp = HAZARD.wallHits;
      wall.life = HAZARD.wallLife;
      wall.arm = 0.4;
    }
    return 0;
  }

  function step(dt, karts) {
    let flags = 0;

    // Item boxes: spin, respawn, hand out rolls to karts that drive through.
    for (let bi = 0; bi < boxes.length; bi += 1) {
      const box = boxes[bi];
      if (!box.active) {
        box.respawn -= dt;
        if (box.respawn <= 0) box.active = true;
        continue;
      }
      box.phase += dt * 3.1;
      const reach = (BOX.radius + KART.radius) * (BOX.radius + KART.radius);
      for (let ki = 0; ki < karts.length; ki += 1) {
        const kart = karts[ki];
        if (kart.item >= 0 || kart.itemCd > 0) continue;
        const dx = kart.x - box.x;
        const dy = kart.y - box.y;
        if (dx * dx + dy * dy < reach) {
          box.active = false;
          box.respawn = BOX.respawn;
          kart.item = roll(kart.rank);
          kart.itemCd = 0.5;
          for (let s = 0; s < 5; s += 1) {
            fx.emit(9, box.x, box.y, Math.cos(box.phase + s) * 120, Math.sin(box.phase + s) * 120, 0.3, 6);
          }
          if (kart.isPlayer) flags |= I_PICKUP;
          break;
        }
      }
    }

    // Water droplets: fly, splash on karts (spinning them once) and shatter on stone walls.
    for (let di = 0; di < drops.length; di += 1) {
      const drop = drops[di];
      if (!drop.active) continue;
      drop.life -= dt;
      drop.grace -= dt;
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      if (drop.life <= 0 || drop.x < WORLD.inset || drop.y < WORLD.inset
        || drop.x > WORLD.width - WORLD.inset || drop.y > WORLD.height - WORLD.inset) {
        drop.active = false;
        continue;
      }
      for (let wi = 0; wi < walls.length; wi += 1) {
        const wall = walls[wi];
        if (!wall.active || wall.arm > 0) continue;
        const ex = Math.cos(wall.angle) * HAZARD.wallHalf;
        const ey = Math.sin(wall.angle) * HAZARD.wallHalf;
        const len2 = ex * ex + ey * ey;
        let t = ((drop.x - wall.x) * ex + (drop.y - wall.y) * ey) / len2;
        t = Math.max(-1, Math.min(1, t));
        const cx = wall.x + ex * t;
        const cy = wall.y + ey * t;
        const dx = drop.x - cx;
        const dy = drop.y - cy;
        if (dx * dx + dy * dy < (DROP.radius + 8) * (DROP.radius + 8)) {
          drop.active = false;
          fx.emit(3, drop.x, drop.y, 0, 0, 0.35, 14);
          wall.hp -= 1;
          if (wall.hp <= 0) {
            wall.active = false;
            fx.emit(4, cx, cy, 0, 0, 0.45, 22);
            if (wall.owner && wall.owner.isPlayer) flags |= I_BREAK;
          }
          break;
        }
      }
      if (!drop.active) continue;
      for (let ki = 0; ki < karts.length; ki += 1) {
        const kart = karts[ki];
        if (kart === drop.owner && drop.grace > 0) continue;
        const dx = kart.x - drop.x;
        const dy = kart.y - drop.y;
        if (dx * dx + dy * dy < (DROP.radius + KART.radius) * (DROP.radius + KART.radius)) {
          drop.active = false;
          fx.emit(3, drop.x, drop.y, 0, 0, 0.4, 16);
          if (spinKart(kart, drop.vx)) {
            if (kart.isPlayer) flags |= I_SPIN;
            else if (drop.owner && drop.owner.isPlayer) flags |= I_SPLASH;
          }
          break;
        }
      }
    }

    // Leaf piles: sit on the road and spin the second kart that rolls through them.
    for (let pi = 0; pi < piles.length; pi += 1) {
      const pile = piles[pi];
      if (!pile.active) continue;
      pile.arm -= dt;
      pile.age += dt;
      pile.life -= dt;
      if (pile.life <= 0) {
        pile.active = false;
        continue;
      }
      if (pile.arm > 0) continue;
      const reach = (HAZARD.pileRadius + KART.radius * 0.6) * (HAZARD.pileRadius + KART.radius * 0.6);
      for (let ki = 0; ki < karts.length; ki += 1) {
        const kart = karts[ki];
        if (kart === pile.owner && pile.age < 2) continue;
        const dx = kart.x - pile.x;
        const dy = kart.y - pile.y;
        if (dx * dx + dy * dy < reach && spinKart(kart, 1)) {
          pile.uses -= 1;
          for (let s = 0; s < 6; s += 1) fx.emit(6, pile.x, pile.y, Math.cos(s) * 140, Math.sin(s) * 140 - 60, 0.5, 8);
          if (kart.isPlayer) flags |= I_SPIN;
          if (pile.uses <= 0) {
            pile.active = false;
            break;
          }
        }
      }
    }

    // Stone walls: block karts until two solid hits break them.
    for (let wi = 0; wi < walls.length; wi += 1) {
      const wall = walls[wi];
      if (!wall.active) continue;
      wall.arm -= dt;
      wall.life -= dt;
      if (wall.life <= 0) {
        wall.active = false;
        continue;
      }
      if (wall.arm > 0) continue;
      const ex = Math.cos(wall.angle) * HAZARD.wallHalf;
      const ey = Math.sin(wall.angle) * HAZARD.wallHalf;
      const len2 = ex * ex + ey * ey;
      for (let ki = 0; ki < karts.length; ki += 1) {
        const kart = karts[ki];
        let t = ((kart.x - wall.x) * ex + (kart.y - wall.y) * ey) / len2;
        t = Math.max(-1, Math.min(1, t));
        const cx = wall.x + ex * t;
        const cy = wall.y + ey * t;
        let dx = kart.x - cx;
        let dy = kart.y - cy;
        let d2 = dx * dx + dy * dy;
        const reach = KART.radius + 7;
        if (d2 >= reach * reach) continue;
        const d = Math.sqrt(d2) || 0.01;
        const nx = dx / d;
        const ny = dy / d;
        kart.x = cx + nx * (reach + 0.5);
        kart.y = cy + ny * (reach + 0.5);
        let vx = Math.cos(kart.phi) * kart.s;
        let vy = Math.sin(kart.phi) * kart.s;
        const into = vx * nx + vy * ny;
        if (into < 0) {
          vx -= nx * into * 1.4;
          vy -= ny * into * 1.4;
          const impact = -into;
          kart.s = Math.hypot(vx, vy);
          if (kart.s > 4) kart.phi = Math.atan2(vy, vx);
          if (impact > HAZARD.wallImpact && kart.wallHitCd <= 0) {
            wall.hp -= 1;
            kart.wallHitCd = 0.35;
            kart.s *= 0.55;
            fx.emit(4, cx, cy, 0, 0, 0.35, 14);
            if (kart.isPlayer) flags |= I_WALL;
            if (wall.hp <= 0) {
              wall.active = false;
              fx.emit(4, wall.x, wall.y, 0, 0, 0.5, 26);
              if (wall.owner && wall.owner.isPlayer) flags |= I_BREAK;
              break;
            }
          }
        }
      }
    }
    return flags;
  }

  function reset() {
    for (const box of boxes) {
      box.active = true;
      box.respawn = 0;
    }
    for (const list of [drops, piles, walls]) for (const e of list) e.active = false;
  }

  return { boxes, drops, piles, walls, roll, useItem, step, reset };
}
