// A tiny deterministic RNG. Every random draw inside the simulation — item rolls, box
// contents, AI quirks — comes from one of these, seeded per race, so a seed always replays
// the exact same grand prix. (Render-only sparkle may do as it likes; the sim may not.)

export function createRandom(seed) {
  // mulberry32: 32-bit state, well mixed, cheap, and fully reproducible across runs.
  let a = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    seed,
    /** Uniform float in [0, 1). */
    next,
    /** Uniform float in [lo, hi). */
    range: (lo, hi) => lo + next() * (hi - lo),
    /** Uniform integer in [0, n). */
    int: (n) => Math.floor(next() * n),
    /** Random element of an array. */
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    /** Index into a weight list (weights need not sum to exactly 1). */
    weighted: (weights) => {
      let r = next() * weights.reduce((s, w) => s + w, 0);
      for (let i = 0; i < weights.length; i += 1) {
        r -= weights[i];
        if (r < 0) return i;
      }
      return weights.length - 1;
    },
  };
}
