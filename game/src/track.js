// The garden circuits. Each track is a closed centreline laid through hand-placed control
// points (uniform Catmull-Rom, so every bend keeps a sane radius), resampled to even
// TRACK.spacing arcs. Each lap carries one hairpin detour; a dirt shortcut cuts straight
// across the detour's neck — branching from the road's inner edge and merging back past it.
// Slower surface, far shorter way, and the entrance sits at the road's edge: you find it by
// trying.
//
// This module is pure geometry and simulation data: no canvas objects, so the rule tests can
// run it in plain Node. The renderer builds its paint geometry from this data on its own.

import { TRACK, WORLD } from './config.js';
import { createRandom } from './random.js';

const TAU = Math.PI * 2;

/** Wrapped angle difference to-go: b - a in (-PI, PI]. */
export function angDiff(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/* ---------------------------------------------------------------- centreline building */

/** Dense points along a closed centripetal Catmull-Rom loop through `ctrl` (Barry–Goldman
 * interpolation on sqrt-chord knots): bends stay true to their designed radius with no
 * cusps or overshoot where control points are unevenly spaced — hairpins included. */
function catmullClosed(ctrl, per) {
  const n = ctrl.length;
  const knots = [0];
  for (let i = 1; i <= n + 2; i += 1) {
    const a = ctrl[(i - 1) % n];
    const b = ctrl[i % n];
    knots.push(knots[i - 1] + Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  }
  const dense = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = ctrl[(i - 1 + n) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    const t0 = knots[i];
    const t1 = knots[i + 1];
    const t2 = knots[i + 2];
    const t3 = knots[i + 3];
    for (let j = 0; j < per; j += 1) {
      const t = t1 + ((t2 - t1) * j) / per;
      const lerp = (a, b, ta, tb) => {
        const span = tb - ta || 1;
        const f = (t - ta) / span;
        return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f };
      };
      const a1 = lerp(p0, p1, t0, t1);
      const a2 = lerp(p1, p2, t1, t2);
      const a3 = lerp(p2, p3, t2, t3);
      const b1 = lerp([a1.x, a1.y], [a2.x, a2.y], t0, t2);
      const b2 = lerp([a2.x, a2.y], [a3.x, a3.y], t1, t3);
      const c = lerp([b1.x, b1.y], [b2.x, b2.y], t1, t2);
      dense.push(c);
    }
  }
  return dense;
}

/** Resample a raw closed polyline into uniformly spaced samples (arc = index * spacing). */
function resampleClosed(raw, spacing) {
  const m = raw.length;
  const cum = new Float64Array(m + 1);
  for (let k = 0; k < m; k += 1) {
    const a = raw[k];
    const b = raw[(k + 1) % m];
    cum[k + 1] = cum[k] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const total = cum[m];
  const n = Math.max(8, Math.round(total / spacing));
  const pts = new Array(n);
  let seg = 0;
  for (let i = 0; i < n; i += 1) {
    const target = (i / n) * total;
    while (seg < m - 1 && cum[seg + 1] < target) seg += 1;
    const a = raw[seg];
    const b = raw[(seg + 1) % m];
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (target - cum[seg]) / span;
    pts[i] = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, tx: 0, ty: 0, nx: 0, ny: 0, k: 0, w: 0 };
  }
  return { pts, length: n * spacing };
}

/** Resample an OPEN polyline (the dirt cut) into samples spaced `spacing` apart, keeping the
 * exact endpoints. Returns the samples plus the arc length from first to last. */
function resampleOpen(raw, spacing) {
  const m = raw.length;
  const cum = [0];
  for (let k = 1; k < m; k += 1) cum.push(cum[k - 1] + Math.hypot(raw[k].x - raw[k - 1].x, raw[k].y - raw[k - 1].y));
  const total = cum[m - 1];
  const pts = [];
  let seg = 0;
  for (let target = 0; target <= total - spacing * 0.5; target += spacing) {
    while (seg < m - 2 && cum[seg + 1] < target) seg += 1;
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = Math.min(1, Math.max(0, (target - cum[seg]) / span));
    pts.push({
      x: raw[seg].x + (raw[seg + 1].x - raw[seg].x) * f,
      y: raw[seg].y + (raw[seg + 1].y - raw[seg].y) * f,
      tx: 0, ty: 0, nx: 0, ny: 0, k: 0, w: 0,
    });
  }
  const last = raw[m - 1];
  pts.push({ x: last.x, y: last.y, tx: 0, ty: 0, nx: 0, ny: 0, k: 0, w: 0 });
  return { pts, length: (pts.length - 1) * spacing };
}

/** Tangent, normal and curvature per sample (central differences over the loop). */
function meshTangents(pts, spacing, closed) {
  const n = pts.length;
  const back = closed ? 1 : 0; // open paths (the dirt) use one-sided ends
  for (let i = 0; i < n; i += 1) {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const m = Math.hypot(tx, ty) || 1;
    pts[i].tx = tx / m;
    pts[i].ty = ty / m;
    pts[i].nx = -pts[i].ty;
    pts[i].ny = pts[i].tx;
  }
  const reach = 5;
  for (let i = 0; i < n; i += 1) {
    const q = closed ? (i - reach + n) % n : Math.max(0, i - reach);
    const j = closed ? (i + reach) % n : Math.min(n - 1, i + reach);
    const turn = Math.abs(angDiff(Math.atan2(pts[q].ty, pts[q].tx), Math.atan2(pts[j].ty, pts[j].tx)));
    pts[i].k = turn / Math.max(1e-6, Math.abs(j - q) * spacing);
  }
}

/** Index of the sample whose neighbourhood is the straightest racing surface. */
function straightestIndex(pts) {
  const n = pts.length;
  let bestI = 0;
  let bestV = Infinity;
  for (let i = 0; i < n; i += 1) {
    let worst = 0;
    for (let j = -11; j <= 11; j += 1) worst = Math.max(worst, pts[(i + j + n) % n].k);
    if (worst < bestV) {
      bestV = worst;
      bestI = i;
    }
  }
  return bestI;
}

/* ------------------------------------------------------------------- the dirt cut */

/** Build the shortcut across the detour's mouth: a cubic bezier from the road's edge at the
 * entry shoulder to the road's edge at the exit shoulder, handled toward the mouth's middle
 * so the ends leave the road gently and the middle bows across the open lawn. */
function buildShortcut(main, spec) {
  const spacing = TRACK.spacing;
  const probe = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };
  const arcNearest = (px, py) => {
    const i = nearestSample(main, 0, px, py, -1, 0);
    return i * spacing;
  };
  const fromArc = arcNearest(spec.short.approach[0], spec.short.approach[1]);
  let toArc = arcNearest(spec.short.rejoin[0], spec.short.rejoin[1]);
  while (toArc <= fromArc + 200) toArc += main.length; // guard against a wrap between them
  toArc = ((toArc % main.length) + main.length) % main.length;

  // road-edge points at both shoulders, on the side that faces the mouth
  const edgeAt = (arc) => {
    pointAt(main, 0, arc, probe);
    const dx = spec.short.anchor[0] - probe.x;
    const dy = spec.short.anchor[1] - probe.y;
    const side = (dx * probe.nx + dy * probe.ny) >= 0 ? 1 : -1;
    const off = TRACK.halfWidth - 18;
    return { x: probe.x + probe.nx * side * off, y: probe.y + probe.ny * side * off };
  };
  const a = edgeAt(fromArc);
  const b = edgeAt(toArc);
  // mouth middle, bowed a little toward the anchor
  const mid = {
    x: (a.x + b.x) / 2 + (spec.short.anchor[0] - (a.x + b.x) / 2) * 0.18,
    y: (a.y + b.y) / 2 + (spec.short.anchor[1] - (a.y + b.y) / 2) * 0.18,
  };
  const c1 = { x: a.x + (mid.x - a.x) * 0.6, y: a.y + (mid.y - a.y) * 0.6 };
  const c2 = { x: b.x + (mid.x - b.x) * 0.6, y: b.y + (mid.y - b.y) * 0.6 };

  const raw = [];
  const STEPS = 160;
  for (let s = 0; s <= STEPS; s += 1) {
    const t = s / STEPS;
    const u = 1 - t;
    const w0 = u * u * u;
    const w1 = 3 * u * u * t;
    const w2 = 3 * u * t * t;
    const w3 = t * t * t;
    raw.push({
      x: w0 * a.x + w1 * c1.x + w2 * c2.x + w3 * b.x,
      y: w0 * a.y + w1 * c1.y + w2 * c2.y + w3 * b.y,
    });
  }
  const path = resampleOpen(raw, spacing);
  meshTangents(path.pts, spacing, false);
  return {
    pts: path.pts,
    length: path.length,
    fromArc,
    toArc,
    entrance: path.pts[0],
    exit: path.pts[path.pts.length - 1],
  };
}

/* ------------------------------------------------------------------- decor scatter */

/** Flowers, tufts, bushes and pebbles, rejection-sampled onto the lawn away from both paths. */
function scatterDecor(main, short, spec) {
  const rng = createRandom(spec.decorSeed);
  const clearOf = (x, y, px, py, pad) => Math.hypot(x - px, y - py) >= pad;
  const decor = [];
  const tryPlace = (kind, count, pad, size) => {
    let guard = count * 60;
    let placed = 0;
    while (placed < count && guard > 0) {
      guard -= 1;
      const x = rng.range(90, WORLD.width - 90);
      const y = rng.range(90, WORLD.height - 90);
      const i = nearestSample(main, 0, x, y, -1, 0);
      if (!clearOf(x, y, main.pts[i].x, main.pts[i].y, TRACK.halfWidth + pad)) continue;
      const j = nearestSample({ pts: short.pts }, 0, x, y, -1, 0);
      if (short.pts.length > 1 && !clearOf(x, y, short.pts[j].x, short.pts[j].y, TRACK.shortcutHalf + Math.round(pad * 0.6))) continue;
      let near = false;
      for (const d of decor) {
        if (Math.hypot(d.x - x, d.y - y) < size * 2.2) {
          near = true;
          break;
        }
      }
      if (near) continue;
      decor.push({ kind, x, y, s: rng.range(0.75, 1.3), v: rng.next() });
      placed += 1;
    }
  };
  tryPlace('bush', spec.flora.bushes, 64, 34);
  tryPlace('bed', spec.flora.beds, 54, 30);
  tryPlace('stone', spec.flora.stones, 48, 14);
  tryPlace('tuft', spec.flora.tufts, 42, 10);
  tryPlace('flower', spec.flora.flowers, 40, 6);
  return decor;
}

/* ------------------------------------------------------------------- track factory */

const GRID_SLOTS = 6;

function buildTrack(spec) {
  const spacing = TRACK.spacing;
  const main = resampleClosed(catmullClosed(spec.ctrl, 48), spacing);
  meshTangents(main.pts, spacing, true);

  // start/finish on the straightest stretch; everything else is measured from there
  const straight = straightestIndex(main.pts);
  main.pts = main.pts.slice(straight).concat(main.pts.slice(0, straight));

  const short = buildShortcut(main, spec);
  const decor = scatterDecor(main, short, spec);

  // checkpoints: fractions of the lap, snapped to samples, kept clear of the cut and the line
  const cps = spec.cps.map((f) => Math.round((f * main.length) / spacing) * spacing).sort((a, b) => a - b);
  const lo = short.fromArc + 200;
  const hi = short.toArc - 200;
  for (let i = 0; i < cps.length; i += 1) {
    if (cps[i] >= lo && cps[i] <= hi) cps[i] = hi + spacing; // shove it past the cut's exit margin
  }
  cps.sort((a, b) => a - b);
  for (let i = 1; i < cps.length; i += 1) {
    while (cps[i] <= cps[i - 1]) cps[i] += spacing; // never let two share a sample
  }

  // starting grid: three rows of two, just behind the line, either side of the centreline
  const grid = [];
  for (let i = 0; i < GRID_SLOTS; i += 1) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const arc = main.length - 60 - 50 * row;
    const spot = pointAt(main, 0, arc, { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 });
    const lateral = col === 0 ? -35 : 35;
    grid.push({
      x: spot.x + spot.nx * lateral,
      y: spot.y + spot.ny * lateral,
      arc,
      lateral,
      heading: Math.atan2(spot.ty, spot.tx),
    });
  }

  // item boxes along the road, all near the racing line so anyone can take them
  const boxes = spec.boxes.map((f) => {
    const arc = Math.round((f * main.length) / spacing) * spacing;
    const spot = pointAt(main, 0, arc, { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 });
    return { x: spot.x, y: spot.y, arc, lateral: 0 };
  });

  return {
    name: spec.name,
    blurb: spec.blurb,
    theme: spec.theme,
    cx: spec.cx,
    cy: spec.cy,
    pts: main.pts,
    n: main.pts.length,
    length: main.length,
    short,
    cps,
    grid,
    boxes,
    decor,
  };
}

/** Interpolate a spot (position, tangent, normal, half width) at an arc along a path.
 * pathId 0 is the road; pathId 1 is the dirt cut. Road arcs wrap, dirt arcs clamp. */
export function pointAt(track, pathId, arc, spot) {
  const isDirt = pathId === 1;
  const pts = isDirt ? track.short.pts : track.pts;
  const n = pts.length;
  const a = isDirt
    ? Math.min(track.short.length, Math.max(0, arc))
    : ((arc % track.length) + track.length) % track.length;
  const i = isDirt
    ? Math.min(n - 2, Math.max(0, Math.floor(a / TRACK.spacing)))
    : Math.min(n - 1, Math.floor(a / TRACK.spacing));
  const j = isDirt ? Math.min(n - 1, i + 1) : (i + 1) % n;
  const f = Math.min(1, Math.max(0, (a - i * TRACK.spacing) / TRACK.spacing));
  const p = pts[i];
  const q = pts[j];
  spot.x = p.x + (q.x - p.x) * f;
  spot.y = p.y + (q.y - p.y) * f;
  let tx = p.tx + (q.tx - p.tx) * f;
  let ty = p.ty + (q.ty - p.ty) * f;
  const m = Math.hypot(tx, ty) || 1;
  tx /= m;
  ty /= m;
  spot.tx = tx;
  spot.ty = ty;
  spot.nx = -ty;
  spot.ny = tx;
  spot.w = isDirt ? TRACK.shortcutHalf : TRACK.halfWidth;
  return spot;
}

/** Nearest centreline sample to a point. With a hint, searches a local window and only pays
 * for a full scan when the kart has teleported or gone walkabout (window came up empty). */
export function nearestSample(track, pathId, x, y, hint, stride) {
  const pts = pathId === 1 ? track.short.pts : track.pts;
  const n = pts.length;
  if (hint >= 0 && stride > 0 && n > 0) {
    let bi = ((hint % n) + n) % n;
    let bd = Infinity;
    for (let o = -stride; o <= stride; o += 1) {
      const i = ((hint + o) % n + n) % n;
      const dx = x - pts[i].x;
      const dy = y - pts[i].y;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    const reach = stride * TRACK.spacing;
    if (bd <= reach * reach) return bi;
  }
  let bi = 0;
  let bd = Infinity;
  for (let i = 0; i < n; i += 1) {
    const dx = x - pts[i].x;
    const dy = y - pts[i].y;
    const d = dx * dx + dy * dy;
    if (d < bd) {
      bd = d;
      bi = i;
    }
  }
  return bi;
}

/** Arc position and squared distance of sample i (arc = index * spacing on both paths). */
export function arcNear(track, pathId, i, x, y) {
  const pts = pathId === 1 ? track.short.pts : track.pts;
  const p = pts[i];
  const dx = x - p.x;
  const dy = y - p.y;
  return { arc: i * TRACK.spacing, dist2: dx * dx + dy * dy };
}

/** Sharpest bend over the next `span` px of a path from `arc` — the AI brakes on this. */
export function curvatureAhead(track, pathId, arc, span) {
  const pts = pathId === 1 ? track.short.pts : track.pts;
  const limit = pathId === 1 ? track.short.length : track.length;
  const step = TRACK.spacing * 2;
  let worst = 0;
  for (let a = arc; a <= arc + span; a += step) {
    const aa = pathId === 1 ? Math.min(a, limit - 1e-6) : ((a % limit) + limit) % limit;
    const i = Math.min(pts.length - 1, Math.max(0, Math.floor(aa / TRACK.spacing)));
    if (pts[i].k > worst) worst = pts[i].k;
  }
  return worst;
}

/* ------------------------------------------------------------------- the two tracks */
/* Control points run in travel order; the loop closes back to the first. Each track's
 * short spec names the road just before the detour (approach), just after it (rejoin), a
 * point inside the neck (anchor, which side the dirt hugs) and the bezier's control point. */

const SPECS = [
  {
    name: 'Clover Loop',
    blurb: 'a gentle parade ring with one clover-cut stab across the east inlet',
    theme: { grass: '#7fbf5a', grassAlt: '#8fcc66', road: '#cdb489', roadEdge: '#a58a5f', dirt: '#c2a074', dirtEdge: '#8f7448', bloom: '#f5f9ef' },
    cx: 1650, cy: 1550,
    ctrl: [
      [1650, 2600], [2050, 2590], [2440, 2500], [2760, 2330],
      [2930, 2120], [2990, 1900], [2900, 1760], [2620, 1700],
      [2350, 1690], [2230, 1600], [2200, 1400], [2230, 1210],
      [2350, 1120], [2620, 1110], [2890, 1050], [2990, 900],
      [2900, 680], [2400, 560], [1650, 600], [950, 700],
      [640, 980], [520, 1400], [620, 1850], [830, 2210],
      [1010, 2430],
    ],
    short: {
      approach: [2900, 1770],
      rejoin: [2895, 1045],
      anchor: [2890, 1400],
    },
    cps: [0.1, 0.35, 0.87, 0.95],
    boxes: [0.06, 0.13, 0.2, 0.27, 0.34, 0.44, 0.52, 0.6, 0.68, 0.755, 0.83, 0.905],
    decorSeed: 1101,
    flora: { bushes: 34, beds: 26, stones: 18, tufts: 150, flowers: 210 },
  },
  {
    name: 'Thistle Rush',
    blurb: 'a long thorny gallop with one brambles spur up the north bed',
    theme: { grass: '#6fae52', grassAlt: '#7dbc5f', road: '#c3ab84', roadEdge: '#98805a', dirt: '#b5956c', dirtEdge: '#846a44', bloom: '#eef7e8' },
    cx: 1600, cy: 1560,
    ctrl: [
      [1050, 2300], [1700, 2400], [2350, 2330], [2830, 2100],
      [2980, 1800], [2910, 1420], [2740, 1060], [2600, 930],
      [2440, 810], [2420, 580], [2380, 340], [2260, 230],
      [2020, 210], [1790, 270], [1660, 420], [1650, 640],
      [1620, 810], [1550, 895], [1390, 915], [1200, 840],
      [950, 950], [700, 1180], [580, 1520], [700, 1880],
      [880, 2150],
    ],
    short: {
      approach: [2415, 810],
      rejoin: [1500, 900],
      anchor: [2080, 860],
    },
    cps: [0.12, 0.3, 0.75, 0.9],
    boxes: [0.06, 0.13, 0.2, 0.27, 0.34, 0.41, 0.52, 0.6, 0.68, 0.76, 0.84, 0.92],
    decorSeed: 2903,
    flora: { bushes: 40, beds: 22, stones: 20, tufts: 160, flowers: 190 },
  },
];

const cache = new Map();

/** Track 0 is Clover Loop, track 1 is Thistle Rush. Built once, cached forever. */
export function getTrack(index) {
  const i = ((index % SPECS.length) + SPECS.length) % SPECS.length;
  if (!cache.has(i)) cache.set(i, buildTrack(SPECS[i]));
  return cache.get(i);
}

export const TRACK_COUNT = SPECS.length;
