// The deterministic screenshot scenes behind ?shot=grid|race|items|finish (the shots.json names
// title, start, play and end are aliases: title/start show the title screen, play a bunched
// mid-race beat, end the results board — which 'finish' shows too). Every race scene plays the
// real race forward from a fresh grid — countdown, physics, items, rivals and all — steered by an
// autopilot in the player's kart, then freezes the clock at the right beat, so the same seed
// always paints the same frame.
import { FIELD, WORLD, STEP, KART, ITEM, RACE } from './config.js';
import { pointAt, curvatureAhead, angDiff } from './track.js';
import {
  SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACING, SCREEN_FINISH, SCREEN_RESULTS,
} from './screens.js';

const GRID_T = 0.62; // a beat into the countdown: karts lined up, "3" showing
const RACE_T = 9; // seconds of racing after the GO for the mid-race scene: the pack is still bunched
const LIMIT_T = 420; // safety cap for the beat-hunting and full-race scenes

const ctl = { throttle: 0, brake: 0, steer: 0, drift: false, wantItem: false };
const aim = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };

/** A tidy but human autopilot: pure pursuit down the road ahead, braking into bends, drifting
 * the tight ones, and spending items the way a player would. */
function pilotControls(race) {
  const state = race.state;
  const p = state.player;
  const track = state.track;
  const onShort = p.pathId === 1;
  const arc = onShort ? p.arcS : p.arcM;
  // the autopilot knows the garden: it always takes the dirt shortcut
  let aimPath = p.pathId;
  let aimArc;
  if (!onShort && arc > track.short.fromArc - 300 && arc < track.short.fromArc) {
    aimPath = 1;
    aimArc = 40;
  } else if (onShort && arc > track.short.length - 170) {
    aimPath = 0;
    aimArc = track.short.toArc + 70;
  } else {
    aimArc = arc + 120 + p.s * 0.3;
  }
  pointAt(track, aimPath, aimArc, aim);
  const want = Math.atan2(aim.y - p.y, aim.x - p.x);
  ctl.steer = Math.max(-1, Math.min(1, angDiff(p.heading, want) * 2.6));
  const bend = curvatureAhead(track, aimPath, aimArc, 280);
  const vmax = Math.sqrt(880 / Math.max(Math.abs(bend), 1e-5)) * (aimPath === 1 ? 0.9 : 1.04);
  const target = Math.min(KART.topSpeed, vmax);
  ctl.throttle = p.s < target ? 1 : 0;
  ctl.brake = p.s > target + 50 ? 1 : 0;
  ctl.drift = ctl.brake === 0 && Math.abs(ctl.steer) > 0.62 && p.s > 430;
  ctl.wantItem = false;
  if (p.item >= 0) {
    if (p.item === ITEM.HONEY) {
      ctl.wantItem = true;
    } else if (p.item === ITEM.DROP) {
      for (let i = 0; i < state.karts.length; i += 1) {
        const k = state.karts[i];
        const gap = k.total - p.total;
        if (k !== p && gap > 60 && gap < 800
          && Math.abs(angDiff(p.heading, Math.atan2(k.y - p.y, k.x - p.x))) < 0.4) {
          ctl.wantItem = true;
        }
      }
    } else {
      for (let i = 0; i < state.karts.length; i += 1) {
        const k = state.karts[i];
        const gap = p.total - k.total;
        if (k !== p && gap > 10 && gap < 420) ctl.wantItem = true;
      }
    }
  }
  return ctl;
}

function runFor(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.step(STEP, pilotControls(race));
    if (race.state.phase === 'racing' && ctl.wantItem) race.usePlayerItem();
  }
}

function runUntil(race, predicate, capSeconds) {
  const steps = Math.round(capSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.step(STEP, pilotControls(race));
    if (race.state.phase === 'racing' && ctl.wantItem) race.usePlayerItem();
    if (predicate(race.state)) return true;
  }
  return false;
}

/** The "items" scene's beat: the pilot holds an item while an item box on the road and the dirt
 * shortcut's entrance are both inside the frozen camera's frame. The camera is snapped to the
 * player and clamped to the garden exactly like the renderer's clampCam, with an 80px inset so
 * everything sits comfortably in shot. */
function itemsBeat(state) {
  const p = state.player;
  if (p.item < 0 || p.pathId !== 0) return false;
  const camX = Math.max(FIELD.width / 2 - 90, Math.min(WORLD.width - FIELD.width / 2 + 90, p.x));
  const camY = Math.max(FIELD.height / 2 - 90, Math.min(WORLD.height - FIELD.height / 2 + 90, p.y));
  const camL = camX - FIELD.width / 2 + 80;
  const camR = camX + FIELD.width / 2 - 80;
  const camT = camY - FIELD.height / 2 + 80;
  const camB = camY + FIELD.height / 2 - 80;
  const gate = state.track.short.pts[0];
  if (gate.x < camL || gate.x > camR || gate.y < camT || gate.y > camB) return false;
  const boxes = state.items.boxes;
  for (let i = 0; i < boxes.length; i += 1) {
    const box = boxes[i];
    if (box.active && box.x > camL && box.x < camR && box.y > camT && box.y < camB) return true;
  }
  return false;
}

/** Stage the named scene in `race` and return the screen to paint. The clock is left frozen. */
export function stageShot(name, race) {
  race.reset();
  if (name === 'grid') {
    runFor(race, GRID_T);
    return SCREEN_COUNTDOWN;
  }
  if (name === 'race' || name === 'play') {
    runFor(race, RACE.countdown + RACE_T);
    return SCREEN_RACING;
  }
  if (name === 'items') {
    runUntil(race, itemsBeat, LIMIT_T);
    return SCREEN_RACING;
  }
  if (name === 'finish' || name === 'end') {
    runUntil(race, (s) => s.phase === 'results', LIMIT_T);
    return SCREEN_RESULTS; // the results board, for the 'finish' shot as much as 'end'
  }
  return SCREEN_TITLE; // 'title', or the shots.json alias 'start'
}
