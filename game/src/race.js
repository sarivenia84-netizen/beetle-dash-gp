// One race: the grid, the 3-2-1-GO countdown, six beetle karts, checkpoint-ordered laps,
// live positions, the item system, the dirt shortcut, and the little sound events the
// outside world hears. step() advances one fixed step; state carries everything the HUD,
// renderer and screenshot stager need. Sound and pixels live elsewhere.

import { RACE, TRACK, ITEM, KART_NAMES, KART_COLORS, KART_DARK } from './config.js';
import { getTrack, nearestSample, arcNear } from './track.js';
import { createKart, gridKarts, stepKart, collideKarts } from './physics.js';
import { createItems, I_SPIN } from './items.js';
import { rivalControls, pilotControls, wantsItem } from './opponents.js';

const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };
const CAPTURE_R = 38; // step within this of the cut's entrance and you're on the dirt
const EXIT_R = 46; // ...and this near its exit puts you back on the road
const LOST_R = 130; // wander this far off the dirt and the road reclaims you

/** A race's opening position, live ranking and finishing order share one comparison:
 * finished karts by finish time, then everyone else by track progress. */
function rankKey(k) {
  return k.finished ? 1e9 - k.finishTime : k.total;
}

export function createRace(rng, trackIndex) {
  const track = getTrack(trackIndex || 0);
  const karts = [];
  for (let i = 0; i < RACE.karts; i += 1) {
    const k = createKart(i, i === 0);
    k.name = KART_NAMES[i % KART_NAMES.length];
    k.color = KART_COLORS[i % KART_COLORS.length];
    k.dark = KART_DARK[i % KART_DARK.length];
    karts.push(k);
  }
  gridKarts(karts, track);
  // per-race pace quirks from the seeded RNG: every seed races a slightly different field
  for (let i = 1; i < karts.length; i += 1) karts[i].quirk = rng.range(-0.008, 0.008);

  const state = {
    phase: 'countdown', // countdown | racing | finish | results | title (staged only)
    countT: 0,
    raceTime: 0,
    finishT: 0,
    track,
    trackIndex: trackIndex || 0,
    karts,
    player: karts[0],
    items: null,
    standings: [],
    sfx: [], // { name, x, y } — drained by the game loop each frame
    autopilot: false, // set by the screenshot stager: everyone drives themselves
    pendingUse: false,
    useFlash: 0, // seconds left on the HUD item-slot flash after the player spends an item
    rng,
  };

  function pushSfx(name, x, y) {
    state.sfx.push({ name, x: x || 0, y: y || 0 });
    if (state.sfx.length > 40) state.sfx.shift();
  }

  state.items = createItems(track, rng, {
    emit: (name, x, y) => pushSfx(name, x, y),
  });

  /** A valid lap: every checkpoint in order, then the line. */
  function doLap(k) {
    k.lapsDone += 1;
    k.nextCp = 0;
    const lapTime = state.raceTime - k.lapStart;
    k.lapStart = state.raceTime;
    k.lapTimes.push(lapTime);
    if (k.bestLap <= 0 || lapTime < k.bestLap) k.bestLap = lapTime;
    if (k.lapsDone >= RACE.laps && !k.finished) {
      k.finished = true;
      k.finishTime = state.raceTime;
      pushSfx(k.isPlayer ? 'finish' : 'rivalFinish', k.x, k.y);
    } else if (k.isPlayer) {
      pushSfx(k.lapsDone === RACE.laps - 1 ? 'finalLap' : 'lap', k.x, k.y);
    }
  }

  /** Shortcut capture, then checkpoint / lap accounting on the road. */
  function progress() {
    const L = track.length;
    const half = L / 2;
    const short = track.short;
    for (const k of karts) {
      if (k.pathId === 0) {
        const dx = k.x - short.entrance.x;
        const dy = k.y - short.entrance.y;
        if (dx * dx + dy * dy < CAPTURE_R * CAPTURE_R) {
          k.pathId = 1;
          k.iM = 0;
          k.arcS = 0;
          k.prevArcS = 0;
          if (k.isPlayer) pushSfx('shortcut', k.x, k.y);
        }
      } else {
        const dx = k.x - short.exit.x;
        const dy = k.y - short.exit.y;
        const i = nearestSample(track, 1, k.x, k.y, k.iM, 30);
        const near = arcNear(track, 1, i, k.x, k.y);
        if (dx * dx + dy * dy < EXIT_R * EXIT_R) {
          k.pathId = 0;
          k.iM = Math.round(short.toArc / TRACK.spacing);
        } else if (near.dist2 > LOST_R * LOST_R) {
          k.pathId = 0; // wandered off the dirt: back to the road
          k.iM = nearestSample(track, 0, k.x, k.y, -1, 0);
        }
      }
      if (k.pathId === 0) {
        const prev = k.prevArcM;
        const cur = k.arcM;
        if (!k.finished) {
          if (prev > half && cur <= half) {
            // crossed the start/finish line going forward
            k.lapBase += 1;
            if (k.nextCp >= track.cps.length) doLap(k);
          } else if (prev <= half && cur > half) {
            k.lapBase = Math.max(0, k.lapBase - 1); // reversed back over it
          }
          if (k.nextCp < track.cps.length) {
            const cp = track.cps[k.nextCp];
            if (prev < cp && cur >= cp) k.nextCp += 1;
          }
        }
      }
      const arc = k.pathId === 0
        ? k.arcM
        : short.fromArc + (k.arcS / Math.max(1, short.length)) * (short.toArc - short.fromArc);
      k.total = k.lapsDone * L + arc;
    }
  }

  function updateRanks() {
    const order = [...karts].sort((a, b) => rankKey(b) - rankKey(a));
    for (let i = 0; i < order.length; i += 1) order[i].rank = i + 1;
    state.standings = order.map((k, i) => ({
      name: k.name,
      color: k.color,
      isPlayer: k.isPlayer,
      time: k.finished ? k.finishTime : -1,
      laps: k.lapsDone,
      rank: i + 1,
    }));
  }

  /** Advance the race one fixed step. `input` is the human's controls (ignored while the
   * autopilot drives or the player has finished). */
  function step(dt, input) {
    if (state.phase === 'countdown') {
      const prev = state.countT;
      state.countT += dt;
      const third = RACE.countdown / 3;
      if (prev < 0.05 && state.countT >= 0.05) pushSfx('count');
      if (prev < third && state.countT >= third) pushSfx('count');
      if (prev < third * 2 && state.countT >= third * 2) pushSfx('count');
      if (state.countT >= RACE.countdown) {
        state.phase = 'racing';
        state.raceTime = 0;
        for (const k of karts) k.lapStart = 0;
        pushSfx('go');
      }
      return;
    }
    if (state.phase === 'title') return; // staged title screen: frozen

    state.raceTime += dt;
    state.useFlash = Math.max(0, state.useFlash - dt);

    for (const k of karts) {
      let ctl;
      let turbo = false;
      if (k.isPlayer) {
        ctl = (state.autopilot || k.finished) ? pilotControls(k, state) : (input || IDLE);
      } else {
        ctl = rivalControls(k, state);
        // In staged (autopilot) scenes rivals only ever use honey: they still spend items
        // and every seed plays out differently, but the defenceless pilot never gets
        // hunted down by the field.
        const allowed = state.autopilot ? k.item === ITEM.HONEY : true;
        if (allowed && k.item >= 0 && k.itemCd <= 0 && wantsItem(k, state)
          && rng.next() < dt * (state.autopilot ? 0.35 : 0.5)) {
          state.items.useItem(k, karts);
        }
      }
      const res = stepKart(k, dt, ctl, track);
      turbo = !!(res && res.turbo);
      if (turbo && k.isPlayer) pushSfx('turbo', k.x, k.y);
      if (k.isPlayer && ctl.use && state.phase === 'racing' && !k.finished) {
        const had = k.item >= 0 && k.itemCd <= 0;
        state.items.useItem(k, karts);
        if (had && k.item < 0) state.useFlash = 0.45; // the slot blinks as the item goes
      }
    }
    if (state.pendingUse && state.phase === 'racing' && !state.player.finished) {
      const p = state.player;
      const had = p.item >= 0 && p.itemCd <= 0;
      state.items.useItem(p, karts);
      if (had && p.item < 0) state.useFlash = 0.45;
    }
    state.pendingUse = false;
    collideKarts(karts);
    const flags = state.items.step(dt, karts);
    if (flags & I_SPIN) pushSfx('crash', state.player.x, state.player.y);

    progress();
    updateRanks();

    if (state.phase === 'racing' && state.player.finished) {
      state.phase = 'finish';
      state.finishT = 0;
      pushSfx('banner');
    } else if (state.phase === 'finish') {
      state.finishT += dt;
      if (state.finishT >= RACE.banner) {
        state.phase = 'results';
        pushSfx(state.player.rank === 1 ? 'win' : 'result');
      }
    }
  }

  return {
    state,
    step,
    /** Queue an item use for the player's next step (main calls this on Space). */
    playerUseItem() {
      state.pendingUse = true;
    },
  };
}
