// The heads-up display over the race: lap counter and times top-left, live position
// bottom-left, the held item top-right, speed beside it and the minimap bottom-right, with
// the 3-2-1-GO countdown and any transient banner painted over the middle. Drawing only.

import { FIELD, RACE, TRACK, WORLD, KART } from './config.js';
import { getTrack } from './track.js';
import { ordinal, clockTime, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RESULTS } from './screens.js';
import { drawItemIcon } from './render.js';

const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const mapCache = { name: '', data: null };

function mapData(track) {
  if (mapCache.name === track.name) return mapCache.data;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of track.pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const pad = 26;
  const w = 236;
  const h = 148;
  const scale = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxY - minY));
  const ox = (w - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (h - (maxY - minY) * scale) / 2 - minY * scale;
  const project = (x, y) => ({ x: x * scale + ox, y: y * scale + oy });
  const road = [];
  for (let i = 0; i < track.pts.length; i += 6) road.push(project(track.pts[i].x, track.pts[i].y));
  const dirt = [];
  for (let i = 0; i < track.short.pts.length; i += 4) dirt.push(project(track.short.pts[i].x, track.short.pts[i].y));
  const data = {
    w, h, project, road, dirt,
    start: project(track.pts[0].x, track.pts[0].y),
    boxes: track.boxes.map((b) => project(b.x, b.y)),
  };
  mapCache.name = track.name;
  mapCache.data = data;
  return data;
}

/** The full HUD for a racing state. `banner` is transient text ({text, born, now}). */
export function drawHud(ctx, state, screenName, banner) {
  const p = state.player;
  const track = state.track;

  // ---- lap counter + times (top-left)
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(24, 40, 20, 0.55)';
  rr(ctx, 18, 16, 208, 118, 14);
  ctx.fill();
  ctx.fillStyle = '#fdf8e7';
  ctx.font = '700 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lapsDone + 1, RACE.laps)}/${RACE.laps}`, 32, 26);
  ctx.font = '600 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#e4ecc9';
  const cur = state.phase === 'countdown' ? 0 : state.raceTime - p.lapStart;
  ctx.fillText(`TIME  ${clockTime(cur)}`, 32, 66);
  ctx.fillText(`LAST  ${p.lapTimes.length ? clockTime(p.lapTimes[p.lapTimes.length - 1]) : '--:--.--'}`, 32, 88);
  ctx.fillStyle = '#ffd977';
  ctx.fillText(`BEST  ${p.bestLap > 0 ? clockTime(p.bestLap) : '--:--.--'}`, 32, 110);

  // ---- position (bottom-left)
  ctx.fillStyle = 'rgba(24, 40, 20, 0.55)';
  rr(ctx, 18, FIELD.height - 108, 208, 90, 14);
  ctx.fill();
  ctx.fillStyle = '#fdf8e7';
  ctx.font = '700 44px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(ordinal(p.rank), 32, FIELD.height - 96);
  ctx.font = '600 16px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#e4ecc9';
  ctx.fillText(`of ${RACE.karts} beetles`, 128, FIELD.height - 66);

  // ---- speed (under the position card)
  const speed = Math.round(Math.abs(p.s) * 0.36);
  ctx.fillStyle = '#fdf8e7';
  ctx.font = '700 26px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(`${speed}`, 32, FIELD.height - 140 + 34);
  ctx.font = '600 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#e4ecc9';
  ctx.fillText('speed', 82, FIELD.height - 140 + 46);
  const frac = Math.min(1, Math.abs(p.s) / (KART.topSpeed * KART.boostSpeed));
  ctx.fillStyle = 'rgba(253, 248, 231, 0.25)';
  rr(ctx, 32, FIELD.height - 42, 164, 10, 5);
  ctx.fill();
  ctx.fillStyle = p.boost > 0 ? '#ffb340' : '#9fdc6f';
  rr(ctx, 32, FIELD.height - 42, Math.max(6, 164 * frac), 10, 5);
  ctx.fill();
  ctx.restore();

  // ---- item slot (top-right)
  ctx.save();
  ctx.fillStyle = 'rgba(24, 40, 20, 0.55)';
  rr(ctx, FIELD.width - 122, 16, 104, 104, 16);
  ctx.fill();
  ctx.strokeStyle = p.item >= 0 ? '#ffd977' : 'rgba(253, 248, 231, 0.35)';
  ctx.lineWidth = 3;
  rr(ctx, FIELD.width - 122, 16, 104, 104, 16);
  ctx.stroke();
  if (p.item >= 0) {
    drawItemIcon(ctx, p.item, FIELD.width - 70, 68, 52);
  } else {
    ctx.fillStyle = 'rgba(253, 248, 231, 0.4)';
    ctx.font = '600 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPACE', FIELD.width - 70, 62);
  }
  // the slot blinks gold for a beat whenever the player actually spends an item
  const flash = Math.max(0, state.useFlash || 0);
  if (flash > 0) {
    const glow = Math.min(1, flash / 0.45);
    ctx.globalAlpha = 0.22 + 0.5 * glow;
    ctx.strokeStyle = '#ffd977';
    ctx.lineWidth = 3 + 5 * glow;
    rr(ctx, FIELD.width - 122, 16, 104, 104, 16);
    ctx.stroke();
    ctx.globalAlpha = 0.26 * glow;
    ctx.fillStyle = '#ffd977';
    rr(ctx, FIELD.width - 122, 16, 104, 104, 16);
    ctx.fill();
  }
  ctx.restore();

  // ---- minimap (bottom-right)
  const md = mapData(track);
  const mx = FIELD.width - md.w - 20;
  const my = FIELD.height - md.h - 20;
  ctx.save();
  ctx.fillStyle = 'rgba(24, 40, 20, 0.55)';
  rr(ctx, mx, my, md.w, md.h, 14);
  ctx.fill();
  ctx.translate(mx, my);
  ctx.strokeStyle = 'rgba(253, 248, 231, 0.28)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  md.road.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.closePath();
  ctx.stroke();
  if (md.dirt.length > 1) {
    ctx.strokeStyle = 'rgba(222, 186, 128, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    md.dirt.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();
  }
  ctx.fillStyle = '#f4f2e9';
  ctx.beginPath();
  ctx.arc(md.start.x, md.start.y, 3.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(240, 180, 41, 0.75)';
  for (const b of md.boxes) {
    ctx.fillRect(b.x - 1.6, b.y - 1.6, 3.2, 3.2);
  }
  for (const k of state.karts) {
    const pt = md.project(k.x, k.y);
    ctx.fillStyle = k.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, k.isPlayer ? 5.2 : 4, 0, TAU);
    ctx.fill();
    if (k.isPlayer) {
      ctx.strokeStyle = '#fdf8e7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5.2, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();

  // ---- countdown numbers
  if (screenName === SCREEN_COUNTDOWN) {
    const t = state.countT;
    const third = RACE.countdown / 3;
    const num = t < third ? '3' : t < third * 2 ? '2' : t < RACE.countdown ? '1' : 'GO!';
    const age = (t % third) / third;
    const pop = num === 'GO!' ? 1 : 1.25 - Math.min(0.25, age * 0.5);
    ctx.save();
    ctx.translate(FIELD.width / 2, FIELD.height / 2 - 40);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 150px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = 'rgba(24, 40, 20, 0.45)';
    ctx.fillText(num, 5, 6);
    ctx.fillStyle = num === 'GO!' ? '#ffd977' : '#fdf8e7';
    ctx.fillText(num, 0, 0);
    ctx.restore();
  }

  // ---- finish banner
  if (screenName === SCREEN_FINISH) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 92px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = 'rgba(24, 40, 20, 0.45)';
    ctx.fillText('FINISH!', FIELD.width / 2 + 4, FIELD.height / 2 - 30 + 5);
    ctx.fillStyle = '#ffd977';
    ctx.fillText('FINISH!', FIELD.width / 2, FIELD.height / 2 - 30);
    ctx.restore();
  }

  // ---- transient banner (lap toasts and friends)
  if (banner && banner.text && banner.now - banner.born < 2.2) {
    const age = banner.now - banner.born;
    const fade = age > 1.7 ? 1 - (age - 1.7) / 0.5 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    ctx.textAlign = 'center';
    ctx.font = '700 40px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = 'rgba(24, 40, 20, 0.5)';
    ctx.fillText(banner.text, FIELD.width / 2 + 3, 150 + 3);
    ctx.fillStyle = '#fdf8e7';
    ctx.fillText(banner.text, FIELD.width / 2, 150);
    ctx.restore();
  }

  // ---- results are drawn by the screens module over a dimmed world
  if (screenName === SCREEN_RESULTS) return;
}
