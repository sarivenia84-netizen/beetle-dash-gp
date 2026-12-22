// The heads-up display over the race: lap counter and times top-left, live position top-centre,
// the held item top-right, speed bottom-left and the minimap bottom-right. Drawing only; the
// minimap's scaled track outline is built once per track.
import { FIELD, PALETTE, KART, RACE, ORDINALS, TEAMS, fmtTime } from './config.js';
import { getTrack } from './track.js';
import { drawItemIcon } from './render.js';

const POS_COLORS = ['#f2c14e', '#dfe4ea', '#d2915b', '#f7f4e8', '#f7f4e8', '#f7f4e8'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createHud() {
  let mapTrack = -1;
  let mapMain = [];
  let mapShort = [];
  let mapStart = { x: 0, y: 0 };
  const map = { scale: 1, ox: 0, oy: 0 };
  const rect = { x: FIELD.width - 272, y: FIELD.height - 180, w: 254, h: 162 };

  function buildMap(track) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < track.pts.length; i += 2) {
      const p = track.pts[i];
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const pad = 18;
    const w = rect.w - pad * 2;
    const h = rect.h - pad * 2;
    map.scale = Math.min(w / (maxX - minX), h / (maxY - minY));
    map.ox = rect.x + pad + (w - (maxX - minX) * map.scale) / 2 - minX * map.scale;
    map.oy = rect.y + pad + (h - (maxY - minY) * map.scale) / 2 - minY * map.scale;
    mapMain = [];
    for (let i = 0; i < track.pts.length; i += 3) {
      mapMain.push(track.pts[i].x * map.scale + map.ox, track.pts[i].y * map.scale + map.oy);
    }
    mapShort = [];
    for (let i = 0; i < track.short.pts.length; i += 3) {
      mapShort.push(track.short.pts[i].x * map.scale + map.ox, track.short.pts[i].y * map.scale + map.oy);
    }
    mapStart = { x: track.start.x * map.scale + map.ox, y: track.start.y * map.scale + map.oy };
    mapTrack = track.index;
  }

  function chip(ctx, x, y, w, h) {
    rr(ctx, x, y, w, h, 14);
    ctx.fillStyle = PALETTE.panel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function line(ctx, label, value, x, right, y, big) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(214, 228, 200, 0.78)';
    ctx.font = `${big ? 17 : 15}px ${'system-ui, sans-serif'}`;
    ctx.fillText(label, x, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.paper;
    ctx.font = `bold ${big ? 17 : 15}px ${'system-ui, sans-serif'}`;
    ctx.fillText(value, right, y);
  }

  function draw(ctx, state, time) {
    const p = state.player;
    if (mapTrack !== state.track.index) buildMap(state.track);

    // lap counter and times
    chip(ctx, 18, 16, 212, 128);
    ctx.fillStyle = PALETTE.paper;
    ctx.font = `bold 30px ${'system-ui, sans-serif'}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`LAP ${Math.min(p.lapsDone + 1, RACE.laps)}/${RACE.laps}`, 36, 52);
    const running = state.phase === 'countdown' ? 0 : Math.max(0, state.raceTime - p.lapStart);
    line(ctx, 'TIME', fmtTime(running), 36, 212, 76);
    line(ctx, 'LAST', fmtTime(p.lastLap), 36, 212, 98);
    line(ctx, 'BEST', fmtTime(p.bestLap), 36, 212, 120);

    // position
    ctx.textAlign = 'center';
    const ord = ORDINALS[Math.max(0, Math.min(ORDINALS.length - 1, p.rank - 1))];
    ctx.font = `bold 54px ${'system-ui, sans-serif'}`;
    ctx.strokeStyle = PALETTE.hudShadow;
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.strokeText(ord, FIELD.width / 2, 70);
    ctx.fillStyle = POS_COLORS[Math.max(0, Math.min(POS_COLORS.length - 1, p.rank - 1))];
    ctx.fillText(ord, FIELD.width / 2, 70);

    // held item
    chip(ctx, FIELD.width - 112, 16, 94, 94);
    const cx = FIELD.width - 65;
    if (p.item >= 0) {
      drawItemIcon(ctx, p.item, cx, 63, 52);
      ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(time * 4));
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.paper;
      ctx.font = `bold 13px ${'system-ui, sans-serif'}`;
      ctx.fillText('SPACE', cx, 132);
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      for (let k = 0; k < 6; k += 1) {
        const a = k * Math.PI / 3 + Math.PI / 6;
        const px = cx + Math.cos(a) * 27;
        const py = 63 + Math.sin(a) * 27;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = PALETTE.box;
      ctx.fill();
      ctx.fillStyle = PALETTE.boxDark;
      ctx.font = `bold 26px ${'system-ui, sans-serif'}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, 65);
      ctx.textBaseline = 'alphabetic';
      ctx.globalAlpha = 1;
    }

    // speed
    chip(ctx, 18, FIELD.height - 86, 200, 68);
    const speed = Math.round(Math.abs(p.s) * 0.35);
    ctx.fillStyle = PALETTE.paper;
    ctx.font = `bold 27px ${'system-ui, sans-serif'}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${speed} km/h`, 36, FIELD.height - 58);
    const ratio = Math.max(0, Math.min(1, Math.abs(p.s) / (KART.topSpeed * KART.boostMult)));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(36, FIELD.height - 42, 164, 9);
    ctx.fillStyle = ratio > 0.99 ? PALETTE.gold : PALETTE.accent;
    ctx.fillRect(36, FIELD.height - 42, 164 * ratio, 9);

    // minimap
    chip(ctx, rect.x, rect.y, rect.w, rect.h);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(247, 244, 232, 0.82)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(mapMain[0], mapMain[1]);
    for (let i = 2; i < mapMain.length; i += 2) ctx.lineTo(mapMain[i], mapMain[i + 1]);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#caa06a';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(mapShort[0], mapShort[1]);
    for (let i = 2; i < mapShort.length; i += 2) ctx.lineTo(mapShort[i], mapShort[i + 1]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.curbWhite;
    ctx.fillRect(mapStart.x - 3, mapStart.y - 3, 6, 6);
    for (let i = state.karts.length - 1; i >= 0; i -= 1) {
      const k = state.karts[i];
      const x = k.x * map.scale + map.ox;
      const y = k.y * map.scale + map.oy;
      ctx.beginPath();
      ctx.arc(x, y, k.isPlayer ? 6.5 : 4.6, 0, Math.PI * 2);
      ctx.fillStyle = TEAMS[k.team].body;
      ctx.fill();
      if (k.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(20, 30, 15, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // mute hint
    ctx.globalAlpha = 0.5;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.paper;
    ctx.font = `13px ${'system-ui, sans-serif'}`;
    ctx.fillText('M — sound', FIELD.width / 2, FIELD.height - 10);
    ctx.globalAlpha = 1;
  }

  return { draw };
}
