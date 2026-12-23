// All sound, synthesized live with WebAudio: a two-oscillator engine hum that follows the
// player's speed, blips and whooshes for items, a descending crash for spin-outs, countdown
// beeps, lap chimes and a short victory jingle. Nothing plays before the first key or click
// (browsers insist on a gesture); M toggles mute; and without an AudioContext every call
// quietly does nothing — which is what keeps the headless boot runs silent.

const MUTE_STORE = 'beetle-dash-gp.mute';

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
  let engineSub = null;
  let engineFilter = null;
  let engineGain = null;
  let noiseBuf = null;
  let muted = readMuted();

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.8;
      master.connect(ctx.destination);
      // engine: a saw + a detuned square an octave down, through a lowpass
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 520;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 62;
      engineSub = ctx.createOscillator();
      engineSub.type = 'square';
      engineSub.frequency.value = 31;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.5;
      engineOsc.connect(engineFilter);
      engineSub.connect(subGain);
      subGain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineSub.start();
      // shared noise buffer for whooshes and crunches
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended' && ctx.resume) {
      try {
        ctx.resume();
      } catch {
        // resume can reject while the tab is hidden; the next gesture retries
      }
    }
  }

  function tone(freq0, freq1, dur, type, gain, delay) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(Math.max(30, freq0), t0);
    if (freq1 && freq1 !== freq0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function whoosh(dur, f0, f1, gain, delay) {
    if (!ctx || muted || !noiseBuf) return;
    const t0 = ctx.currentTime + (delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = 1.1;
    filt.frequency.setValueAtTime(f0, t0);
    filt.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.22, t0 + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  const SFX = {
    count: () => tone(660, 660, 0.14, 'square', 0.22),
    go: () => { tone(990, 990, 0.4, 'square', 0.26); tone(1320, 1320, 0.4, 'square', 0.14, 0.02); },
    pickup: () => { tone(620, 880, 0.09, 'square', 0.18); tone(880, 1180, 0.09, 'square', 0.16, 0.07); },
    boost: () => whoosh(0.5, 420, 2100, 0.26),
    turbo: () => { whoosh(0.35, 700, 2400, 0.2); tone(520, 1040, 0.22, 'triangle', 0.14); },
    throw: () => tone(720, 210, 0.22, 'sawtooth', 0.16),
    place: () => tone(240, 160, 0.12, 'triangle', 0.2),
    spin: () => { tone(340, 70, 0.42, 'sawtooth', 0.22); whoosh(0.3, 1600, 300, 0.18); },
    crash: () => { tone(300, 60, 0.5, 'sawtooth', 0.26); whoosh(0.4, 900, 180, 0.24); },
    thud: () => tone(110, 55, 0.16, 'sine', 0.3),
    break: () => { whoosh(0.3, 800, 200, 0.28); tone(160, 60, 0.3, 'square', 0.2); },
    lap: () => { tone(784, 784, 0.1, 'square', 0.16); tone(1046, 1046, 0.16, 'square', 0.16, 0.1); },
    finalLap: () => { tone(784, 784, 0.1, 'square', 0.18); tone(988, 988, 0.1, 'square', 0.18, 0.1); tone(1318, 1318, 0.22, 'square', 0.18, 0.2); },
    shortcut: () => tone(500, 760, 0.14, 'triangle', 0.16),
    finish: () => { tone(659, 659, 0.14, 'square', 0.2); tone(784, 784, 0.14, 'square', 0.2, 0.13); tone(1046, 1046, 0.3, 'square', 0.2, 0.26); },
    win: () => {
      const notes = [523, 659, 784, 1046, 784, 1046, 1318];
      notes.forEach((f, i) => tone(f, f, i === notes.length - 1 ? 0.42 : 0.15, 'square', 0.2, i * 0.13));
    },
    result: () => { tone(523, 523, 0.16, 'square', 0.18); tone(392, 392, 0.28, 'square', 0.18, 0.16); },
    rivalFinish: () => tone(392, 330, 0.2, 'triangle', 0.1),
  };

  return {
    /** Create (or resume) the context on the first user gesture. */
    unlock() {
      if (ensure()) resume();
    },
    play(name) {
      if (!ctx) return;
      resume();
      (SFX[name] || (() => {}))();
    },
    /** Track the player's engine: speed 0..1 (a touch past 1 while boosting). */
    setEngine(speedNorm, active) {
      if (!ctx || !engineOsc) return;
      const t = ctx.currentTime;
      const f = 58 + 168 * Math.max(0, Math.min(1.25, speedNorm));
      engineOsc.frequency.setTargetAtTime(f, t, 0.06);
      engineSub.frequency.setTargetAtTime(f / 2, t, 0.06);
      engineFilter.frequency.setTargetAtTime(420 + 900 * Math.max(0, speedNorm), t, 0.08);
      engineGain.gain.setTargetAtTime(active && !muted ? 0.05 + 0.05 * Math.max(0, speedNorm) : 0, t, 0.12);
    },
    toggleMute() {
      muted = !muted;
      try {
        window.localStorage.setItem(MUTE_STORE, muted ? '1' : '0');
      } catch {
        // storage off: the choice lasts this visit
      }
      if (master) master.gain.value = muted ? 0 : 0.8;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
