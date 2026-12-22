// One race: the starting grid, the 3-2-1-GO countdown, six karts, checkpoint-ordered laps, live
// positions, the item system, sparks and flames, and the events the outside world hears (beeps,
// the go, laps, pickups, spins, the finish). step() advances one fixed step and returns event bit
// flags; nothing here knows about screens, sound or drawing.
import { KART, RACE } from './config.js';
import { getTrack } from './track.js';
import { createKart, gridKarts, stepKart, collideKarts, SURFACE_GRASS } from './physics.js';
import {
  createItems, I_PICKUP, I_BOOST, I_SPIN, I_WALL, I_BREAK, I_SPLASH,
} from './items.js';
import { think, assignSkills } from './opponents.js';
import { createRandom } from './random.js';

export const EV_BEEP = 1;
export const EV_GO = 2;
export const EV_LAP = 4;
export const EV_FINAL = 8;
export const EV_PICKUP = 16;
export const EV_BOOST = 32;
export const EV_SPIN = 64;
export const EV_WALL = 128;
export const EV_FINISH = 256;
export const EV_SPLASH = 512;
export const EV_BREAK = 1024;

const COAST = { throttle: 0.35, brake: 0, steer: 0, drift: false };

function rankCompare(a, b) {
  if (a.finished && b.finished) return a.finishTime - b.finishTime;
  if (a.finished) return -1;
  if (b.finished) return 1;
  return b.total - a.total;
}

function createFx(seed) {
  const pool = [];
  for (let i = 0; i < 320; i += 1) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, kind: 0, rot: 0, vr: 0 });
  }
  const random = createRandom(seed);
  let cursor = 0;
  return {
    pool,
    emit(kind, x, y, vx, vy, life, size) {
      const p = pool[cursor];
      cursor = (cursor + 1) % pool.length;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = life;
      p.max = life;
      p.size = size;
      p.kind = kind;
      p.rot = random() * Math.PI * 2;
      p.vr = (random() - 0.5) * 9;
    },
    step(dt) {
      for (let i = 0; i < pool.length; i += 1) {
        const p = pool[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx -= p.vx * 1.8 * dt;
        p.vy -= p.vy * 1.8 * dt;
        p.rot += p.vr * dt;
      }
    },
    clear() {
      for (let i = 0; i < pool.length; i += 1) pool[i].active = false;
    },
  };
}

export function createRace(random, trackIndex) {
  const track = getTrack(trackIndex);
  const karts = [];
  for (let i = 0; i < RACE.karts; i += 1) karts.push(createKart(i, i === 0));
  const fx = createFx(0x5eed + trackIndex * 131);
  const items = createItems(track, random, fx);
  const order = karts.slice();
  const standings = [];
  for (let i = 0; i < RACE.karts; i += 1) standings.push({ team: 0, rank: 0, time: -1, best: -1, isPlayer: false });
  const ctx = { karts, track, player: karts[0], random };
  let tick = 0;

  const state = {
    track, karts, items, fx, player: karts[0], order, standings,
    phase: 'countdown', countT: 0, raceTime: 0, bannerT: 0, finishedCount: 0,
  };

  function reset() {
    gridKarts(karts, track);
    assignSkills(karts, random);
    items.reset();
    fx.clear();
    state.phase = 'countdown';
    state.countT = 0;
    state.raceTime = 0;
    state.bannerT = 0;
    state.finishedCount = 0;
    tick = 0;
  }

  function usePlayerItem() {
    if (state.phase !== 'racing') return 0;
    return items.useItem(state.player, karts);
  }

  /** Wrap detection, checkpoint order and lap counting for one kart; returns player lap events. */
  function lapLogic(kart, events) {
    const cur = kart.arcM;
    const prev = kart.prevArcM;
    const half = track.length / 2;
    const delta = cur - prev;
    if (delta < -half) {
      kart.lapBase += 1;
      if (kart.nextCp >= track.cps.length && !kart.finished && kart.lapsDone < RACE.laps) {
        kart.lapsDone += 1;
        const lapTime = state.raceTime - kart.lapStart;
        kart.lastLap = lapTime;
        kart.bestLap = kart.bestLap < 0 ? lapTime : Math.min(kart.bestLap, lapTime);
        kart.lapStart = state.raceTime;
        kart.nextCp = 0;
        if (kart.lapsDone >= RACE.laps) {
          kart.finished = true;
          state.finishedCount += 1;
          kart.finishTime = state.raceTime;
          if (kart.isPlayer) {
            events |= EV_FINISH;
            state.phase = 'finish';
            state.bannerT = 0;
          }
        } else if (kart.isPlayer) {
          events |= kart.lapsDone === RACE.laps - 1 ? EV_FINAL : EV_LAP;
        }
      }
    } else if (delta > half) {
      kart.lapBase -= 1;
    }
    if (kart.pathId === 0 && kart.nextCp < track.cps.length && !kart.finished) {
      const c = track.cps[kart.nextCp];
      if (prev < c && cur >= c) kart.nextCp += 1;
    }
    kart.prevArcM = cur;
    return events;
  }

  /** Little effects behind the karts: drift sparks by tier, boost flames, grass kicked up. */
  function kartFx(kart) {
    const dirX = Math.cos(kart.phi);
    const dirY = Math.sin(kart.phi);
    const side = tick & 1;
    const px = kart.x - dirX * 16 - dirY * (side ? 9 : -9);
    const py = kart.y - dirY * 16 + dirX * (side ? 9 : -9);
    if (kart.boost > 0) {
      fx.emit(7, px, py, -dirX * 170 + (side ? 30 : -30), -dirY * 170, 0.3, 10);
    }
    if (kart.drift && kart.s > 150) {
      const kind = kart.driftCharge >= KART.boostTiers[1] ? 2 : kart.driftCharge >= KART.boostTiers[0] ? 1 : 0;
      fx.emit(kind, px, py, -dirX * 90 + (side ? 40 : -40), -dirY * 90, 0.35, 5.5);
    } else if (kart.surface === SURFACE_GRASS && Math.abs(kart.s) > 220) {
      fx.emit(8, px, py, -dirX * 110, -dirY * 110, 0.3, 5);
    }
  }

  /** The racing itself, shared by the racing phase and the victory lap behind the finish banner. */
  function simulate(dt, ctl, events) {
    state.raceTime += dt;
    tick += 1;
    stepKart(state.player, dt, ctl, track);
    for (let i = 1; i < karts.length; i += 1) {
      const kart = karts[i];
      think(kart, dt, ctx);
      if (kart.ctl.wantItem) items.useItem(kart, karts);
      stepKart(kart, dt, kart.ctl, track);
    }
    collideKarts(karts);
    const itemFlags = items.step(dt, karts);
    if (itemFlags & I_PICKUP) events |= EV_PICKUP;
    if (itemFlags & I_BOOST) events |= EV_BOOST;
    if (itemFlags & I_SPIN) events |= EV_SPIN;
    if (itemFlags & I_WALL) events |= EV_WALL;
    if (itemFlags & I_BREAK) events |= EV_BREAK;
    if (itemFlags & I_SPLASH) events |= EV_SPLASH;
    fx.step(dt);
    for (let i = 0; i < karts.length; i += 1) kartFx(karts[i]);
    for (let i = 0; i < karts.length; i += 1) events = lapLogic(karts[i], events);
    for (let i = 0; i < karts.length; i += 1) order[i] = karts[i];
    order.sort(rankCompare);
    for (let i = 0; i < order.length; i += 1) order[i].rank = i + 1;
    return events;
  }

  function step(dt, ctl) {
    let events = 0;
    if (state.phase === 'countdown') {
      const prev = state.countT;
      state.countT += dt;
      const mark = Math.floor((state.countT - 0.5) / 1);
      const prevMark = Math.floor((prev - 0.5) / 1);
      if (mark > prevMark) {
        if (mark >= 3) {
          events |= EV_BEEP | EV_GO;
          state.phase = 'racing';
          state.raceTime = 0;
        } else {
          events |= EV_BEEP;
        }
      }
      return events;
    }
    if (state.phase === 'racing') {
      return simulate(dt, ctl, 0);
    }
    if (state.phase === 'finish') {
      events = simulate(dt, COAST, 0);
      state.bannerT += dt;
      if (state.bannerT >= RACE.banner) {
        state.phase = 'results';
        for (let i = 0; i < order.length; i += 1) {
          const s = standings[i];
          const k = order[i];
          s.team = k.team;
          s.rank = i + 1;
          s.time = k.finished ? k.finishTime : -1;
          s.best = k.bestLap;
          s.isPlayer = k.isPlayer;
        }
      }
      return events;
    }
    return 0; // results: the race is frozen for the board
  }

  reset();
  return { state, reset, step, usePlayerItem };
}
