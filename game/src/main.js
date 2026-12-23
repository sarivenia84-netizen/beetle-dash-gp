// Boot and the one loop. Every frame: read input, advance the race in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), paint world + HUD + screen, feed the audio
// the race's sound events, and track the player's engine. The game sits on the title screen
// until Enter or the button; R restarts; M mutes.
//
// ?seed=N fixes the race's randomness, ?track=1 picks Thistle Rush, and ?shot=NAME stages a
// deterministic screenshot scene instead of running the loop — it paints twice, then sets
// window.__shotReady for the capture probe.

import { STEP, FIELD, RACE, KART, TRACK_NAMES, TRACK_BLURBS } from './config.js';
import { createRandom } from './random.js';
import { createRace } from './race.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';
import { drawWorld } from './render.js';
import { drawHud } from './hud.js';
import {
  SCREEN_TITLE, SCREEN_RESULTS, screenForPhase, drawTitle, drawResults,
  BUTTONS, hitButton, clockTime,
} from './screens.js';

const MAX_FRAME = 0.1;

function readInt(param, fallback) {
  const n = Number.parseInt(param ?? '', 10);
  return Number.isInteger(n) ? n : fallback;
}

function readStored(key) {
  try {
    const v = Number.parseFloat(window.localStorage.getItem(key) ?? '');
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

function saveStored(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // storage can be off; the choice then lasts this visit only
  }
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = readInt(params.get('seed'), -1);
const trackParam = readInt(params.get('track'), 0);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = FIELD.width;
canvas.height = FIELD.height;

const status = document.getElementById('status');

const audio = createAudio();
const input = createInput(canvas);

let trackIndex = Math.abs(trackParam || 0) % 2;
let race = createRace(createRandom(seedParam >= 0 ? seedParam : 1), trackIndex);
let mode = 'title'; // 'title' | 'race'
let stagedScreen = null;
let shotMode = !!shotName;
let paints = 0;
let titleTime = 0;
let banner = null; // { text, born, now }
let clockNow = 0;

function announce(text) {
  if (status) status.textContent = text;
}

function screen() {
  if (shotMode) return stagedScreen;
  if (mode === 'title') return SCREEN_TITLE;
  return screenForPhase(race.state.phase);
}

function phase() {
  if (shotMode) return race.state.phase;
  return mode === 'title' ? 'title' : race.state.phase;
}

function startRace() {
  audio.unlock();
  const seed = seedParam >= 0 ? seedParam + Math.floor(clockNow * 7) : Math.floor(Math.random() * 2147483647);
  race = createRace(createRandom(seed), trackIndex);
  mode = 'race';
  banner = null;
  announce(`Beetle Dash GP — ${TRACK_NAMES[trackIndex]} — countdown`);
}

function switchTrack(dir) {
  trackIndex = (trackIndex + dir + 2) % 2;
  race = createRace(createRandom(1), trackIndex); // fresh backdrop for the new pick
  announce(`Beetle Dash GP — ${TRACK_NAMES[trackIndex]} selected`);
}

function bestLapKey() {
  return `beetle-dash-gp.best.${trackIndex}`;
}

const memBest = [0, 0]; // this visit's best lap per track (storage may be unavailable)

/** The track's record lap: the better of this visit's best and any stored one. */
function trackRecord() {
  const seen = memBest[trackIndex];
  const stored = readStored(bestLapKey());
  if (seen > 0 && stored > 0) return Math.min(seen, stored);
  return seen > 0 ? seen : stored;
}

// ---- UI keys (driving keys live in input.js)
window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.code === 'KeyM') {
    audio.toggleMute();
    announce(audio.muted ? 'Beetle Dash GP — muted' : 'Beetle Dash GP — sound on');
    return;
  }
  if (e.code === 'Enter') {
    if (screen() === SCREEN_TITLE || screen() === SCREEN_RESULTS) startRace();
    return;
  }
  if (e.code === 'KeyR' && mode === 'race') {
    startRace();
    return;
  }
  if (e.code === 'KeyT' && mode === 'race' && race.state.phase === 'results') {
    mode = 'title';
    race = createRace(createRandom(1), trackIndex);
    announce('Beetle Dash GP — title screen');
    return;
  }
  if (screen() === SCREEN_TITLE && (e.code === 'ArrowLeft' || e.code === 'KeyA')) switchTrack(-1);
  if (screen() === SCREEN_TITLE && (e.code === 'ArrowRight' || e.code === 'KeyD')) switchTrack(1);
});

// ---- shot mode: stage once, then paint the frozen frame
if (shotMode) {
  stagedScreen = stageShot(shotName, race);
  announce(`Beetle Dash GP — staged screenshot scene: ${shotName}`);
} else {
  announce('Beetle Dash GP — title screen, press Enter to race');
}

// ---- responsive letterbox scaling
function fit() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}
window.addEventListener('resize', fit);
fit();

function drainSfx() {
  const queue = race.state.sfx;
  for (const ev of queue) {
    audio.play(ev.name);
    if (ev.name === 'lap') banner = { text: 'LAP DONE — KEEP GOING', born: clockNow, now: clockNow };
    if (ev.name === 'finalLap') banner = { text: 'FINAL LAP!', born: clockNow, now: clockNow };
    if (ev.name === 'shortcut') banner = { text: 'DIRT CUT FOUND!', born: clockNow, now: clockNow };
    if (ev.name === 'turbo') banner = { text: 'MINI-TURBO!', born: clockNow, now: clockNow };
  }
  queue.length = 0;
}

function paintWorldAndHud() {
  ctx.fillStyle = '#5c8f43';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  drawWorld(ctx, race.state, clockNow);
  if (banner) banner.now = clockNow;
  drawHud(ctx, race.state, screen(), banner);
  if (race.state.phase === 'results') {
    drawResults(ctx, race.state, input.pointer);
  }
}

function paintTitle() {
  ctx.fillStyle = '#5c8f43';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  drawWorld(ctx, race.state, titleTime);
  ctx.fillStyle = 'rgba(23, 44, 16, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const rec = trackRecord();
  drawTitle(ctx, {
    trackName: TRACK_NAMES[trackIndex],
    trackBlurb: TRACK_BLURBS[trackIndex],
    trackIndex,
    trackCount: 2,
    bestLap: rec > 0 ? clockTime(rec) : '',
    pointer: input.pointer,
    time: titleTime,
  });
}

function handleTitleClick() {
  const click = input.takeClick();
  if (!click) return;
  if (hitButton(BUTTONS.start, click.x, click.y)) {
    startRace();
  } else if (hitButton(BUTTONS.prev, click.x, click.y)) {
    switchTrack(-1);
  } else if (hitButton(BUTTONS.next, click.x, click.y)) {
    switchTrack(1);
  }
}

function handleResultsClick() {
  const click = input.takeClick();
  if (!click) return;
  if (hitButton(BUTTONS.again, click.x, click.y)) {
    startRace();
  } else if (hitButton(BUTTONS.title, click.x, click.y)) {
    mode = 'title';
    race = createRace(createRandom(1), trackIndex);
    announce('Beetle Dash GP — title screen');
  }
}

function updateBestLapStore() {
  const p = race.state.player;
  if (p.bestLap > 0) {
    if (!(memBest[trackIndex] > 0) || p.bestLap < memBest[trackIndex]) {
      memBest[trackIndex] = p.bestLap;
    }
    const prev = readStored(bestLapKey());
    if (!(prev > 0) || p.bestLap < prev) saveStored(bestLapKey(), p.bestLap);
  }
}

function updateEngine() {
  const p = race.state.player;
  const active = mode === 'race' && (race.state.phase === 'racing' || race.state.phase === 'finish');
  audio.setEngine(Math.abs(p.s) / KART.topSpeed, active);
}

let last = 0;
let acc = 0;

function frame(ts) {
  requestAnimationFrame(frame);
  if (!last) {
    last = ts;
    return;
  }
  clockNow = ts / 1000;
  const dt = Math.min((ts - last) / 1000, MAX_FRAME);
  last = ts;

  if (shotMode) {
    paintWorldAndHud();
    paints += 1;
    if (paints >= 2 && window.__shotReady !== true) {
      window.__shotReady = true;
    }
    return;
  }

  if (mode === 'title') {
    titleTime += dt;
    handleTitleClick();
    input.takeUse();
    paintTitle();
    updateEngine();
    return;
  }

  // race mode: fixed-step simulation
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    const ctl = input.controls();
    ctl.use = input.takeUse();
    race.step(STEP, ctl);
    acc -= STEP;
    steps += 1;
  }
  if (steps === 5 && acc > STEP) acc = 0; // shed time after a long stall
  drainSfx();
  handleResultsClick();
  if (race.state.phase === 'results') updateBestLapStore();

  const scr = screen();
  paintWorldAndHud();
  if (race.state.phase === 'results') {
    // results screen re-dims over the frozen world
    drawResults(ctx, race.state, input.pointer);
  }
  updateEngine();
  if (race.state.phase === 'results') {
    announce(`Beetle Dash GP — results: ${race.state.standings.map((r) => r.name).join(', ')}`);
  }
  void scr;
}

requestAnimationFrame(frame);

window.addEventListener('blur', () => {
  input.clear();
  audio.setEngine(0, false);
});

// the boot probe's view into the game
window.__beetle = {
  screen,
  phase,
  race: () => race,
  muted: () => audio.muted,
};
