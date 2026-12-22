// Shared DOM stubs for the headless boot tests: a canvas whose 2D context answers every call
// through a Proxy, a manual requestAnimationFrame pump, a fake localStorage, and listener
// recording so tests can fire synthetic key and click events at the real boot() path.
export function installDom(query) {
  const listeners = { window: {}, document: {}, canvas: {} };

  function addListener(map) {
    return (type, fn) => {
      (map[type] ??= []).push(fn);
    };
  }

  const statusStub = { textContent: '' };
  const canvasStub = {
    width: 1280,
    height: 720,
    style: {},
    getContext: () => new Proxy({}, {
      get(target, prop) {
        if (prop === 'canvas') return canvasStub;
        if (prop in target) return target[prop];
        return (...args) => {
          if (prop === 'measureText') return { width: 10 };
          return undefined;
        };
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    }),
    addEventListener: addListener(listeners.canvas),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
  };

  let rafQueue = [];
  const storage = new Map();

  // The renderer builds its track geometry as Path2D objects; a bare class is enough here —
  // every ctx call that would paint one is a no-op on the Proxy context.
  globalThis.Path2D = class {
    moveTo() {}
    lineTo() {}
    closePath() {}
    arc() {}
    rect() {}
  };

  globalThis.window = {
    location: { search: query },
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    addEventListener: addListener(listeners.window),
    removeEventListener: () => {},
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    AudioContext: undefined,
    webkitAudioContext: undefined,
  };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvasStub : statusStub),
    addEventListener: addListener(listeners.document),
    hidden: false,
    title: '',
  };
  globalThis.requestAnimationFrame = (fn) => {
    rafQueue.push(fn);
    return rafQueue.length;
  };

  let clock = 1000;
  return {
    canvas: canvasStub,
    status: statusStub,
    listeners,
    fire(map, type, event) {
      for (const fn of map[type] ?? []) fn(event);
    },
    key(code) {
      this.fire(listeners.window, 'keydown', { code, repeat: false, preventDefault() {} });
    },
    /** Advance the frame pump n frames at 60 fps. */
    pump(n) {
      for (let i = 0; i < n; i += 1) {
        clock += 1000 / 60;
        const q = rafQueue;
        rafQueue = [];
        for (const fn of q) fn(clock);
      }
    },
  };
}
