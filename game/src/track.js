// Track geometry: two sunny garden circuits (Clover Loop and Thistle Rush), each drawn through
// hand-placed control points (Catmull-Rom, so every bend keeps a sane radius) with one deep
// hairpin spur, resampled to even arc spacing. The dirt shortcut is a straight cut across the
// hairpin's neck — close in the garden, a fifth of a lap along the road. Plain numbers built once
// at boot: no drawing and no browser in here.
import { TRACK, GRID, BOX } from './config.js';

export const TRACK_COUNT = 2;

export const TRACKS = [
  {
    name: 'Clover Loop',
    blurb: 'A breezy cloverleaf with a hairpin stab into the flower beds.',
    ctrl: [
      [1150, 2040], [1800, 2075], [2450, 2020], [2980, 1840], [3300, 1480],
      [3240, 1020], [2960, 690], [2660, 625], [2540, 675], [2490, 795],
      [2490, 1010], [2425, 1180], [2268, 1232], [2110, 1180], [2045, 1010],
      [2045, 770], [1995, 650], [1875, 600], [1700, 590], [1450, 555],
      [1030, 620], [760, 900], [650, 1280], [700, 1620], [840, 1880],
    ],
  },
  {
    name: 'Thistle Rush',
    blurb: 'Prickly hairpins and a wandering stab through the wild flower patch.',
    ctrl: [
      [1400, 2045], [2100, 2050], [2700, 1995], [3120, 1830], [3340, 1430],
      [3260, 980], [2960, 660], [2420, 575], [1880, 640], [1400, 570],
      [1015, 640], [845, 710], [775, 880], [845, 1050], [1015, 1120],
      [1160, 1120], [1308, 1182], [1370, 1330], [1308, 1478], [1160, 1540],
      [1015, 1540], [845, 1610], [775, 1800], [845, 1970], [1015, 2040],
    ],
  },
];

const cache = new Array(TRACK_COUNT);

function angDiff(a, b) {
  return ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
}

/** Dense points along a closed centripetal Catmull-Rom spline through `ctrl` (Barry-Goldman
 * interpolation on sqrt-length knots): bends keep close to their designed radius, with no
 * overshoot where control points are unevenly spaced. */
function smoothLoop(ctrl, per) {
  const dense = [];
  const n = ctrl.length;
  // Knots wrap the closed loop, so the last segments' neighbour knots (up to n+2) exist too.
  const knots = [0];
  for (let i = 1; i <= n + 2; i += 1) {
    const a = ctrl[(i - 1) % n];
    const b = ctrl[i % n];
    knots.push(knots[i - 1] + Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  }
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
      const t = t1 + (t2 - t1) * (j / per);
      const a1x = p0[0] + (p1[0] - p0[0]) * ((t - t0) / (t1 - t0));
      const a1y = p0[1] + (p1[1] - p0[1]) * ((t - t0) / (t1 - t0));
      const a2x = p1[0] + (p2[0] - p1[0]) * ((t - t1) / (t2 - t1));
      const a2y = p1[1] + (p2[1] - p1[1]) * ((t - t1) / (t2 - t1));
      const a3x = p2[0] + (p3[0] - p2[0]) * ((t - t2) / (t3 - t2));
      const a3y = p2[1] + (p3[1] - p2[1]) * ((t - t2) / (t3 - t2));
      const b1x = a1x + (a2x - a1x) * ((t - t0) / (t2 - t0));
      const b1y = a1y + (a2y - a1y) * ((t - t0) / (t2 - t0));
      const b2x = a2x + (a3x - a2x) * ((t - t1) / (t3 - t1));
      const b2y = a2y + (a3y - a2y) * ((t - t1) / (t3 - t1));
      dense.push({
        x: b1x + (b2x - b1x) * ((t - t1) / (t2 - t1)),
        y: b1y + (b2y - b1y) * ((t - t1) / (t2 - t1)),
      });
    }
  }
  return dense;
}

/** Evenly spaced samples along a closed polyline (wraps) or an open one (clamps the ends). */
function resample(points, spacing, closed) {
  const count = points.length;
  const lengths = [0];
  for (let i = 1; i <= count; i += 1) {
    const a = points[i - 1];
    const b = points[i % count];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = closed ? lengths[count] : lengths[count] - Math.hypot(
    points[count - 1].x - points[0].x, points[count - 1].y - points[0].y,
  );
  const n = Math.max(8, Math.round(total / spacing) + (closed ? 0 : 1));
  const step = total / (closed ? n : n - 1);
  const out = [];
  let seg = 0;
  for (let i = 0; i < n; i += 1) {
    const target = i * step;
    while (seg < count - 1 && lengths[seg + 1] < target) seg += 1;
    const segStart = lengths[seg];
    const segEnd = lengths[seg + 1];
    const t = segEnd > segStart ? (target - segStart) / (segEnd - segStart) : 0;
    const a = points[seg];
    const b = points[(seg + 1) % count];
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx: 0, ty: 0, nx: 0, ny: 0, s: i * step, w: TRACK.halfWidth });
  }
  return out;
}

function fillFrames(samples, closed, halfWidth) {
  const n = samples.length;
  for (let i = 0; i < n; i += 1) {
    const prev = samples[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = samples[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const p = samples[i];
    p.tx = tx;
    p.ty = ty;
    p.nx = -ty;
    p.ny = tx;
    p.w = halfWidth;
  }
}

function buildTrack(index) {
  const meta = TRACKS[index];

  // The main road: a closed Catmull-Rom loop through the control points, resampled to 8px arcs.
  const coarse = smoothLoop(meta.ctrl, 28);
  const pts = resample(coarse, TRACK.spacing, true);
  fillFrames(pts, true, TRACK.halfWidth);
  const n = pts.length;
  const length = n * TRACK.spacing;

  // A wider ribbon on the start straight, easing back to the normal width within a few bends.
  for (const p of pts) {
    const d = Math.min(p.s, length - p.s);
    const blend = Math.max(0, 1 - d / 300);
    p.w = TRACK.halfWidth + (TRACK.startHalfWidth - TRACK.halfWidth) * blend;
  }

  let cx = 0;
  let cy = 0;
  for (const p of pts) {
    cx += p.x;
    cy += p.y;
  }
  cx /= n;
  cy /= n;

  // The dirt shortcut: find the tightest "neck" on the lap — two points on the road that are close
  // together in the garden but 0.13–0.26 of a lap apart along it — and cut straight across with
  // eased ends. The cut must stay clear of every other stretch of road, and never spans the finish
  // line. Shorter than the road it replaces, but slower to drive.
  const cands = [];
  const iLo = Math.round(0.06 * n);
  const iHi = Math.round(0.9 * n);
  const minSpan = Math.round(TRACK.shortcutSpanMin * n);
  const maxSpan = Math.round(TRACK.shortcutSpanMax * n);
  for (let ds = minSpan; ds <= maxSpan; ds += 4) {
    for (let i0 = iLo; i0 + ds <= iHi; i0 += 3) {
      const A = pts[i0];
      const B = pts[i0 + ds];
      const chord = Math.hypot(B.x - A.x, B.y - A.y);
      if (chord < TRACK.neckChordMin || chord > ds * TRACK.spacing * 0.62) continue;
      cands.push({ chord, i0, ds });
    }
  }
  cands.sort((x, y) => x.chord - y.chord);
  let bestWin = null;
  for (let ci = 0; ci < cands.length && ci < 60 && !bestWin; ci += 1) {
    const c = cands[ci];
    const A = pts[c.i0];
    const B = pts[c.i0 + c.ds];
    let ok = true;
    for (let t = 0; t <= 24 && ok; t += 1) {
      const px = A.x + (B.x - A.x) * (t / 24);
      const py = A.y + (B.y - A.y) * (t / 24);
      for (let j = 0; j < n; j += 2) {
        const arc = pts[j].s;
        if ((arc > A.s - 190 && arc < A.s + 190) || (arc > B.s - 190 && arc < B.s + 190)) continue;
        const dx = pts[j].x - px;
        const dy = pts[j].y - py;
        if (dx * dx + dy * dy < 150 * 150) {
          ok = false;
          break;
        }
      }
    }
    if (ok) bestWin = { chord: c.chord, i0: c.i0, i1: c.i0 + c.ds, ds: c.ds };
  }
  if (!bestWin) bestWin = { chord: 0, i0: Math.round(0.6 * n), i1: Math.round(0.79 * n), ds: 0 };
  const ia = bestWin.i0;
  const ib = bestWin.i1;
  const a = pts[ia];
  const b = pts[ib];
  const invChord = bestWin.chord > 0 ? 1 / bestWin.chord : 1;
  const dirX = (b.x - a.x) * invChord;
  const dirY = (b.y - a.y) * invChord;
  const handle = bestWin.chord * 0.25;
  const p1x = a.x + dirX * handle;
  const p1y = a.y + dirY * handle;
  const p2x = b.x - dirX * handle;
  const p2y = b.y - dirY * handle;
  const bez = [];
  for (let i = 0; i <= 140; i += 1) {
    const t = i / 140;
    const u = 1 - t;
    const w0 = u * u * u;
    const w1 = 3 * u * u * t;
    const w2 = 3 * u * t * t;
    const w3 = t * t * t;
    bez.push({
      x: w0 * a.x + w1 * p1x + w2 * p2x + w3 * b.x,
      y: w0 * a.y + w1 * p1y + w2 * p2y + w3 * b.y,
    });
  }
  const sPts = resample(bez, TRACK.spacing, false);
  fillFrames(sPts, false, TRACK.shortcutHalf);
  const sLength = (sPts.length - 1) * TRACK.spacing;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of sPts) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }

  const fromArc = pts[ia].s;
  const toArc = pts[ib].s;

  // Lap checkpoints, spread over the road but never inside the shortcut's span: taking the dirt
  // never skips one, and cutting across the grass misses its next checkpoint in order.
  const cps = [];
  {
    const margin = 240;
    const beforeLen = Math.max(600, fromArc - margin);
    const afterLen = length - (toArc + margin);
    const total = beforeLen + afterLen;
    for (let k = 0; k < TRACK.checkpointCount; k += 1) {
      const target = ((k + 0.5) / TRACK.checkpointCount) * total;
      cps.push(target < beforeLen ? target : toArc + margin + (target - beforeLen));
    }
  }

  const track = {
    index,
    name: meta.name,
    blurb: meta.blurb,
    pts,
    n,
    length,
    spacing: TRACK.spacing,
    centroid: { x: cx, y: cy },
    short: {
      pts: sPts,
      n: sPts.length,
      length: sLength,
      spacing: TRACK.spacing,
      fromArc,
      toArc,
      indexA: ia,
      indexB: ib,
      bbox: { minX: minX - 60, minY: minY - 60, maxX: maxX + 60, maxY: maxY + 60 },
    },
    cps,
    boxes: [],
    grid: [],
    start: { x: pts[0].x, y: pts[0].y, tx: pts[0].tx, ty: pts[0].ty },
  };

  // Item-box rows: any row that would sit on the stretch the shortcut replaces moves back onto
  // the road just before the branch.
  const probe = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };
  const rowArcs = [];
  for (let r = 0; r < BOX.rows.length; r += 1) {
    let arc = BOX.rows[r] * length;
    if (arc > fromArc + 150 && arc < toArc - 150) {
      arc = Math.max(400, fromArc - 200 - rowArcs.length * 130);
    }
    rowArcs.push(arc);
  }
  for (const arc of rowArcs) {
    pointAt(track, 0, arc, probe);
    for (const lane of BOX.lanes) {
      track.boxes.push({ x: probe.x + probe.nx * lane * (probe.w - 34), y: probe.y + probe.ny * lane * (probe.w - 34) });
    }
  }
  for (let slot = 0; slot < 6; slot += 1) {
    const row = slot >> 1;
    const col = slot & 1;
    pointAt(track, 0, length - GRID.back - row * GRID.rowGap, probe);
    const off = col === 0 ? -GRID.colGap : GRID.colGap;
    track.grid.push({ x: probe.x + probe.nx * off, y: probe.y + probe.ny * off, heading: Math.atan2(probe.ty, probe.tx) });
  }
  return track;
}

export function getTrack(index) {
  const i = ((index % TRACK_COUNT) + TRACK_COUNT) % TRACK_COUNT;
  if (!cache[i]) cache[i] = buildTrack(i);
  return cache[i];
}

/** Index of the sample nearest `x, y`, searching a window around `hint` (full scan when hint < 0). */
export function nearestSample(track, pathId, x, y, hint, win) {
  const pts = pathId === 0 ? track.pts : track.short.pts;
  const n = pts.length;
  let best = 0;
  let bestD = Infinity;
  if (hint < 0) {
    for (let i = 0; i < n; i += 1) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }
  for (let k = -win; k <= win; k += 1) {
    const i = ((hint + k) % n + n) % n;
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

const nearOut = { arc: 0, dist2: 0, w: 0 };

/** Arc length (and squared distance) of the point projected onto the road near sample `index`. */
export function arcNear(track, pathId, index, x, y) {
  const pts = pathId === 0 ? track.pts : track.short.pts;
  const n = pts.length;
  let ai = index;
  let bi = index + 1;
  if (pathId === 0) {
    ai = ((index % n) + n) % n;
    bi = (ai + 1) % n;
  } else if (index >= n - 1) {
    ai = n - 2;
    bi = n - 1;
  }
  const a = pts[ai];
  const b = pts[bi];
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby || 1;
  let t = ((x - a.x) * abx + (y - a.y) * aby) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = a.x + abx * t;
  const py = a.y + aby * t;
  const dx = x - px;
  const dy = y - py;
  nearOut.arc = a.s + t * Math.sqrt(len2);
  nearOut.dist2 = dx * dx + dy * dy;
  nearOut.w = a.w;
  return nearOut;
}

const ptOut = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };

/** Point, tangent and half width at `arc` along a path; wraps on the main road, clamps on the dirt. */
export function pointAt(track, pathId, arc, out) {
  const o = out ?? ptOut;
  const path = pathId === 0 ? track : track.short;
  const pts = path.pts;
  const n = pts.length;
  let a;
  if (pathId === 0) a = ((arc % track.length) + track.length) % track.length;
  else a = Math.max(0, Math.min(track.short.length, arc));
  const f = a / path.spacing;
  let i = Math.floor(f);
  const t = f - i;
  if (pathId === 0) i = ((i % n) + n) % n;
  else i = Math.min(Math.max(0, i), n - 2);
  const p = pts[i];
  const q = pts[pathId === 0 ? (i + 1) % n : Math.min(i + 1, n - 1)];
  o.x = p.x + (q.x - p.x) * t;
  o.y = p.y + (q.y - p.y) * t;
  let tx = p.tx + (q.tx - p.tx) * t;
  let ty = p.ty + (q.ty - p.ty) * t;
  const len = Math.hypot(tx, ty) || 1;
  o.tx = tx / len;
  o.ty = ty / len;
  o.nx = -o.ty;
  o.ny = o.tx;
  o.w = p.w;
  return o;
}

const curA = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };
const curB = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, w: 0 };

/** Signed curvature (1/px) over the next `span` px of road from `arc`: positive bends left. */
export function curvatureAhead(track, pathId, arc, span) {
  pointAt(track, pathId, arc, curA);
  pointAt(track, pathId, arc + span, curB);
  return angDiff(Math.atan2(curA.ty, curA.tx), Math.atan2(curB.ty, curB.tx)) / span;
}

export { angDiff };
