// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), the renderer paints world, HUD and screen, and
// the audio tracks the player's engine. The game moves across five screens: title, countdown,
// racing, finish banner and results.
//
// ?seed=N fixes the race's randomness and ?track=1 picks Thistle Rush. ?shot=NAME (title, grid,
// race, items, finish) stages a deterministic screenshot scene instead of running the loop, paints
// it twice and sets window.__shotReady.
import { STEP, KART, TRACK_KEY, ORDINALS } from './config.js';
import { createRandom } from './random.js';
import {
  createInput, A_CONFIRM, A_ITEM, A_LEFT, A_MUTE, A_RESTART, A_RIGHT,
} from './input.js';
import {
  createRace, EV_BEEP, EV_GO, EV_LAP, EV_FINAL, EV_PICKUP, EV_BOOST,
  EV_SPIN, EV_WALL, EV_SPLASH, EV_BREAK, EV_FINISH,
} from './race.js';
import { I_BOOST, I_THROW } from './items.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import {
  SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACING, SCREEN_FINISH, SCREEN_RESULTS,
  drawTitle, drawCountdown, drawBanner, drawResults, BUTTONS, hitButton,
} from './screens.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const trackParam = Number.parseInt(params.get('track') ?? '', 10);

function readStored(key, fallback) {
  try {
    const v = Number.parseInt(window.localStorage.getItem(key) ?? '', 10);
    return Number.isInteger(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function saveStored(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the choice then lasts this visit only.
  }
}

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);
const hud = createHud();
let trackIndex = Number.isInteger(trackParam) ? Math.abs(trackParam) % 2 : readStored(TRACK_KEY, 0);
let race = createRace(createRandom(seed + trackIndex * 7919), trackIndex);
let screen = SCREEN_TITLE;
let input = null;

// A small hook for headless checks: the current screen and the live race.
window.__beetle = {
  screen: () => screen,
  phase: () => race.state.phase,
  muted: () => audio.isMuted(),
  race: () => race,
};

function announce(message) {
  status.textContent = message;
}

function startRace() {
  race.reset();
  screen = SCREEN_COUNTDOWN;
  announce('Countdown: three, two, one, go.');
}

function switchTrack(dir) {
  trackIndex = (trackIndex + dir + 2) % 2;
  saveStored(TRACK_KEY, trackIndex);
  race = createRace(createRandom(seed + trackIndex * 7919), trackIndex);
  announce(`Track: ${race.state.track.name}. ${race.state.track.blurb}`);
}

function handleEvents(events) {
  if (events & EV_BEEP) audio.beep(!(events & EV_GO));
  if (events & EV_GO) announce('Go!');
  if (events & EV_LAP) announce(`Lap ${Math.min(race.state.player.lapsDone + 1, 3)} of 3.`);
  if (events & EV_FINAL) announce('Final lap!');
  if (events & EV_PICKUP) audio.blip();
  if (events & EV_BOOST) audio.boost();
  if (events & EV_SPIN) audio.crash();
  if (events & EV_WALL) audio.thud();
  if (events & EV_SPLASH) audio.splash();
  if (events & EV_BREAK) audio.thud();
  if (events & EV_FINISH) {
    audio.jingle();
    announce(`Finish! You placed ${ORDINALS[race.state.player.rank - 1]}.`);
  }
}

function phaseScreen(phase) {
  if (phase === 'countdown') return SCREEN_COUNTDOWN;
  if (phase === 'racing') return SCREEN_RACING;
  if (phase === 'finish') return SCREEN_FINISH;
  return SCREEN_RESULTS;
}

function paintFrame() {
  const ctx = renderer.prepare();
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, trackIndex, input ? input.pointer : null);
    return;
  }
  const state = race.state;
  const clock = state.raceTime + state.countT;
  renderer.drawWorld(state, clock);
  if (screen === SCREEN_COUNTDOWN) {
    hud.draw(ctx, state, clock);
    drawCountdown(ctx, state.countT);
  } else if (screen === SCREEN_RACING) {
    hud.draw(ctx, state, clock);
  } else if (screen === SCREEN_FINISH) {
    hud.draw(ctx, state, clock);
    drawBanner(ctx, state);
  } else if (screen === SCREEN_RESULTS) {
    drawResults(ctx, state, input ? input.pointer : null);
  }
}

function runShot(name) {
  screen = stageShot(name, race);
  const p = race.state.player;
  renderer.snapCamera(p.x, p.y);
  let painted = 0;
  function paint() {
    paintFrame();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += frameDt;
    const actions = input.takeActions();
    const click = input.takePointerClick();
    if (actions !== 0 || click) audio.ensure();
    if (actions & A_MUTE) announce(audio.toggleMute() ? 'Sound off.' : 'Sound on.');

    if (screen === SCREEN_TITLE) {
      if (actions & A_LEFT) switchTrack(-1);
      if (actions & A_RIGHT) switchTrack(1);
      let started = (actions & A_CONFIRM) !== 0;
      if (click) {
        if (hitButton(BUTTONS.start, input.pointer.x, input.pointer.y)) started = true;
        else if (hitButton(BUTTONS.prev, input.pointer.x, input.pointer.y)) switchTrack(-1);
        else if (hitButton(BUTTONS.next, input.pointer.x, input.pointer.y)) switchTrack(1);
      }
      if (started) startRace();
    } else if (screen === SCREEN_RESULTS) {
      if ((actions & (A_RESTART | A_CONFIRM))
        || (click && hitButton(BUTTONS.again, input.pointer.x, input.pointer.y))) startRace();
    } else {
      if (actions & A_RESTART) startRace();
      while (accumulator >= STEP && screen !== SCREEN_RESULTS) {
        const events = race.step(STEP, input.controls());
        handleEvents(events);
        accumulator -= STEP;
        if (race.state.phase === 'results') {
          screen = SCREEN_RESULTS;
          accumulator = 0;
          announce(`Results: you placed ${ORDINALS[race.state.player.rank - 1]}. Press R to race again.`);
        }
      }
      if (screen !== SCREEN_RESULTS) screen = phaseScreen(race.state.phase);
      if ((actions & A_ITEM) && race.state.phase === 'racing') {
        const flags = race.usePlayerItem();
        if (flags & I_BOOST) audio.boost();
        else if (flags & I_THROW) audio.throw();
        else if (flags) audio.blip();
      }
    }

    if (screen === SCREEN_COUNTDOWN) {
      audio.setEngine(0.22 + 0.1 * Math.sin(now * 0.012), true);
    } else if (screen === SCREEN_RACING || screen === SCREEN_FINISH) {
      audio.setEngine(Math.min(1, Math.abs(race.state.player.s) / KART.topSpeed), race.state.player.boost > 0);
    } else {
      audio.setEngine(0, false);
    }

    if (screen !== SCREEN_TITLE) {
      const p = race.state.player;
      renderer.moveCamera(frameDt, p.x, p.y, Math.cos(p.phi) * p.s, Math.sin(p.phi) * p.s);
    }
    paintFrame();
  }

  announce('Beetle Dash GP. Press Enter or click START RACE.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
