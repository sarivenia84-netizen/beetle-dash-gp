// The deterministic screenshot scenes behind ?shot=NAME. Every race scene plays the real
// race forward from a fresh grid — countdown, physics, items, rivals and all — with the
// garden's gremlin pilot steering the player's kart, then freezes the clock at the right
// beat, so the same seed always paints the same frame. Names: title/start show the title,
// grid a countdown beat, race/play a bunched mid-race beat, items a beat holding an item
// beside the shortcut entrance, and finish/end the results board.

import { FIELD, STEP, RACE } from './config.js';
import { clampCam } from './render.js';
import {
  SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACING, SCREEN_RESULTS,
} from './screens.js';

const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };
const GRID_T = 0.75; // a beat into the countdown: karts lined up, the "3" showing
const RACE_T = 8.6; // seconds of racing for the mid-race beat: the pack is still bunched
const LIMIT_T = 420; // safety cap for the beat hunts and the full-race scenes

/** Is a world point inside the frozen camera's frame (same clamp the renderer uses)? */
function inFrame(state, p) {
  const c = clampCam(state.player.x, state.player.y);
  return Math.abs(p.x - c.x) <= FIELD.width / 2 && Math.abs(p.y - c.y) <= FIELD.height / 2;
}

function runUntil(race, predicate, capSeconds) {
  const steps = Math.round(capSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.step(STEP, IDLE);
    if (predicate(race.state)) return true;
  }
  return false;
}

/** Stage the named scene in `race` and return the screen to paint. The clock is left frozen. */
export function stageShot(name, race) {
  race.state.autopilot = true; // the gremlin pilot steers everyone, deterministically
  if (name === 'grid') {
    runUntil(race, (s) => s.countT >= GRID_T, 10);
    return SCREEN_COUNTDOWN;
  }
  if (name === 'race' || name === 'play') {
    runUntil(race, (s) => s.phase === 'racing' && s.raceTime >= RACE_T, 60);
    return SCREEN_RACING;
  }
  if (name === 'items') {
    // the beat: holding an item on the road, with the cut's entrance and a live item box
    // both inside the frozen frame
    runUntil(race, (s) => s.phase === 'racing' && s.player.item >= 0 && s.player.pathId === 0
      && inFrame(s, s.track.short.entrance)
      && s.items.boxes.some((b) => b.active && inFrame(s, b)), LIMIT_T);
    return SCREEN_RACING;
  }
  if (name === 'finish') {
    runUntil(race, (s) => s.phase === 'results', LIMIT_T);
    return SCREEN_RESULTS;
  }
  if (name === 'end') {
    runUntil(race, (s) => s.phase === 'results'
      && s.karts.filter((k) => k.finished).length >= 4, LIMIT_T);
    return SCREEN_RESULTS;
  }
  race.state.phase = 'title'; // 'title', or the shots.json alias 'start'
  return SCREEN_TITLE;
}
