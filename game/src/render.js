// World drawing: the sunny garden (grass, mowing stripes, flowers, hedge border), the road with
// red-and-white curbs, the checker start line, the dirt shortcut, item boxes, hazards, projectiles
// and the beetle karts with their wheels, shells, eyes and drift sparks. Every track's Path2D
// geometry and decor is built once, at boot; per frame we only paint. The camera follows the
// player with a little lookahead.
import { FIELD, WORLD, PALETTE, KART, TEAMS, CAMERA } from './config.js';
import { getTrack } from './track.js';
import { createRandom } from './random.js';
import { ITEM } from './config.js';

const TAU = Math.PI * 2;

/** Karts draw ~20% larger than their physics hitbox so they read clearly at race distance. */
const KART_SCALE = 1.2;

/** The four items a kart can carry, drawn at any size: leaf pile, droplet, honey drop, wall. */
export function drawItemIcon(ctx, item, x, y, size) {
  const r = size / 2;
  ctx.save();
  ctx.translate(x, y);
  if (item === ITEM.LEAF) {
    ctx.rotate(-0.5);
    for (let i = 0; i < 2; i += 1) {
      ctx.save();
      ctx.rotate(i * 1.1 - 0.5);
      ctx.fillStyle = i === 0 ? '#6d8f3a' : '#8a6b3a';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.95, r * 0.45, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40, 55, 25, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, 0);
      ctx.lineTo(r * 0.9, 0);
      ctx.stroke();
      ctx.restore();
    }
  } else if (item === ITEM.DROP) {
    ctx.fillStyle = '#5db7f2';
    ctx.strokeStyle = '#2e7fb8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.1);
    ctx.quadraticCurveTo(r * 0.95, -r * 0.1, 0, r);
    ctx.quadraticCurveTo(-r * 0.95, -r * 0.1, 0, -r * 1.1);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, r * 0.1, r * 0.22, r * 0.34, 0.4, 0, TAU);
    ctx.fill();
  } else if (item === ITEM.HONEY) {
    ctx.fillStyle = '#f2b632';
    ctx.strokeStyle = '#8f6406';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.18, r * 0.92, r * 0.78, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -r * 0.5);
    ctx.quadraticCurveTo(0, -r * 1.35, r * 0.3, -r * 0.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 244, 200, 0.8)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.05, r * 0.2, r * 0.3, 0.5, 0, TAU);
    ctx.fill();
  } else {
    ctx.fillStyle = '#9a958c';
    ctx.strokeStyle = '#6e6857';
    ctx.lineWidth = 2;
    const b = r * 0.92;
    ctx.beginPath();
    ctx.rect(-b, -b * 0.62, b * 2, b * 1.24);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    for (let i = -1; i <= 1; i += 1) {
      ctx.moveTo(i * b * 0.66, -b * 0.62);
      ctx.lineTo(i * b * 0.66, b * 0.62);
    }
    ctx.moveTo(-b, 0);
    ctx.lineTo(b, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hexPath(ctx, r) {
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = k * TAU / 6 + TAU / 12;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const cam = { x: 0, y: 0 };
  let artIndex = -1;
  let art = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }
  resize();
  window.addEventListener('resize', resize);

  function distToPath(pts, stride, x, y, everyNth) {
    let best = Infinity;
    for (let i = 0; i < pts.length; i += stride) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  function edgePolygon(path, pts, closed, offset) {
    const n = pts.length;
    for (let i = 0; i < n; i += 1) {
      const p = pts[i];
      const x = p.x + p.nx * offset;
      const y = p.y + p.ny * offset;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    for (let i = n - 1; i >= 0; i -= 1) {
      const p = pts[i];
      path.lineTo(p.x - p.nx * offset, p.y - p.ny * offset);
    }
    path.closePath();
  }

  function buildArt(trackIndex) {
    const track = getTrack(trackIndex);
    const pts = track.pts;
    const n = pts.length;

    const road = new Path2D();
    edgePolygon(road, pts, true, 0);
    const dirt = new Path2D();
    edgePolygon(dirt, track.short.pts, false, 0);

    // Curbs: short red and white quads along both edges of the main road.
    const curbRed = new Path2D();
    const curbWhite = new Path2D();
    for (let i = 0; i < n; i += 3) {
      const p = pts[i];
      const q = pts[(i + 3) % n];
      const path = Math.floor(i / 3) % 2 === 0 ? curbRed : curbWhite;
      path.moveTo(p.x + p.nx * p.w, p.y + p.ny * p.w);
      path.lineTo(p.x + p.nx * (p.w + 11), p.y + p.ny * (p.w + 11));
      path.lineTo(q.x + q.nx * (q.w + 11), q.y + q.ny * (q.w + 11));
      path.lineTo(q.x + q.nx * q.w, q.y + q.ny * q.w);
      path.closePath();
      path.moveTo(p.x - p.nx * p.w, p.y - p.ny * p.w);
      path.lineTo(p.x - p.nx * (p.w + 11), p.y - p.ny * (p.w + 11));
      path.lineTo(q.x - q.nx * (q.w + 11), q.y - q.ny * (q.w + 11));
      path.lineTo(q.x - p.nx * 0 - p.nx * q.w, q.y - q.ny * q.w);
      path.closePath();
    }
    const edge = new Path2D();
    for (let side = 0; side < 2; side += 1) {
      for (let i = 0; i <= n; i += 1) {
        const p = pts[i % n];
        const off = (side === 0 ? 1 : -1) * (p.w + 11);
        const x = p.x + p.nx * off;
        const y = p.y + p.ny * off;
        if (i === 0) edge.moveTo(x, y);
        else edge.lineTo(x, y);
      }
    }

    // The start/finish checker band across the road.
    const checkerDark = new Path2D();
    const checkerLight = new Path2D();
    const p0 = pts[0];
    const cols = 14;
    const cw = (p0.w * 2) / cols;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const path = (row + col) % 2 === 0 ? checkerDark : checkerLight;
        const bx = p0.x + p0.tx * (row * 11 - 11) + p0.nx * (-p0.w + col * cw);
        const by = p0.y + p0.ty * (row * 11 - 11) + p0.ny * (-p0.w + col * cw);
        const tx = p0.tx;
        const ty = p0.ty;
        const nx = p0.nx;
        const ny = p0.ny;
        path.moveTo(bx, by);
        path.lineTo(bx + nx * cw, by + ny * cw);
        path.lineTo(bx + nx * cw + tx * 11, by + ny * cw + ty * 11);
        path.lineTo(bx + tx * 11, by + ty * 11);
        path.closePath();
      }
    }

    // Decor: grass patches, flowers and the hedge ring, all from a fixed per-track seed.
    const rng = createRandom(0xf10f + trackIndex * 97);
    const patches = [];
    for (let i = 0; i < 30; i += 1) {
      const x = 140 + rng() * (WORLD.width - 280);
      const y = 140 + rng() * (WORLD.height - 280);
      if (distToPath(pts, 3, x, y) < 190) continue;
      patches.push({ x, y, r: 60 + rng() * 90, tint: rng() < 0.5 });
    }
    const flowers = [];
    for (let i = 0; i < 260; i += 1) {
      const x = 100 + rng() * (WORLD.width - 200);
      const y = 100 + rng() * (WORLD.height - 200);
      if (distToPath(pts, 2, x, y) < 120) continue;
      if (distToPath(track.short.pts, 2, x, y) < 90) continue;
      flowers.push({ x, y, kind: Math.floor(rng() * 3), s: 0.8 + rng() * 0.9, rot: rng() * TAU });
    }
    const hedges = [];
    const step = 92;
    for (let x = 20; x < WORLD.width + 20; x += step) {
      hedges.push({ x, y: 26, r: 32 + rng() * 16 });
      hedges.push({ x: x + 40, y: WORLD.height - 26, r: 32 + rng() * 16 });
    }
    for (let y = 20; y < WORLD.height + 20; y += step) {
      hedges.push({ x: 26, y, r: 32 + rng() * 16 });
      hedges.push({ x: WORLD.width - 26, y: y + 40, r: 32 + rng() * 16 });
    }

    art = { road, dirt, curbRed, curbWhite, edge, checkerDark, checkerLight, patches, flowers, hedges };
    artIndex = trackIndex;
  }

  function clampCam() {
    const minX = FIELD.width / 2 - 90;
    const maxX = WORLD.width - FIELD.width / 2 + 90;
    const minY = FIELD.height / 2 - 90;
    const maxY = WORLD.height - FIELD.height / 2 + 90;
    cam.x = Math.max(minX, Math.min(maxX, cam.x));
    cam.y = Math.max(minY, Math.min(maxY, cam.y));
  }

  function moveCamera(dt, targetX, targetY, velX, velY) {
    const tx = targetX + velX * CAMERA.lookahead;
    const ty = targetY + velY * CAMERA.lookahead;
    const k = Math.min(1, CAMERA.lerp * dt);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    clampCam();
  }

  function snapCamera(x, y) {
    cam.x = x;
    cam.y = y;
    clampCam();
  }

  /** Clear the canvas and set the letterboxed logical 1280x720 transform; returns the context. */
  function prepare() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1c2a19';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    return ctx;
  }

  function inView(x, y, pad, camL, camT, camR, camB) {
    return x > camL - pad && x < camR + pad && y > camT - pad && y < camB + pad;
  }

  function drawBox(box, t) {
    const bob = Math.sin(t * 2.4 + box.phase) * 3;
    const spin = Math.max(0.18, Math.abs(Math.cos(t * 2.2 + box.phase)));
    ctx.save();
    ctx.translate(box.x, box.y);
    // a small dark ground shadow, so neighbouring boxes read as one pickup each
    ctx.fillStyle = 'rgba(24, 36, 20, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 10, 19, 8, 0, 0, TAU);
    ctx.fill();
    ctx.translate(0, bob);
    ctx.fillStyle = 'rgba(242, 182, 50, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.scale(spin, 1);
    hexPath(ctx, 19);
    ctx.fillStyle = PALETTE.box;
    ctx.fill();
    ctx.strokeStyle = PALETTE.boxDark;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = PALETTE.boxDark;
    ctx.font = 'bold 20px ' + 'system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }

  function drawKart(kart, t, race) {
    const team = TEAMS[kart.team];
    const spinPhase = kart.spin > 0 ? (1 - kart.spin / KART.spinTime) * TAU * kart.spinDir : 0;
    const angle = kart.heading + (kart.drift ? kart.driftDir * 0.3 : 0) + spinPhase;
    const hop = kart.hop > 0 ? Math.sin((0.16 - kart.hop) / 0.16 * Math.PI) * 5 : 0;
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.scale(KART_SCALE, KART_SCALE);
    ctx.fillStyle = 'rgba(30, 50, 20, 0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 23, 14, 0, 0, TAU);
    ctx.fill();
    ctx.rotate(angle);
    ctx.translate(0, -hop);
    // wheels
    ctx.fillStyle = '#2a2b28';
    ctx.fillRect(8, -14, 10, 6);
    ctx.fillRect(8, 8, 10, 6);
    ctx.fillRect(-15, -15, 12, 7);
    ctx.fillRect(-15, 8, 12, 7);
    // boost flame
    if (kart.boost > 0) {
      const flick = 8 + Math.sin(t * 42 + kart.index) * 5;
      ctx.fillStyle = '#f29032';
      ctx.beginPath();
      ctx.moveTo(-19, -6);
      ctx.lineTo(-19 - flick, 0);
      ctx.lineTo(-19, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f7d774';
      ctx.beginPath();
      ctx.moveTo(-19, -3);
      ctx.lineTo(-19 - flick * 0.55, 0);
      ctx.lineTo(-19, 3);
      ctx.closePath();
      ctx.fill();
    }
    // shell
    ctx.fillStyle = team.body;
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(-1, 0, 16, 11.5, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.ellipse(-4.5, 0, 10, 8.6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = team.spot;
    for (let i = 0; i < 3; i += 1) {
      const a = -0.9 + i * 0.9;
      ctx.beginPath();
      ctx.arc(-6 + Math.cos(a) * 5.5, Math.sin(a) * 5, 2.3, 0, TAU);
      ctx.fill();
    }
    // head and face
    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.arc(12, 0, 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(14, -2.6, 2, 0, TAU);
    ctx.arc(14, 2.6, 2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(15, -2.6, 0.9, 0, TAU);
    ctx.arc(15, 2.6, 0.9, 0, TAU);
    ctx.fill();
    // antennae
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, -4);
    ctx.quadraticCurveTo(20, -8, 23, -10);
    ctx.moveTo(14, 4);
    ctx.quadraticCurveTo(20, 8, 23, 10);
    ctx.stroke();
    ctx.fillStyle = team.dark;
    ctx.beginPath();
    ctx.arc(23, -10, 1.8, 0, TAU);
    ctx.arc(23, 10, 1.8, 0, TAU);
    ctx.fill();
    ctx.restore();
    // a chevron over the player's kart for the first seconds
    if (kart.isPlayer && (race.phase === 'countdown' || race.raceTime < 3)) {
      const bob = Math.sin(t * 6) * 3;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeStyle = 'rgba(30, 50, 20, 0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(kart.x, kart.y - 34 + bob);
      ctx.lineTo(kart.x - 8, kart.y - 44 + bob);
      ctx.lineTo(kart.x + 8, kart.y - 44 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawHazardList(list, t) {
    for (let i = 0; i < list.length; i += 1) {
      const pile = list[i];
      if (!pile.active) continue;
      ctx.save();
      ctx.translate(pile.x, pile.y);
      for (let k = 0; k < 3; k += 1) {
        ctx.save();
        ctx.rotate(pile.rot + k * 2.1);
        ctx.fillStyle = k === 1 ? '#8a6b3a' : '#6d8f3a';
        ctx.beginPath();
        ctx.ellipse(0, 0, 11, 5, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(40, 55, 25, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    void t;
  }

  function drawWalls(list) {
    for (let i = 0; i < list.length; i += 1) {
      const wall = list[i];
      if (!wall.active) continue;
      ctx.save();
      ctx.translate(wall.x, wall.y);
      ctx.rotate(wall.angle);
      ctx.fillStyle = '#9a958c';
      ctx.strokeStyle = '#6e6857';
      ctx.lineWidth = 2.5;
      rr(ctx, -46, -8, 92, 16, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (let k = -1; k <= 1; k += 1) {
        ctx.moveTo(k * 23, -8);
        ctx.lineTo(k * 23, 8);
      }
      ctx.moveTo(-46, 0);
      ctx.lineTo(46, 0);
      ctx.strokeStyle = 'rgba(80, 76, 66, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (wall.hp <= 1) {
        ctx.strokeStyle = '#4a463d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-30, -8);
        ctx.lineTo(-22, 0);
        ctx.lineTo(-28, 8);
        ctx.moveTo(24, -8);
        ctx.lineTo(30, 2);
        ctx.lineTo(22, 8);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawDrops(list) {
    for (let i = 0; i < list.length; i += 1) {
      const drop = list[i];
      if (!drop.active) continue;
      const a = Math.atan2(drop.vy, drop.vx);
      ctx.save();
      ctx.translate(drop.x, drop.y);
      ctx.rotate(a);
      ctx.fillStyle = '#5db7f2';
      ctx.strokeStyle = '#2e7fb8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.quadraticCurveTo(2, -9, -8, -5);
      ctx.quadraticCurveTo(-12, 0, -8, 5);
      ctx.quadraticCurveTo(2, 9, 10, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.arc(-2, -2, 2.4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  const FX_COLORS = ['#9fe066', '#f2b632', '#f7f4e8', '#7cc9f2', '#8d8577', '', '#7fa04a', '#f29032', '#5f9c3f', '#f2b632'];

  function drawFx(fx, camL, camT, camR, camB) {
    for (let i = 0; i < fx.pool.length; i += 1) {
      const p = fx.pool[i];
      if (!p.active) continue;
      if (!inView(p.x, p.y, 40, camL, camT, camR, camB)) continue;
      const k = p.life / p.max;
      ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.4));
      if (p.kind === 5) {
        const colors = ['#f2c14e', '#e0453a', '#2fae62', '#3a6fe0'];
        ctx.fillStyle = colors[Math.floor(p.rot * 2) % 4];
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-4, -2, 8, 4);
        ctx.restore();
      } else {
        ctx.fillStyle = FX_COLORS[p.kind] ?? '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * (0.4 + 0.6 * k)), 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawWorld(race, t) {
    if (artIndex !== race.track.index) buildArt(race.track.index);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1c2a19';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.save();
    ctx.translate(FIELD.width / 2 - cam.x, FIELD.height / 2 - cam.y);
    const camL = cam.x - FIELD.width / 2 - 60;
    const camT = cam.y - FIELD.height / 2 - 60;
    const camR = cam.x + FIELD.width / 2 + 60;
    const camB = cam.y + FIELD.height / 2 + 60;

    // hedge ring, then the lawn inside it
    ctx.fillStyle = PALETTE.hedgeDark;
    ctx.fillRect(-60, -60, WORLD.width + 120, WORLD.height + 120);
    ctx.fillStyle = PALETTE.hedge;
    for (let i = 0; i < art.hedges.length; i += 1) {
      const h = art.hedges[i];
      if (!inView(h.x, h.y, 80, camL, camT, camR, camB)) continue;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    // mowing stripes
    ctx.fillStyle = PALETTE.grassStripe;
    const stripeW = 240;
    const s0 = Math.max(0, Math.floor(camL / stripeW) * stripeW);
    const s1 = Math.min(WORLD.width, camR);
    const gy = Math.max(0, camT);
    const gh = Math.min(WORLD.height, camB) - gy;
    for (let x = s0; x < s1; x += stripeW * 2) ctx.fillRect(x, gy, stripeW, gh);
    for (let i = 0; i < art.patches.length; i += 1) {
      const p = art.patches[i];
      if (!inView(p.x, p.y, p.r + 20, camL, camT, camR, camB)) continue;
      ctx.fillStyle = p.tint ? PALETTE.grassDeep : PALETTE.grassStripe;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r, p.r * 0.7, p.x % 3, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < art.flowers.length; i += 1) {
      const f = art.flowers[i];
      if (!inView(f.x, f.y, 20, camL, camT, camR, camB)) continue;
      const colors = ['#ffffff', '#f2a3c0', '#f2c14e'];
      ctx.fillStyle = colors[f.kind];
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      for (let k = 0; k < 4; k += 1) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.ellipse(4.4 * f.s, 0, 3.4 * f.s, 2.2 * f.s, 0, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#f2a032';
      ctx.beginPath();
      ctx.arc(0, 0, 2.1 * f.s, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // the dirt shortcut, then the road, curbs, edge and the checker line
    ctx.fillStyle = PALETTE.dirt;
    ctx.fill(art.dirt);
    ctx.strokeStyle = PALETTE.dirtEdge;
    ctx.lineWidth = 6;
    ctx.setLineDash([16, 12]);
    ctx.stroke(art.dirt);
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.road;
    ctx.fill(art.road);
    ctx.strokeStyle = PALETTE.roadEdge;
    ctx.lineWidth = 5;
    ctx.stroke(art.edge);
    ctx.fillStyle = PALETTE.curbRed;
    ctx.fill(art.curbRed);
    ctx.fillStyle = PALETTE.curbWhite;
    ctx.fill(art.curbWhite);
    ctx.fillStyle = PALETTE.checker;
    ctx.fill(art.checkerDark);
    ctx.fillStyle = PALETTE.curbWhite;
    ctx.fill(art.checkerLight);

    // start-line flag posts
    const st = race.track.start;
    const pole1 = { x: st.x + (-st.ty) * (92 + 14), y: st.y + st.tx * (92 + 14) };
    const pole2 = { x: st.x - (-st.ty) * (92 + 14), y: st.y - st.tx * (92 + 14) };
    for (const pole of [pole1, pole2]) {
      ctx.fillStyle = '#6e6857';
      ctx.beginPath();
      ctx.arc(pole.x, pole.y, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#e0453a';
      ctx.beginPath();
      ctx.moveTo(pole.x, pole.y - 4);
      ctx.lineTo(pole.x + 22, pole.y + 4);
      ctx.lineTo(pole.x, pole.y + 12);
      ctx.closePath();
      ctx.fill();
    }

    // item boxes, hazards, projectiles
    for (let i = 0; i < race.items.boxes.length; i += 1) {
      const box = race.items.boxes[i];
      if (box.active && inView(box.x, box.y, 50, camL, camT, camR, camB)) drawBox(box, t);
    }
    drawHazardList(race.items.piles, t);
    drawWalls(race.items.walls);
    drawDrops(race.items.drops);

    // karts: rivals first, the player's kart last (on top)
    for (let i = 1; i < race.karts.length; i += 1) drawKart(race.karts[i], t, race);
    drawKart(race.karts[0], t, race);

    drawFx(race.fx, camL, camT, camR, camB);
    ctx.restore();
  }

  return { prepare, moveCamera, snapCamera, drawWorld, get camera() { return cam; } };
}
