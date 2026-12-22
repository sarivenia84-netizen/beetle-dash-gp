// The frames around the race: the title (canvas-drawn logo, track picker, START RACE button and
// the controls help), the 3-2-1-GO countdown numbers, the FINISH banner and the results board —
// plus the screen names the game switches between and the button rectangles for hit tests.
import { FIELD, PALETTE, FONT, RACE, ORDINALS, TEAMS, fmtTime } from './config.js';
import { TRACKS, TRACK_COUNT } from './track.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_FINISH = 'finish';
export const SCREEN_RESULTS = 'results';

export const BUTTONS = {
  start: { x: 470, y: 480, w: 340, h: 72 },
  prev: { x: 386, y: 366, w: 52, h: 48 },
  next: { x: 842, y: 366, w: 52, h: 48 },
  again: { x: 490, y: 596, w: 300, h: 62 },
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

/** A big beetle-kart emblem, drawn in code: wheels, shell with spots, head, eyes, antennae. */
function drawBeetleEmblem(ctx, x, y, s, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(30, 50, 20, 0.25)';
  ctx.beginPath();
  ctx.ellipse(3, 12, 66, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2b28';
  for (const [wx, wy, ww, wh] of [[30, -40, 26, 15], [30, 25, 26, 15], [-46, -44, 30, 17], [-46, 27, 30, 17]]) {
    rr(ctx, wx, wy, ww, wh, 6);
    ctx.fill();
  }
  ctx.fillStyle = '#e0453a';
  ctx.strokeStyle = '#a92f28';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 56, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a92f28';
  ctx.beginPath();
  ctx.ellipse(-14, 0, 30, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2907f';
  for (const [sx, sy] of [[-26, -11], [-26, 11], [-6, 0], [-40, 0]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 6.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#a92f28';
  ctx.beginPath();
  ctx.arc(50, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(55, -6.5, 4.6, 0, Math.PI * 2);
  ctx.arc(55, 6.5, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath();
  ctx.arc(57.5, -6.5, 2.1, 0, Math.PI * 2);
  ctx.arc(57.5, 6.5, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a92f28';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(56, -11);
  ctx.quadraticCurveTo(72, -22, 84, -26);
  ctx.moveTo(56, 11);
  ctx.quadraticCurveTo(72, 22, 84, 26);
  ctx.stroke();
  ctx.fillStyle = '#a92f28';
  ctx.beginPath();
  ctx.arc(84, -26, 4.4, 0, Math.PI * 2);
  ctx.arc(84, 26, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTitle(ctx, trackIndex, pointer) {
  // sky, sun, clouds
  ctx.fillStyle = PALETTE.sky;
  ctx.fillRect(0, 0, FIELD.width, 200);
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(142, 92, 76, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(142, 92, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (const [cx, cy, s] of [[430, 74, 1], [790, 52, 0.8], [1090, 96, 1.1]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 44 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30 * s, cy - 10 * s, 30 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 30 * s, cy - 6 * s, 26 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // lawn with mowing stripes
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 200, FIELD.width, FIELD.height - 200);
  ctx.fillStyle = PALETTE.grassStripe;
  for (let y = 200; y < FIELD.height; y += 92) ctx.fillRect(0, y, FIELD.width, 46);
  // hedge line where sky meets lawn
  ctx.fillStyle = PALETTE.hedge;
  for (let x = 0; x < FIELD.width + 40; x += 52) {
    ctx.beginPath();
    ctx.arc(x, 202, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  // scattered flowers
  const rng = createRandom(42);
  const colors = ['#ffffff', '#f2a3c0', '#f2c14e'];
  for (let i = 0; i < 52; i += 1) {
    const fx = 30 + rng() * (FIELD.width - 60);
    const fy = 236 + rng() * (FIELD.height - 280);
    ctx.fillStyle = colors[Math.floor(rng() * 3)];
    ctx.beginPath();
    ctx.arc(fx, fy, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // logo: emblem, then the name in big outlined letters, then the GP badge
  drawBeetleEmblem(ctx, 640, 122, 1.02, -0.3);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `bold 76px ${FONT}`;
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeText('BEETLE DASH', 640, 278);
  ctx.fillStyle = PALETTE.paper;
  ctx.fillText('BEETLE DASH', 640, 278);
  rr(ctx, 565, 302, 150, 60, 18);
  ctx.fillStyle = PALETTE.accent;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `bold 38px ${FONT}`;
  ctx.fillText('G P', 640, 346);

  // track picker
  const meta = TRACKS[trackIndex];
  for (const side of [BUTTONS.prev, BUTTONS.next]) {
    const hover = pointer && hitButton(side, pointer.x, pointer.y);
    rr(ctx, side.x, side.y, side.w, side.h, 12);
    ctx.fillStyle = hover ? 'rgba(44, 62, 40, 0.95)' : 'rgba(28, 42, 25, 0.85)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = PALETTE.paper;
    ctx.font = `bold 28px ${FONT}`;
    ctx.fillText(side === BUTTONS.prev ? '‹' : '›', side.x + side.w / 2, side.y + 34);
  }
  ctx.font = `bold 30px ${FONT}`;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 7;
  ctx.strokeText(meta.name, 640, 400);
  ctx.fillStyle = PALETTE.paper;
  ctx.fillText(meta.name, 640, 400);
  ctx.font = `19px ${FONT}`;
  ctx.fillStyle = 'rgba(28, 42, 25, 0.85)';
  ctx.fillText(meta.blurb, 640, 442);

  // START RACE
  const hover = pointer && hitButton(BUTTONS.start, pointer.x, pointer.y);
  rr(ctx, BUTTONS.start.x, BUTTONS.start.y, BUTTONS.start.w, BUTTONS.start.h, 18);
  ctx.fillStyle = hover ? '#f7b943' : PALETTE.accent;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `bold 31px ${FONT}`;
  ctx.fillText('START RACE', 640, BUTTONS.start.y + 47);

  // controls help
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = 'rgba(28, 42, 25, 0.9)';
  ctx.fillText('↑ / W accelerate      ↓ / S brake      ← → / A D steer', 640, 606);
  ctx.fillText('SPACE — use item      hold SHIFT (or SPACE) while turning — drift', 640, 638);
  ctx.font = `17px ${FONT}`;
  ctx.fillStyle = 'rgba(28, 42, 25, 0.65)';
  ctx.fillText('M — sound on/off      find the dirt shortcut — it is shorter, but slower', 640, 668);
}

function drawCountdown(ctx, t) {
  if (t < 0.5) return;
  const mark = Math.min(3, Math.floor((t - 0.5) / 1));
  const phase = (t - 0.5) % 1;
  const pop = 1 + 0.3 * Math.max(0, 1 - phase * 3);
  const label = mark >= 3 ? 'GO!' : String(3 - mark);
  const color = mark >= 3 ? '#58c24f' : mark === 0 ? '#f7f4e8' : mark === 1 ? '#f2c14e' : '#f2903a';
  ctx.save();
  // high on the screen, clear of the karts lined up on the grid below
  ctx.translate(FIELD.width / 2, 150);
  ctx.scale(pop, pop);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 130px ${FONT}`;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 14;
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(label, 0, 0);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

function drawBanner(ctx, state) {
  ctx.fillStyle = 'rgba(20, 30, 15, 0.45)';
  ctx.fillRect(0, 236, FIELD.width, 156);
  ctx.textAlign = 'center';
  ctx.font = `bold 86px ${FONT}`;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 12;
  ctx.strokeText('FINISH!', FIELD.width / 2, 322);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('FINISH!', FIELD.width / 2, 322);
  ctx.font = `28px ${FONT}`;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 6;
  const line = `You placed ${ORDINALS[Math.max(0, state.player.rank - 1)]}!`;
  ctx.strokeText(line, FIELD.width / 2, 368);
  ctx.fillStyle = PALETTE.paper;
  ctx.fillText(line, FIELD.width / 2, 368);
}

const ROW_COLORS = ['#f2c14e', '#dfe4ea', '#d2915b', '#f7f4e8', '#f7f4e8', '#f7f4e8'];

function drawResults(ctx, state, pointer) {
  ctx.fillStyle = 'rgba(10, 16, 8, 0.5)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  rr(ctx, 270, 92, 740, 580, 20);
  ctx.fillStyle = 'rgba(24, 36, 22, 0.95)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.paper;
  ctx.font = `bold 40px ${FONT}`;
  ctx.fillText('RACE RESULTS', 316, 150);
  ctx.font = `18px ${FONT}`;
  ctx.fillStyle = '#a8b89c';
  ctx.fillText(`${state.track.name} — ${RACE.laps} laps`, 316, 178);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#a8b89c';
  ctx.font = `15px ${FONT}`;
  ctx.fillText('best lap', 950, 178);

  for (let i = 0; i < state.standings.length; i += 1) {
    const s = state.standings[i];
    const y = 212 + i * 60;
    if (s.isPlayer) {
      ctx.fillStyle = 'rgba(242, 160, 50, 0.14)';
      ctx.fillRect(292, y - 24, 696, 52);
    }
    ctx.textAlign = 'left';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillStyle = ROW_COLORS[i] ?? PALETTE.paper;
    ctx.fillText(ORDINALS[i], 316, y + 8);
    ctx.fillStyle = TEAMS[s.team].body;
    ctx.strokeStyle = TEAMS[s.team].dark;
    ctx.lineWidth = 2;
    ctx.fillRect(386, y - 10, 30, 20);
    ctx.strokeRect(386, y - 10, 30, 20);
    ctx.font = `24px ${FONT}`;
    ctx.fillStyle = PALETTE.paper;
    ctx.fillText(TEAMS[s.team].name + (s.isPlayer ? ' — you' : ''), 432, y + 8);
    ctx.textAlign = 'right';
    if (s.time >= 0) {
      ctx.font = `16px ${FONT}`;
      ctx.fillStyle = '#a8b89c';
      ctx.fillText(fmtTime(s.best), 950, y + 8);
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillStyle = PALETTE.paper;
      ctx.fillText(fmtTime(s.time), 962, y + 8);
    } else {
      // still racing when the board froze: just a dash, no stray best lap beside it
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillStyle = '#a8b89c';
      ctx.fillText('—', 962, y + 8);
    }
  }

  const hover = pointer && hitButton(BUTTONS.again, pointer.x, pointer.y);
  rr(ctx, BUTTONS.again.x, BUTTONS.again.y, BUTTONS.again.w, BUTTONS.again.h, 16);
  ctx.fillStyle = hover ? '#f7b943' : PALETTE.accent;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText('RESTART — R', FIELD.width / 2, BUTTONS.again.y + 41);
}

export { drawTitle, drawCountdown, drawBanner, drawResults };
