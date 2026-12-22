// All sound, synthesized live with WebAudio: a two-oscillator engine hum that follows the player's
// speed, blips and whooshes for items, a descending crash for spin-outs, countdown beeps and a
// short victory jingle. Nothing plays before the first key or click (browsers insist on a
// gesture), M toggles mute, and without an AudioContext every call quietly does nothing — which
// is what keeps the headless screenshot runs silent.
const MUTE_STORE = 'beetle-dash.mute';

function readMuted() {
  try {
    return window.localStorage.getItem(MUTE_STORE) === '1';
  } catch {
    return false;
  }
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;
  let muted = readMuted();

  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
    } catch {
      return;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 400;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 91;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();
  }

  function tone(f0, f1, dur, type, gain, when) {
    if (!ctx) return;
    const t = ctx.currentTime + (when ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f0), t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  return {
    ensure,
    /** `ratio` is the player's speed against their top speed; `rev` blips the idle on the grid. */
    setEngine(ratio, rev) {
      if (!ctx || !engineOsc) return;
      const r = Math.max(0, Math.min(1, ratio));
      const wobble = rev ? Math.sin(ctx.currentTime * 21) * 9 : 0;
      const f = 58 + 118 * r + wobble;
      engineOsc.frequency.value = f;
      engineOsc2.frequency.value = f * 1.52 + 3;
      engineFilter.frequency.value = 260 + 950 * r;
      engineGain.gain.value = (0.035 + 0.085 * r) * (rev ? 1.3 : 1);
    },
    blip() {
      tone(880, 1500, 0.09, 'square', 0.22);
    },
    throw() {
      tone(560, 190, 0.18, 'square', 0.2);
    },
    splash() {
      tone(920, 300, 0.2, 'sine', 0.26);
    },
    boost() {
      tone(160, 950, 0.42, 'sawtooth', 0.28);
    },
    crash() {
      tone(340, 60, 0.45, 'sawtooth', 0.32);
      tone(225, 45, 0.4, 'square', 0.2);
    },
    beep(low) {
      tone(low ? 640 : 960, low ? 640 : 960, low ? 0.14 : 0.5, 'square', 0.3);
    },
    thud() {
      tone(130, 55, 0.12, 'sine', 0.4);
    },
    jingle() {
      const notes = [523, 659, 784, 1047, 784, 1319];
      for (let i = 0; i < notes.length; i += 1) {
        tone(notes[i], notes[i], 0.16, 'square', 0.2, i * 0.13);
        tone(notes[i] / 2, notes[i] / 2, 0.16, 'triangle', 0.16, i * 0.13);
      }
    },
    toggleMute() {
      muted = !muted;
      try {
        window.localStorage.setItem(MUTE_STORE, muted ? '1' : '0');
      } catch {
        // Storage can be off (private windows): the choice then lasts this visit only.
      }
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
