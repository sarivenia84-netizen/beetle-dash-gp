// The frames around the race: screen names shared with the boot probes, the canvas-drawn
// title (logo, track picker, START RACE button, controls help), the results board and the
// little helpers the HUD borrows. Drawing only runs in a browser; the constants and text
// helpers are import-safe for the plain-Node rule tests.

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_FINISH = 'finish';
export const SCREEN_RESULTS = 'results';

/** Which screen a race phase paints. */
export function screenForPhase(phase) {
  if (phase === 'countdown') return SCREEN_COUNTDOWN;
  if (phase === 'racing') return SCREEN_RACING;
  if (phase === 'finish') return SCREEN_FINISH;
  if (phase === 'results') return SCREEN_RESULTS;
  return SCREEN_TITLE;
}

/** 1st, 2nd, 3rd ... for the HUD and the results board. */
export function ordinal(rank) {
  const last = rank % 10;
  const teen = rank % 100 >= 11 && rank % 100 <= 13;
  if (last === 1 && !teen) return `${rank}st`;
  if (last === 2 && !teen) return `${rank}nd`;
  if (last === 3 && !teen) return `${rank}rd`;
  return `${rank}th`;
}

/** Seconds as M:SS.hh for the lap boards. */
export function clockTime(t) {
  if (!(t > 0)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = Math.floor(t - m * 60);
  const h = Math.floor((t - m * 60 - s) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(h).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------- buttons */

export const BUTTONS = {
  start: { x: 486, y: 470, w: 308, h: 64 },
  prev: { x: 400, y: 352, w: 46, h: 46 },
  next: { x: 834, y: 352, w: 46, h: 46 },
  again: { x: 420, y: 594, w: 240, h: 56 },
  title: { x: 690, y: 594, w: 240, h: 56 },
};

export function hitButton(b, x, y) {
  return x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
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

/* ------------------------------------------------------------------- a mascot beetle */

/** The game's beetle mascot, drawn at any size centred on (x, y). */
export function drawBeetle(ctx, x, y, size, time) {
  const r = size / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin((time || 0) * 1.4) * 0.06);
  // legs
  ctx.strokeStyle = '#26262b';
  ctx.lineWidth = Math.max(2, r * 0.09);
  for (const side of [-1, 1]) {
    for (let l = 0; l < 3; l += 1) {
      const phase = (time || 0) * 6 + l * 2.1 + (side > 0 ? Math.PI : 0);
      const swing = Math.sin(phase) * r * 0.16;
      ctx.beginPath();
      ctx.moveTo((l - 1) * r * 0.55, side * r * 0.42);
      ctx.lineTo((l - 1) * r * 0.55 + swing, side * r * 0.86);
      ctx.stroke();
    }
  }
  // shell
  ctx.fillStyle = '#8f231c';
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0453a';
  ctx.beginPath();
  ctx.ellipse(-r * 0.05, 0, r * 0.9, r * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8f231c';
  ctx.lineWidth = Math.max(2, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, 0);
  ctx.lineTo(r * 0.55, 0);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, side * r * 0.3, r * 0.16, r * 0.11, side * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // head + antennae
  ctx.fillStyle = '#26262b';
  ctx.beginPath();
  ctx.ellipse(r * 0.82, 0, r * 0.3, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  const wag = Math.sin((time || 0) * 8) * 0.3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(r * 1.0, side * r * 0.12);
    ctx.quadraticCurveTo(r * 1.3, side * (r * 0.3 + wag * r * 0.3), r * 1.45, side * (r * 0.5 + wag * r * 0.4));
    ctx.stroke();
    ctx.fillStyle = '#ffd977';
    ctx.beginPath();
    ctx.arc(r * 1.45, side * (r * 0.5 + wag * r * 0.4), r * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#26262b';
  }
  ctx.restore();
}

/* ------------------------------------------------------------------- title screen */

function panel(ctx, x, y, w, h, r) {
  ctx.fillStyle = 'rgba(20, 34, 16, 0.72)';
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(253, 248, 231, 0.25)';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, r);
  ctx.stroke();
}

function button(ctx, b, label, hot, size) {
  ctx.fillStyle = hot ? '#ffd977' : '#f4f2e9';
  rr(ctx, b.x, b.y, b.w, b.h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24, 40, 20, 0.6)';
  ctx.lineWidth = 3;
  rr(ctx, b.x, b.y, b.w, b.h, 14);
  ctx.stroke();
  ctx.fillStyle = '#23400f';
  ctx.font = `700 ${size || 24}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
}

/** The title screen: logo, track picker, START RACE, controls help. */
export function drawTitle(ctx, opts) {
  const { trackName, trackBlurb, trackIndex, trackCount, bestLap, pointer, time } = opts;

  // checker strip along the top
  for (let i = 0; i < 32; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#f4f2e9' : '#26262b';
    ctx.fillRect(i * 40, 0, 40, 18);
  }

  // logo
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  drawBeetle(ctx, 640, 132, 108, time);
  ctx.font = '700 96px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(20, 34, 16, 0.85)';
  ctx.fillText('BEETLE DASH', 646, 268);
  ctx.fillStyle = '#fdf8e7';
  ctx.fillText('BEETLE DASH', 640, 262);
  // GP badge
  ctx.fillStyle = '#ffd977';
  ctx.beginPath();
  ctx.arc(936, 236, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#23400f';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#23400f';
  ctx.font = '700 44px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('GP', 936, 252);
  ctx.font = '600 20px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#fdf8e7';
  ctx.fillText('a sunny garden circuit · six beetle karts · three laps', 640, 306);

  // track picker
  panel(ctx, 330, 340, 620, 116, 18);
  ctx.font = '700 34px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#fdf8e7';
  ctx.fillText(trackName, 640, 386);
  if (bestLap) {
    // a second small line under the name: this track's record lap, when one exists
    ctx.font = '600 14px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#ffd977';
    ctx.fillText(`track record  ${bestLap}`, 640, 407);
  }
  ctx.font = '600 16px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#dce8c2';
  ctx.fillText(trackBlurb, 640, 429);
  ctx.fillStyle = '#ffd977';
  ctx.fillText(`${trackIndex + 1} of ${trackCount} · press ◄ ► to swap`, 640, 448);
  const hotPrev = pointer && hitButton(BUTTONS.prev, pointer.x, pointer.y);
  const hotNext = pointer && hitButton(BUTTONS.next, pointer.x, pointer.y);
  button(ctx, BUTTONS.prev, '◄', hotPrev, 22);
  button(ctx, BUTTONS.next, '►', hotNext, 22);

  // start button
  const hotStart = pointer && hitButton(BUTTONS.start, pointer.x, pointer.y);
  button(ctx, BUTTONS.start, 'START RACE', hotStart, 28);

  // controls help
  panel(ctx, 210, 560, 860, 118, 16);
  ctx.font = '600 17px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#fdf8e7';
  ctx.fillText('ARROWS or WASD  steer · accelerate · brake          SPACE  use item', 640, 594);
  ctx.fillText('SHIFT (hold while turning)  drift for a mini-turbo          M  mute          R  restart', 640, 626);
  ctx.fillStyle = '#dce8c2';
  ctx.font = '600 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('psst — somewhere out on the lawn there is a dirt cut that skips the east inlet. try hugging the inside edge.', 640, 660);
}

/** The results board over a dimmed world. */
export function drawResults(ctx, state, pointer) {
  ctx.fillStyle = 'rgba(16, 28, 12, 0.66)';
  ctx.fillRect(0, 0, 1280, 720);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const win = state.player.rank === 1;
  ctx.font = '700 64px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(20, 34, 16, 0.85)';
  ctx.fillText(win ? 'VICTORY LAP!' : 'RACE COMPLETE', 644, 116);
  ctx.fillStyle = win ? '#ffd977' : '#fdf8e7';
  ctx.fillText(win ? 'VICTORY LAP!' : 'RACE COMPLETE', 640, 112);
  if (win) drawBeetle(ctx, 640, 168, 64, state.raceTime);

  const boardX = 420;
  const boardY = win ? 208 : 178;
  const rowH = 44;
  ctx.fillStyle = 'rgba(20, 34, 16, 0.8)';
  rr(ctx, boardX, boardY, 440, rowH * 6 + 56, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(253, 248, 231, 0.25)';
  ctx.lineWidth = 2;
  rr(ctx, boardX, boardY, 440, rowH * 6 + 56, 18);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.font = '600 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#dce8c2';
  ctx.textAlign = 'left';
  ctx.fillText('FINISH ORDER', boardX + 24, boardY + 26);
  ctx.textAlign = 'right';
  ctx.fillText('TIME', boardX + 416, boardY + 26);

  for (let i = 0; i < state.standings.length; i += 1) {
    const row = state.standings[i];
    const y = boardY + 52 + i * rowH;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255, 217, 119, 0.22)';
      rr(ctx, boardX + 10, y - 16, 420, rowH - 4, 10);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.font = '700 20px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = row.isPlayer ? '#ffd977' : '#fdf8e7';
    ctx.fillText(`${ordinal(row.rank)}`, boardX + 26, y + 4);
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(boardX + 96, y + 3, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 34, 16, 0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = row.isPlayer ? '#ffd977' : '#fdf8e7';
    ctx.font = '600 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(row.name, boardX + 118, y + 4);
    ctx.textAlign = 'right';
    ctx.font = '600 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = row.time > 0 ? '#fdf8e7' : 'rgba(220, 232, 194, 0.55)';
    ctx.fillText(row.time > 0 ? clockTime(row.time) : 'racing…', boardX + 416, y + 4);
  }

  ctx.textBaseline = 'middle';
  const hotAgain = pointer && hitButton(BUTTONS.again, pointer.x, pointer.y);
  const hotTitle = pointer && hitButton(BUTTONS.title, pointer.x, pointer.y);
  button(ctx, BUTTONS.again, 'RACE AGAIN  (R)', hotAgain, 20);
  button(ctx, BUTTONS.title, 'TITLE  (T)', hotTitle, 20);
  ctx.textBaseline = 'alphabetic';
}
