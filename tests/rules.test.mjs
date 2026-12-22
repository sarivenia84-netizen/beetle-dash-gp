// Rule tests that run in pure Node (no browser): track geometry, the shortcut's worth, physics
// (acceleration, grass, drifting, spin-outs), items (rolls, droplet, leaf, honey, walls), a full
// simulated race, determinism, the checkpoint anti-cheat, and every screenshot scene's frame.
import assert from 'node:assert/strict';
import {
  KART, RACE, TRACK, ITEM, ITEM_ODDS, HAZARD, STEP, FIELD, WORLD,
} from '../game/src/config.js';
import { getTrack, pointAt, nearestSample, arcNear, TRACK_COUNT } from '../game/src/track.js';
import {
  createKart, gridKarts, stepKart, collideKarts, spinKart, SURFACE_GRASS,
} from '../game/src/physics.js';
import { createItems, I_SPIN, I_BOOST, I_THROW } from '../game/src/items.js';
import { createRace } from '../game/src/race.js';
import { createRandom } from '../game/src/random.js';
import { stageShot } from '../game/src/shots.js';
import {
  SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACING, SCREEN_FINISH, SCREEN_RESULTS,
} from '../game/src/screens.js';

const MIN_RADIUS = 1 / 110;
const ROAD_CLEAR = TRACK.halfWidth + TRACK.shortcutHalf + 12;
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false };
const DRIVE = { throttle: 1, brake: 0, steer: 0, drift: false };

function distanceBetween(ptsA, strideA, ptsB, strideB, skipNearB) {
  let best = Infinity;
  for (let i = 0; i < ptsA.length; i += strideA) {
    for (let j = 0; j < ptsB.length; j += strideB) {
      if (skipNearB && (j < skipNearB || j > ptsB.length - skipNearB)) continue;
      const dx = ptsA[i].x - ptsB[j].x;
      const dy = ptsA[i].y - ptsB[j].y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

function selfClearance(pts, stride) {
  let best = Infinity;
  const n = pts.length;
  for (let i = 0; i < n; i += stride) {
    for (let j = i + 30; j < n; j += stride) {
      if (i < 30 && j > n - 30) continue; // neighbours across the wrap
      const dx = pts[i].x - pts[j].x;
      const dy = pts[i].y - pts[j].y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

function maxCurvature(pts) {
  let worst = 0;
  const span = 10;
  for (let i = 0; i < pts.length; i += 2) {
    const a = pts[i];
    const b = pts[(i + span) % pts.length];
    let d = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    worst = Math.max(worst, Math.abs(d) / (span * TRACK.spacing));
  }
  return worst;
}

// ---- tracks ----
for (let ti = 0; ti < TRACK_COUNT; ti += 1) {
  const t = getTrack(ti);
  assert.ok(t.length > 5000 && t.length < 9500, `track ${ti} length ${t.length}`);
  const first = t.pts[0];
  const last = t.pts[t.n - 1];
  assert.ok(Math.hypot(first.x - last.x, first.y - last.y) < TRACK.spacing * 2, `track ${ti} not closed`);
  const clear = selfClearance(t.pts, 3);
  assert.ok(clear > ROAD_CLEAR, `track ${ti} self-clearance ${clear.toFixed(1)} < ${ROAD_CLEAR}`);
  assert.ok(maxCurvature(t.pts) < MIN_RADIUS, `track ${ti} main too tight`);
  assert.ok(maxCurvature(t.short.pts) < MIN_RADIUS, `track ${ti} dirt too tight`);

  // the shortcut: branches on the road, rejoins later, skips no checkpoint, and is worth the detour
  const s = t.short;
  assert.ok(s.fromArc > 0 && s.toArc > s.fromArc && s.toArc < t.length, `track ${ti} shortcut span`);
  assert.ok(s.fromArc / t.length > 0.05 && s.toArc / t.length < 0.91,
    `track ${ti} shortcut window crowds the start/finish`);
  for (const cp of t.cps) {
    assert.ok(cp < s.fromArc + 200 || cp > s.toArc - 200, `track ${ti} checkpoint ${cp} inside shortcut`);
    assert.ok(Math.min(cp, t.length - cp) > 200, `track ${ti} checkpoint ${cp} crowds the finish line`);
  }
  assert.equal(t.cps.length, TRACK.checkpointCount, `track ${ti} checkpoint count`);
  for (let i = 1; i < t.cps.length; i += 1) assert.ok(t.cps[i] > t.cps[i - 1], `track ${ti} checkpoints out of order`);
  const span = s.toArc - s.fromArc;
  assert.ok(s.length < span * 0.62, `track ${ti} shortcut ${s.length.toFixed(0)} not shorter than 62% of span ${span.toFixed(0)}`);
  const clearS = distanceBetween(t.pts, 3, s.pts, 3, 26);
  assert.ok(clearS > ROAD_CLEAR, `track ${ti} dirt clearance ${clearS.toFixed(1)} < ${ROAD_CLEAR}`);

  // grid: six slots, all just behind the line and on the road, in two columns of three rows
  assert.equal(t.grid.length, 6);
  const slotArcs = t.grid.map((g) => {
    const i = nearestSample(t, 0, g.x, g.y, -1, 0);
    const near = arcNear(t, 0, i, g.x, g.y);
    assert.ok(near.dist2 < 60 * 60, `track ${ti} grid slot off the road`);
    assert.ok(near.arc > t.length - 220, `track ${ti} grid slot not behind the line`);
    return near.arc;
  });
  const rowKeys = new Set(slotArcs.map((a) => Math.round(a / 40)));
  assert.equal(rowKeys.size, 3, `track ${ti} grid is not three rows deep (${rowKeys.size})`);
  for (const row of rowKeys) {
    const members = t.grid.filter((g, i) => Math.round(slotArcs[i] / 40) === row);
    assert.equal(members.length, 2, `track ${ti} grid row is not a pair`);
    const spot = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };
    pointAt(t, 0, slotArcs[t.grid.indexOf(members[0])], spot);
    const laterals = members.map((g) => (g.x - spot.x) * spot.nx + (g.y - spot.y) * spot.ny);
    assert.ok(laterals[0] * laterals[1] < 0, `track ${ti} grid row's pair is not two columns`);
  }
  assert.ok(t.boxes.length >= 9, `track ${ti} has item boxes`);
}

// ---- physics ----
const track = getTrack(0);

function freshKarts() {
  const karts = [];
  for (let i = 0; i < RACE.karts; i += 1) karts.push(createKart(i, i === 0));
  gridKarts(karts, track);
  return karts;
}

/** Put a kart at an exact arc on the main road, pointing down the road. */
function placeOnRoad(kart, arc, lateral = 0) {
  const spot = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };
  pointAt(track, 0, arc, spot);
  kart.x = spot.x + spot.nx * lateral;
  kart.y = spot.y + spot.ny * lateral;
  kart.heading = Math.atan2(spot.ty, spot.tx);
  kart.phi = kart.heading;
  kart.s = 0;
  kart.iM = nearestSample(track, 0, kart.x, kart.y, kart.iM, 30);
  kart.arcM = arc;
  kart.prevArcM = arc;
}

{
  // acceleration on the road, straight out of the grid
  const karts = freshKarts();
  const p = karts[0];
  for (let i = 0; i < 80; i += 1) stepKart(p, STEP, DRIVE, track);
  assert.ok(p.s > KART.topSpeed * 0.8, `road top speed too low: ${p.s.toFixed(0)}`);
}

{
  // grass slows the kart strongly
  const karts = freshKarts();
  const p = karts[0];
  placeOnRoad(p, track.length * 0.75, 150); // well off the road, on the lawn by the top straight
  p.s = 600;
  for (let i = 0; i < 120; i += 1) stepKart(p, STEP, DRIVE, track);
  assert.ok(p.surface === SURFACE_GRASS, `expected grass, got surface ${p.surface}`);
  assert.ok(p.s < KART.topSpeed * KART.grassSpeed * 1.25, `grass too fast: ${p.s.toFixed(0)}`);
}

{
  // drifting: hold the drift key in a turn, charge builds, releasing fires a mini-turbo
  const karts = freshKarts();
  const p = karts[0];
  placeOnRoad(p, track.length * 0.53);
  p.s = 550;
  const drift = { throttle: 1, brake: 0, steer: 1, drift: true };
  for (let i = 0; i < 90; i += 1) stepKart(p, STEP, drift, track);
  assert.ok(p.drift === true, 'drift never engaged');
  assert.ok(p.driftCharge > 0.7, `charge too slow: ${p.driftCharge.toFixed(2)}`);
  stepKart(p, STEP, { throttle: 1, brake: 0, steer: 0.4, drift: false }, track);
  assert.ok(p.boost > 0, 'no boost on release');
}

{
  // spins: exactly one rotation, immune during and shortly after
  const karts = freshKarts();
  const p = karts[0];
  assert.equal(spinKart(p, 1), true);
  assert.equal(spinKart(p, 1), false, 're-spun during a spin');
  for (let i = 0; i < 70; i += 1) stepKart(p, STEP, IDLE, track);
  assert.equal(spinKart(p, 1), false, 'spun again during the grace period');
  p.immunity = 0;
  assert.equal(spinKart(p, 1), true);
}

{
  // kart-against-kart pushes karts apart, nobody ends up overlapping
  const karts = freshKarts();
  karts[0].x = karts[1].x + 12;
  karts[0].y = karts[1].y;
  for (let i = 0; i < 60; i += 1) {
    collideKarts(karts);
    for (const k of karts) stepKart(k, STEP, DRIVE, track);
  }
  const d = Math.hypot(karts[0].x - karts[1].x, karts[0].y - karts[1].y);
  assert.ok(d >= KART.radius * 2 - 1, `karts overlap: ${d.toFixed(1)}`);
}

// ---- items ----
{
  for (const odds of ITEM_ODDS) {
    const sum = odds.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `odds row sums to ${sum}`);
    assert.equal(odds.length, 4);
  }
  const items = createItems(track, createRandom(7), { emit() {} });
  for (let rank = 1; rank <= 6; rank += 1) {
    for (let i = 0; i < 300; i += 1) {
      const it = items.roll(rank);
      assert.ok(it >= 0 && it <= 3, `roll out of range: ${it}`);
      if (rank === 1) assert.notEqual(it, ITEM.DROP, 'the leader rolled the chase item');
    }
  }
}

{
  const fx = { emit() {} };
  const items = createItems(track, createRandom(11), fx);
  const karts = freshKarts();
  const p = karts[0];

  // honey: an immediate boost, item spent, player flag raised
  p.item = ITEM.HONEY;
  p.itemCd = 0;
  const flags = items.useItem(p, karts);
  assert.ok(p.boost > 0, 'honey gave no boost');
  assert.equal(p.item, -1, 'honey not consumed');
  assert.equal(flags & I_BOOST, I_BOOST, 'no player flag for honey');

  // park the rest of the field out of the way for the projectile and hazard tests
  for (let i = 2; i < karts.length; i += 1) {
    karts[i].x = 560;
    karts[i].y = 320;
  }

  // droplet: flies along the nose, spins the kart it hits exactly once, then dies
  p.item = ITEM.DROP;
  p.itemCd = 0;
  p.s = 400;
  const dirX = Math.cos(p.phi);
  const dirY = Math.sin(p.phi);
  const flags2 = items.useItem(p, karts);
  assert.equal(flags2 & I_THROW, I_THROW, 'no flag for the throw');
  const target = karts[1];
  target.x = p.x + dirX * 240;
  target.y = p.y + dirY * 240;
  target.heading = p.phi;
  target.phi = p.phi;
  let hit = false;
  for (let i = 0; i < 90 && !hit; i += 1) {
    items.step(STEP, karts);
    if (target.spin > 0) hit = true;
  }
  assert.ok(hit, 'droplet never reached the kart');
  assert.ok(target.spin > KART.spinTime * 0.3, 'spin not at full length');
  assert.ok(items.drops.every((d) => !d.active), 'droplet survived its hit');
  assert.equal(spinKart(target, 1), false, 'spun twice by one droplet');
  let stillSpinning = 0;
  for (let i = 0; i < 120; i += 1) {
    stepKart(target, STEP, IDLE, track);
    if (target.spin > 0) stillSpinning += 1;
  }
  assert.ok(stillSpinning > 30, 'spin ended too early');

  // leaf pile: a kart rolling over it spins, and the pile survives for a second victim
  p.item = ITEM.LEAF;
  p.itemCd = 0;
  items.useItem(p, karts);
  const pile = items.piles.find((pl) => pl.active);
  assert.ok(pile, 'leaf pile never placed');
  const victim = karts[2];
  victim.x = pile.x - dirX * 300; // far enough back that the pile's arm grace has expired
  victim.y = pile.y - dirY * 300;
  victim.heading = p.phi;
  victim.phi = p.phi;
  victim.s = 300;
  let leafed = false;
  for (let i = 0; i < 120 && !leafed; i += 1) {
    stepKart(victim, STEP, DRIVE, track);
    const f = items.step(STEP, karts);
    if (victim.spin > 0) {
      leafed = true;
      assert.equal(f & I_SPIN, 0, 'player flag raised for a rival\'s spin');
    }
  }
  assert.ok(leafed, 'leaf pile did not spin the kart');
  assert.ok(pile.active || pile.uses <= 0, 'pile vanished without reason');

  // stone wall: blocks a fast kart, and breaks after two solid hits
  const hitter = karts[3];
  hitter.x = 2900; // inside the garden, clear of the road
  hitter.y = 1150;
  hitter.heading = 0;
  hitter.phi = 0;
  hitter.s = 0;
  hitter.item = ITEM.WALL;
  hitter.itemCd = 0;
  items.useItem(hitter, karts);
  const wall = items.walls.find((w) => w.active);
  assert.ok(wall, 'wall never placed');
  for (let i = 0; i < 40; i += 1) items.step(STEP, karts); // let the placement grace expire
  const ram = karts[4];
  ram.x = wall.x;
  ram.y = wall.y - 130;
  ram.s = 420;
  ram.heading = Math.PI / 2;
  ram.phi = ram.heading;
  for (let i = 0; i < 40 && wall.hp === HAZARD.wallHits; i += 1) {
    stepKart(ram, STEP, DRIVE, track);
    items.step(STEP, karts);
  }
  assert.ok(wall.hp === HAZARD.wallHits - 1, `wall took no hit (hp ${wall.hp})`);
  ram.x = wall.x;
  ram.y = wall.y - 130;
  ram.wallHitCd = 0;
  ram.s = 420;
  ram.heading = Math.PI / 2;
  ram.phi = ram.heading;
  let broken = false;
  for (let i = 0; i < 40 && !broken; i += 1) {
    stepKart(ram, STEP, DRIVE, track);
    items.step(STEP, karts);
    broken = !wall.active;
  }
  assert.ok(broken, 'wall never broke after two hits');

  // driving through a box picks up an item
  const box = items.boxes[0];
  p.item = -1;
  p.itemCd = 0;
  p.x = box.x - 60;
  p.y = box.y;
  p.heading = 0;
  p.phi = 0;
  p.s = 300;
  p.iM = nearestSample(track, 0, p.x, p.y, p.iM, 30);
  let picked = false;
  for (let i = 0; i < 60 && !picked; i += 1) {
    stepKart(p, STEP, DRIVE, track);
    items.step(STEP, karts);
    picked = p.item >= 0;
  }
  assert.ok(picked, 'box never handed out an item');
}

// ---- full race, determinism, anti-cheat, scenes ----
function raceToResults(seed, trackIndex = 0) {
  const race = createRace(createRandom(seed), trackIndex);
  stageShot('end', race);
  return race;
}

{
  const race = raceToResults(3);
  const state = race.state;
  assert.equal(state.phase, 'results', 'race never reached the results board');
  const p = state.player;
  assert.ok(p.finished && p.lapsDone === RACE.laps, 'pilot never finished three laps');
  assert.ok(p.finishTime > 30 && p.finishTime < 400, `finish time implausible: ${p.finishTime.toFixed(1)}`);
  assert.ok(p.bestLap > 9 && p.bestLap < 200, `best lap implausible: ${p.bestLap}`);
  assert.equal(p.nextCp, 0, 'checkpoints left uncounted');
  let finished = 0;
  for (const k of state.karts) if (k.finished) finished += 1;
  assert.ok(finished >= 4, `only ${finished} karts finished`);
  const ranks = new Set(state.karts.map((k) => k.rank));
  assert.equal(ranks.size, 6, 'ranks are not distinct');
  assert.ok(state.standings[0].isPlayer, `pilot not 1st (standings[0] rank ${state.standings[0].rank})`);
  assert.ok(state.standings[0].time > 0, 'no finishing time on the board');
}

{
  // same seed, same race; different seed, different race
  const a = raceToResults(11);
  const b = raceToResults(11);
  assert.equal(a.state.player.finishTime, b.state.player.finishTime, 'same seed diverged');
  const c = raceToResults(12);
  assert.notEqual(a.state.player.finishTime, c.state.player.finishTime, 'different seed, same result');
}

{
  // a kart that skips the checkpoints cannot lap, even driving over the line
  const race = createRace(createRandom(5), 0);
  for (let i = 0; i < Math.round(4 / STEP); i += 1) race.step(STEP, IDLE);
  assert.ok(race.state.phase === 'racing', 'never reached GO');
  const p = race.state.player;
  placeOnRoad(p, race.state.track.length - 20);
  p.nextCp = 0;
  for (let i = 0; i < Math.round(3 / STEP); i += 1) {
    race.step(STEP, DRIVE);
  }
  assert.equal(p.lapsDone, 0, 'crossed the line without the checkpoints and still lapped');
  assert.ok(p.lapBase >= 1, 'never crossed the line at all');
}

{
  // the screenshot scenes
  const mk = (seed) => createRace(createRandom(seed), 0);

  // the frozen camera sits on the player, clamped to the garden like the renderer's clampCam
  const frozenCam = (state) => ({
    x: Math.max(FIELD.width / 2 - 90, Math.min(WORLD.width - FIELD.width / 2 + 90, state.player.x)),
    y: Math.max(FIELD.height / 2 - 90, Math.min(WORLD.height - FIELD.height / 2 + 90, state.player.y)),
  });
  const inFrame = (state, p) => {
    const cam = frozenCam(state);
    return Math.abs(p.x - cam.x) <= FIELD.width / 2 && Math.abs(p.y - cam.y) <= FIELD.height / 2;
  };

  const grid = mk(1);
  assert.equal(stageShot('grid', grid), SCREEN_COUNTDOWN);
  assert.ok(grid.state.countT >= 0.5 && grid.state.countT < 1.5, 'grid scene missed the "3"');
  for (const k of grid.state.karts) {
    const i = nearestSample(grid.state.track, 0, k.x, k.y, k.iM, 30);
    const near = arcNear(grid.state.track, 0, i, k.x, k.y);
    assert.ok(near.arc > grid.state.track.length - 230, 'a kart left the grid');
    assert.ok(inFrame(grid.state, k), 'grid scene: a lined-up kart is out of frame');
  }

  const mid = mk(1);
  assert.equal(stageShot('race', mid), SCREEN_RACING);
  const m = mid.state;
  assert.ok(m.raceTime >= 8 && m.raceTime <= 10, `race scene at ${m.raceTime.toFixed(1)}s`);
  const bunched = m.karts.filter((k) => inFrame(m, k)).length;
  assert.ok(bunched >= 3, `race scene: only ${bunched} karts in frame`);

  const items = mk(1);
  assert.equal(stageShot('items', items), SCREEN_RACING);
  const it = items.state;
  assert.ok(it.player.item >= 0, 'items scene: pilot holds no item');
  assert.ok(it.player.pathId === 0, 'items scene: pilot is not on the road');
  assert.ok(inFrame(it, it.track.short.pts[0]), 'items scene: shortcut entrance out of frame');
  const boxesIn = it.items.boxes.filter((b) => b.active && inFrame(it, b)).length;
  assert.ok(boxesIn >= 1, 'items scene: no item box on the road in frame');

  const win = mk(1);
  assert.equal(stageShot('finish', win), SCREEN_RESULTS);
  assert.ok(win.state.player.finished, 'finish scene: pilot not finished');
  assert.equal(win.state.player.rank, 1, 'finish scene: pilot not 1st');
  assert.ok(win.state.standings[0].isPlayer, 'finish scene: pilot not on top of the board');
  assert.ok(win.state.standings.some((s) => s.time < 0), 'finish scene: board has no dash row');

  const over = mk(1);
  assert.equal(stageShot('end', over), SCREEN_RESULTS);
  assert.ok(over.state.standings[0].isPlayer, 'end scene: pilot not on top');

  assert.equal(stageShot('title', mk(1)), SCREEN_TITLE);
  assert.equal(stageShot('start', mk(1)), SCREEN_TITLE, 'shots.json alias start');
  assert.equal(stageShot('play', mk(1)), SCREEN_RACING, 'shots.json alias play');

  // determinism of the staged frame itself
  const d1 = mk(9);
  const d2 = mk(9);
  stageShot('race', d1);
  stageShot('race', d2);
  assert.equal(d1.state.player.x, d2.state.player.x, 'staged frame diverged');
  assert.equal(d1.state.player.y, d2.state.player.y, 'staged frame diverged');

  // the other track works end to end too
  const thistle = raceToResults(2, 1);
  assert.ok(thistle.state.standings[0].isPlayer, 'thistle rush: pilot not 1st');
}

console.log('rules test OK');
