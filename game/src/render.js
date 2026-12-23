// World drawing: the sunny garden (grass, mowing stripes, flowers, hedges), the road with
// red-and-white curbs, the checker start line, the dirt shortcut, item boxes, hazards,
// droplets and the beetle karts — shells, legs, antennae, drift sparks and boost flames.
// Every track's paint geometry is built lazily into Path2D objects the first time it is
// drawn (never at module load, so the plain-Node rule tests can import this file freely).

import { FIELD, WORLD, CAM_PAD, TRACK, KART, ITEM } from './config.js';

const TAU = Math.PI * 2;

/** The frozen camera: centred on the player, allowed to lean CAM_PAD px past the world
 * edge so border-hugging karts stay on screen. The screenshot stager clamps with the very
 * same numbers. */
export function clampCam(px, py) {
  return {
    x: Math.max(FIELD.width / 2 - CAM_PAD, Math.min(WORLD.width - FIELD.width / 2 + CAM_PAD, px)),
    y: Math.max(FIELD.height / 2 - CAM_PAD, Math.min(WORLD.height - FIELD.height / 2 + CAM_PAD, py)),
  };
}

/* ------------------------------------------------------------------- paint geometry */

const views = new Map();

function pushQuad(path, a, b, c, d) {
  path.moveTo(a.x, a.y);
  path.lineTo(b.x, b.y);
  path.lineTo(c.x, c.y);
  path.lineTo(d.x, d.y);
  path.closePath();
}

/** Build everything that never changes for a track: road ribbon, curbs, the checker line,
 * the dirt cut and the decor, grouped by colour into a handful of Path2D fills. */
function buildView(track) {
  const pts = track.pts;
  const n = pts.length;
  const theme = track.theme;
  const edge = (i, off) => {
    const p = pts[(i + n) % n];
    return { x: p.x + p.nx * off, y: p.y + p.ny * off };
  };

  // road ribbon
  const road = new Path2D();
  for (let i = 0; i < n; i += 2) {
    const e = edge(i, TRACK.halfWidth + 6);
    if (i === 0) road.moveTo(e.x, e.y);
    else road.lineTo(e.x, e.y);
  }
  for (let i = n; i > 0; i -= 2) {
    const e = edge(i - 1, -(TRACK.halfWidth + 6));
    road.lineTo(e.x, e.y);
  }
  road.closePath();

  // road shoulders (a thin darker edging inside the ribbon)
  const roadInner = new Path2D();
  for (let i = 0; i < n; i += 2) {
    const e = edge(i, TRACK.halfWidth - 7);
    if (i === 0) roadInner.moveTo(e.x, e.y);
    else roadInner.lineTo(e.x, e.y);
  }
  for (let i = n; i > 0; i -= 2) {
    const e = edge(i - 1, -(TRACK.halfWidth - 7));
    roadInner.lineTo(e.x, e.y);
  }
  roadInner.closePath();

  // curbs: alternating red and white slats on both edges
  const curbRed = new Path2D();
  const curbWhite = new Path2D();
  for (let i = 0; i < n; i += 4) {
    const out = (Math.floor(i / 4) % 2) === 0;
    const target = out ? curbRed : curbWhite;
    for (const side of [1, -1]) {
      pushQuad(target,
        edge(i, side * (TRACK.halfWidth + 6)),
        edge(i + 4, side * (TRACK.halfWidth + 6)),
        edge(i + 4, side * (TRACK.halfWidth - 6)),
        edge(i, side * (TRACK.halfWidth - 6)));
    }
  }

  // start/finish checker band across the road at arc 0
  const lineDark = new Path2D();
  const lineLight = new Path2D();
  {
    const cols = 8;
    const spot = pts[0];
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const l0 = -TRACK.halfWidth + (col / cols) * TRACK.halfWidth * 2;
        const l1 = -TRACK.halfWidth + ((col + 1) / cols) * TRACK.halfWidth * 2;
        const a0 = { x: spot.x + spot.nx * l0 - spot.tx * row * 11, y: spot.y + spot.ny * l0 - spot.ty * row * 11 };
        const a1 = { x: spot.x + spot.nx * l1 - spot.tx * row * 11, y: spot.y + spot.ny * l1 - spot.ty * row * 11 };
        const b0 = { x: spot.x + spot.nx * l0 - spot.tx * (row + 1) * 11, y: spot.y + spot.ny * l0 - spot.ty * (row + 1) * 11 };
        const b1 = { x: spot.x + spot.nx * l1 - spot.tx * (row + 1) * 11, y: spot.y + spot.ny * l1 - spot.ty * (row + 1) * 11 };
        pushQuad((row + col) % 2 === 0 ? lineLight : lineDark, a0, a1, b1, b0);
      }
    }
  }

  // the dirt cut: stroked, so just the centreline path
  const dirt = new Path2D();
  const sp = track.short.pts;
  for (let i = 0; i < sp.length; i += 1) {
    if (i === 0) dirt.moveTo(sp[i].x, sp[i].y);
    else dirt.lineTo(sp[i].x, sp[i].y);
  }

  // decor, grouped by kind
  const groups = { bush: [], bed: [], stone: [], tuft: [], flower: [] };
  for (const d of track.decor) groups[d.kind]?.push(d);
  const pathOf = (list, draw) => {
    const p = new Path2D();
    for (const d of list) draw(p, d);
    return p;
  };
  const bushPath = pathOf(groups.bush, (p, d) => {
    const r = 26 * d.s;
    p.moveTo(d.x + r, d.y);
    p.arc(d.x, d.y, r, 0, TAU);
    p.moveTo(d.x - r * 0.7 + r * 0.55, d.y + r * 0.35);
    p.arc(d.x - r * 0.7, d.y + r * 0.35, r * 0.55, 0, TAU);
    p.moveTo(d.x + r * 0.6 + r * 0.5, d.y - r * 0.3);
    p.arc(d.x + r * 0.6, d.y - r * 0.3, r * 0.5, 0, TAU);
  });
  const bedPath = pathOf(groups.bed, (p, d) => {
    const r = 20 * d.s;
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * TAU + d.v * TAU;
      p.moveTo(d.x + Math.cos(a) * r + 5 * d.s, d.y + Math.sin(a) * r);
      p.arc(d.x + Math.cos(a) * r, d.y + Math.sin(a) * r, 5 * d.s, 0, TAU);
    }
    p.moveTo(d.x + 6 * d.s, d.y);
    p.arc(d.x, d.y, 6 * d.s, 0, TAU);
  });
  const stonePath = pathOf(groups.stone, (p, d) => {
    const r = 9 * d.s;
    p.moveTo(d.x + r, d.y);
    p.arc(d.x, d.y, r, 0, TAU);
  });
  const tuftPath = pathOf(groups.tuft, (p, d) => {
    const h = 9 * d.s;
    for (let k = -1; k <= 1; k += 1) {
      p.moveTo(d.x + k * 3.4 * d.s, d.y);
      p.lineTo(d.x + k * 4.6 * d.s, d.y - h);
      p.lineTo(d.x + k * 5.8 * d.s, d.y);
      p.closePath();
    }
  });
  const flowerPath = pathOf(groups.flower, (p, d) => {
    const r = 3.2 * d.s;
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * TAU + d.v * TAU;
      p.moveTo(d.x + Math.cos(a) * r * 0.7 + r * 0.55, d.y + Math.sin(a) * r * 0.7);
      p.arc(d.x + Math.cos(a) * r * 0.7, d.y + Math.sin(a) * r * 0.7, r * 0.55, 0, TAU);
    }
  });

  // mowing stripes: broad diagonal bands of lighter grass
  const stripes = new Path2D();
  for (let x = -600; x < WORLD.width + 600; x += 340) {
    stripes.moveTo(x, -600);
    stripes.lineTo(x + 170, -600);
    stripes.lineTo(x + 170 - 1200, WORLD.height + 600);
    stripes.lineTo(x - 1200, WORLD.height + 600);
    stripes.closePath();
  }

  return {
    theme, road, roadInner, curbRed, curbWhite, lineDark, lineLight,
    dirt, bushPath, bedPath, stonePath, tuftPath, flowerPath, stripes,
  };
}

function getView(track) {
  if (!views.has(track.name)) views.set(track.name, buildView(track));
  return views.get(track.name);
}

/* ------------------------------------------------------------------- world painting */

function drawGrass(ctx, view) {
  const t = view.theme;
  ctx.fillStyle = t.grass;
  ctx.fillRect(-500, -500, WORLD.width + 1000, WORLD.height + 1000);
  ctx.fillStyle = t.grassAlt;
  ctx.fill(view.stripes);
  // garden rim: a soft hedge shadow around the world edge
  ctx.strokeStyle = 'rgba(38, 66, 30, 0.5)';
  ctx.lineWidth = 90;
  ctx.strokeRect(-30, -30, WORLD.width + 60, WORLD.height + 60);
}

function drawRoad(ctx, view) {
  const t = view.theme;
  ctx.fillStyle = t.roadEdge;
  ctx.fill(view.road);
  ctx.fillStyle = t.road;
  ctx.fill(view.roadInner);
  ctx.fillStyle = '#c2453c';
  ctx.fill(view.curbRed);
  ctx.fillStyle = '#f2efe4';
  ctx.fill(view.curbWhite);
  ctx.fillStyle = '#2c2c30';
  ctx.fill(view.lineDark);
  ctx.fillStyle = '#f4f2e9';
  ctx.fill(view.lineLight);
}

function drawDirt(ctx, view) {
  const t = view.theme;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = t.dirtEdge;
  ctx.lineWidth = TRACK.shortcutHalf * 2 + 14;
  ctx.stroke(view.dirt);
  ctx.strokeStyle = t.dirt;
  ctx.lineWidth = TRACK.shortcutHalf * 2;
  ctx.stroke(view.dirt);
  // wheel-rut shading
  ctx.strokeStyle = 'rgba(90, 66, 38, 0.25)';
  ctx.lineWidth = 7;
  ctx.stroke(view.dirt);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
}

function drawDecor(ctx, view) {
  const t = view.theme;
  ctx.fillStyle = 'rgba(34, 60, 28, 0.85)';
  ctx.fill(view.bushPath);
  ctx.fillStyle = 'rgba(52, 88, 40, 0.9)';
  ctx.save();
  ctx.translate(-4, -5);
  ctx.fill(view.bushPath);
  ctx.restore();
  ctx.fillStyle = 'rgba(46, 82, 38, 0.9)';
  ctx.fill(view.bedPath);
  ctx.fillStyle = '#9a938a';
  ctx.fill(view.stonePath);
  ctx.fillStyle = 'rgba(40, 74, 34, 0.75)';
  ctx.fill(view.tuftPath);
  ctx.fillStyle = themeFlower(t);
  ctx.fill(view.flowerPath);
}

function themeFlower(t) {
  return t.bloom;
}

/** A held item drawn at any size (HUD slot and pickup flourishes). */
export function drawItemIcon(ctx, item, x, y, size) {
  const r = size / 2;
  ctx.save();
  ctx.translate(x, y);
  if (item === ITEM.DROP) {
    ctx.fillStyle = '#59b7ef';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.bezierCurveTo(r * 0.9, -r * 0.1, r * 0.72, r, 0, r);
    ctx.bezierCurveTo(-r * 0.72, r, -r * 0.9, -r * 0.1, 0, -r * 1.15);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, r * 0.15, r * 0.2, r * 0.38, 0.3, 0, TAU);
    ctx.fill();
  } else if (item === ITEM.LEAF) {
    ctx.rotate(-0.5);
    ctx.fillStyle = '#6d9c3c';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.3, r * 0.95, r * 0.42, -0.35, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#8fb54a';
    ctx.beginPath();
    ctx.ellipse(r * 0.15, r * 0.45, r * 0.85, r * 0.4, 0.3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 52, 22, 0.55)';
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, -r * 0.42);
    ctx.lineTo(r * 0.85, -r * 0.12);
    ctx.stroke();
  } else if (item === ITEM.HONEY) {
    ctx.fillStyle = '#e8a020';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.1);
    ctx.bezierCurveTo(r * 0.95, -r * 0.05, r * 0.7, r, 0, r);
    ctx.bezierCurveTo(-r * 0.7, r, -r * 0.95, -r * 0.05, 0, -r * 1.1);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 232, 160, 0.85)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.26, r * 0.2, r * 0.18, r * 0.34, 0.25, 0, TAU);
    ctx.fill();
  } else if (item === ITEM.WALL) {
    ctx.fillStyle = '#8d8d95';
    ctx.beginPath();
    ctx.roundRect(-r, -r * 0.15, r * 2, r * 0.62, r * 0.16);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-r * 0.78, -r * 0.85, r * 1.56, r * 0.62, r * 0.16);
    ctx.fill();
    ctx.fillStyle = '#6f6f78';
    ctx.beginPath();
    ctx.roundRect(-r, r * 0.5, r * 2, r * 0.5, r * 0.14);
    ctx.fill();
  }
  ctx.restore();
}

function drawBox(ctx, box, time) {
  if (!box.active) return;
  const wobble = Math.cos(box.phase + time * 3.1);
  ctx.save();
  ctx.translate(box.x, box.y);
  // shadow
  ctx.fillStyle = 'rgba(30, 50, 24, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 20, 8, 0, 0, TAU);
  ctx.fill();
  ctx.scale(Math.max(0.25, Math.abs(wobble)), 1);
  // honeycomb cell
  ctx.fillStyle = '#f0b429';
  ctx.strokeStyle = '#a8750b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * TAU - Math.PI / 2;
    const x = Math.cos(a) * 19;
    const y = Math.sin(a) * 19;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#8a5f06';
  ctx.font = '700 20px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1);
  ctx.restore();
}

function drawPile(ctx, pile, time) {
  if (!pile.active) return;
  ctx.save();
  ctx.translate(pile.x, pile.y);
  ctx.fillStyle = 'rgba(30, 50, 24, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 26, 11, 0, 0, TAU);
  ctx.fill();
  for (let k = 0; k < 5; k += 1) {
    const a = (k / 5) * TAU + pile.dir * time * 0.4;
    ctx.save();
    ctx.translate(Math.cos(a) * 11, Math.sin(a) * 7);
    ctx.rotate(a + 1.2);
    ctx.fillStyle = k % 2 === 0 ? '#6d9c3c' : '#57822f';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 5.5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawWall(ctx, wall) {
  if (!wall.active) return;
  ctx.save();
  ctx.translate(wall.x, wall.y);
  ctx.rotate(wall.angle);
  ctx.fillStyle = 'rgba(30, 40, 44, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 5, HAZARD_HALF + 4, 12, 0, 0, TAU);
  ctx.fill();
  const rows = wall.hp >= 2 ? 3 : 2;
  for (let row = 0; row < rows; row += 1) {
    const y = -14 + row * 13;
    const stones = row === 1 ? 2 : 3;
    for (let col = 0; col < stones; col += 1) {
      const w = HAZARD_HALF * 2 / stones;
      const x = -HAZARD_HALF + col * w + w / 2 + (row % 2 === 0 ? 0 : w * 0.16);
      ctx.fillStyle = (row + col) % 2 === 0 ? '#9a9aa4' : '#83838d';
      ctx.beginPath();
      ctx.roundRect(x - w / 2 + 2, y, w - 4, 11, 4);
      ctx.fill();
    }
  }
  if (wall.hp < 2) {
    ctx.strokeStyle = 'rgba(40, 40, 46, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, -14);
    ctx.lineTo(-2, -2);
    ctx.lineTo(-9, 8);
    ctx.stroke();
  }
  ctx.restore();
}

const HAZARD_HALF = 46;

function drawDrop(ctx, d, time) {
  if (!d.active) return;
  const ang = Math.atan2(d.vy, d.vx);
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(ang);
  // trail
  ctx.fillStyle = 'rgba(89, 183, 239, 0.35)';
  ctx.beginPath();
  ctx.ellipse(-14, 0, 14, 5, 0, 0, TAU);
  ctx.fill();
  ctx.rotate(Math.sin(time * 22) * 0.25);
  ctx.fillStyle = '#59b7ef';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.bezierCurveTo(4, -10, -12, -8, -12, 0);
  ctx.bezierCurveTo(-12, 8, 4, 10, 10, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.ellipse(-4, -2.5, 2.6, 4.4, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** One beetle kart: four wheels, a shell split into wing cases, a head with antennae and
 * scurrying legs. Faces its nose (heading); sparks and flames trail behind. */
function drawKart(ctx, k, time) {
  ctx.save();
  ctx.translate(k.x, k.y);
  // shadow
  ctx.fillStyle = 'rgba(28, 44, 22, 0.4)';
  ctx.beginPath();
  ctx.ellipse(3, 6, 21, 15, k.heading, 0, TAU);
  ctx.fill();
  ctx.rotate(k.heading);

  // wheels (dark, peeking from under the shell)
  ctx.fillStyle = '#26262b';
  for (const [wx, wy] of [[-11, -13], [-11, 13], [11, -13], [11, 13]]) {
    ctx.beginPath();
    ctx.roundRect(wx - 6, wy - 4, 12, 8, 3);
    ctx.fill();
  }

  // legs: three per side, scurrying with the odometer
  ctx.strokeStyle = '#2c2c30';
  ctx.lineWidth = 2.4;
  for (const side of [-1, 1]) {
    for (let l = 0; l < 3; l += 1) {
      const phase = k.dist * 0.09 + l * 2.1 + (side > 0 ? Math.PI : 0);
      const swing = Math.sin(phase) * 4;
      ctx.beginPath();
      ctx.moveTo(l * 9 - 9, side * 9);
      ctx.lineTo(l * 9 - 9 + swing, side * 17);
      ctx.stroke();
    }
  }

  // shell: two wing cases over a body
  const r = KART.radius * 1.28;
  ctx.fillStyle = k.dark;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.3, r, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = k.color;
  ctx.beginPath();
  ctx.ellipse(-r * 0.08, 0, r * 1.18, r * 0.86, 0, 0, TAU);
  ctx.fill();
  // the split down the shell
  ctx.strokeStyle = k.dark;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-r * 1.1, 0);
  ctx.lineTo(r * 0.7, 0);
  ctx.stroke();
  // spots
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.45, -r * 0.4, r * 0.22, r * 0.15, -0.4, 0, TAU);
  ctx.ellipse(-r * 0.45, r * 0.4, r * 0.22, r * 0.15, 0.4, 0, TAU);
  ctx.fill();

  // head + antennae
  ctx.fillStyle = '#26262b';
  ctx.beginPath();
  ctx.ellipse(r * 1.05, 0, r * 0.42, r * 0.5, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#26262b';
  ctx.lineWidth = 2;
  const wag = Math.sin(time * 9 + k.id) * 0.22;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(r * 1.3, side * r * 0.18);
    ctx.quadraticCurveTo(r * 1.75, side * (r * 0.4 + wag * 8), r * 1.95, side * (r * 0.66 + wag * 10));
    ctx.stroke();
    ctx.fillStyle = k.color;
    ctx.beginPath();
    ctx.arc(r * 1.95, side * (r * 0.66 + wag * 10), 2.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#26262b';
  }

  // player marker: a soft ring under the kart
  if (k.isPlayer) {
    ctx.strokeStyle = 'rgba(255, 252, 230, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.62, r * 1.42, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();

  // ---- state flourishes (world-space, behind/around the kart)
  if (k.boost > 0) {
    ctx.save();
    ctx.translate(k.x - Math.cos(k.heading) * 26, k.y - Math.sin(k.heading) * 26);
    ctx.rotate(k.heading);
    // a fuller charge burns bigger, and the flame gutters out as the boost runs dry
    const pow = k.boostPow || 0;
    const fade = 0.55 + 0.45 * Math.min(1, k.boost / 0.22);
    const flame = (16 + Math.sin(time * 40) * 5) * (1 + 0.35 * pow) * fade;
    ctx.fillStyle = 'rgba(255, 214, 90, 0.75)';
    ctx.beginPath();
    ctx.ellipse(-flame * 0.4, 0, flame, 7 * (1 + 0.3 * pow), 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 244, 200, 0.8)';
    ctx.beginPath();
    ctx.ellipse(-flame * 0.2, 0, flame * 0.55, 3.6, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  if (k.drift && k.driftCharge > 0.25) {
    const charged = k.driftCharge >= KART.turbo1;
    const full = k.driftCharge >= KART.turbo2;
    // white sparks while the charge builds, gold once charged; a full charge throws a
    // wider, hotter spray with white-hot cores
    ctx.fillStyle = charged ? 'rgba(255, 199, 71, 0.95)' : 'rgba(255, 255, 255, 0.92)';
    const back = k.heading + Math.PI;
    for (const side of [-1, 1]) {
      const ringCount = full ? 2 : 1;
      for (let ring = 0; ring < ringCount; ring += 1) {
        const spread = ring === 0 ? 1.2 : 1.95;
        const dist = ring === 0 ? 12 : 22;
        const sx = k.x + Math.cos(back) * 18 + Math.cos(back + side * spread) * dist;
        const sy = k.y + Math.sin(back) * 18 + Math.sin(back + side * spread) * dist;
        const tw = (2.4 + Math.abs(Math.sin(time * 26 + side + ring * 1.9)) * 2.6)
          * (full ? 1.5 : charged ? 1.15 : 1);
        ctx.beginPath();
        ctx.arc(sx, sy, tw, 0, TAU);
        ctx.fill();
        if (full) {
          ctx.fillStyle = 'rgba(255, 252, 230, 0.95)';
          ctx.beginPath();
          ctx.arc(sx, sy, tw * 0.45, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 199, 71, 0.95)';
        }
      }
    }
  }
  if (k.spin > 0) {
    // a dizzy swirl floats over the kart for as long as the spin lasts
    const fade = 0.4 + 0.6 * Math.min(1, k.spin / 0.3);
    ctx.save();
    ctx.translate(k.x, k.y - 34 + Math.sin(time * 7) * 2.5);
    ctx.rotate(time * 5.5 * k.spinDir);
    ctx.strokeStyle = `rgba(255, 244, 205, ${(0.9 * fade).toFixed(3)})`;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let a = 0; a <= TAU * 1.75; a += 0.3) {
      const sr = 2 + a * 1.8;
      const px = Math.cos(a) * sr;
      const py = Math.sin(a) * sr * 0.62;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255, 240, 180, 0.9)';
    for (let s = 0; s < 4; s += 1) {
      const a = time * 14 + (s / 4) * TAU;
      ctx.beginPath();
      ctx.arc(k.x + Math.cos(a) * 24, k.y + Math.sin(a) * 24, 2.6, 0, TAU);
      ctx.fill();
    }
  }
  if (k.surface === 2 && Math.abs(k.s) > 60) {
    // grass spray
    ctx.fillStyle = 'rgba(96, 150, 70, 0.6)';
    const back = k.heading + Math.PI;
    for (let g = 0; g < 3; g += 1) {
      const a = back + (g - 1) * 0.5;
      const d = 20 + ((time * 640 + g * 90 + k.id * 40) % 46);
      ctx.beginPath();
      ctx.arc(k.x + Math.cos(a) * d, k.y + Math.sin(a) * d, 2.8, 0, TAU);
      ctx.fill();
    }
  }
}

/** Paint the whole world for a state, camera clamped to the player. */
export function drawWorld(ctx, state, time) {
  const view = getView(state.track);
  const cam = clampCam(state.player.x, state.player.y);
  ctx.save();
  ctx.translate(Math.round(FIELD.width / 2 - cam.x), Math.round(FIELD.height / 2 - cam.y));
  drawGrass(ctx, view);
  drawDecor(ctx, view);
  drawDirt(ctx, view);
  drawRoad(ctx, view);
  for (const pile of state.items.piles) drawPile(ctx, pile, time);
  for (const wall of state.items.walls) drawWall(ctx, wall);
  for (const box of state.items.boxes) drawBox(ctx, box, time);
  for (const d of state.items.drops) drawDrop(ctx, d, time);
  const ordered = [...state.karts].sort((a, b) => a.y - b.y);
  for (const k of ordered) drawKart(ctx, k, time);
  ctx.restore();
}
