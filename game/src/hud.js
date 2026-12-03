// HUD for APEX DRIFT: the top bar and the minimap.
//
// The interface stays off the road: a dark top bar holds lap, position,
// time and speed; the minimap sits in a corner. Nothing overlaps the track
// centre, so the racing line is always visible.

import { LAP_COUNT } from './tracks.js';
import { formatTime, speedKmh } from './render.js';

/**
 * Draw the in-race HUD on top of the world view.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} state race state (player, cars, positions, track, timer)
 * @param {number} width canvas width
 * @param {number} height canvas height
 */
export function drawHud(ctx, state, width, height) {
  const player = state.player;
  const position = state.positions.get(player) ?? 4;
  // --- top bar ---
  ctx.fillStyle = 'rgba(10,10,16,0.88)';
  ctx.fillRect(0, 0, width, 64);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(0, 64, width, 3);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Game wordmark.
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('APEX DRIFT', 18, 28);
  ctx.fillStyle = '#9a9aa8';
  ctx.font = '13px sans-serif';
  ctx.fillText(state.track.name, 18, 50);
  // Lap.
  drawHudCell(ctx, 250, 'LAP', `${Math.min(player.lap, LAP_COUNT)}/${LAP_COUNT}`);
  // Position, big and coloured: gold for P1.
  ctx.fillStyle = position === 1 ? '#ffd23e' : '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`P${position}/4`, 430, 44);
  ctx.fillStyle = '#9a9aa8';
  ctx.font = '12px sans-serif';
  ctx.fillText('POSITION', 430, 58);
  // Race time.
  drawHudCell(ctx, 560, 'TIME', formatTime(state.raceTime));
  // Best lap.
  drawHudCell(ctx, 730, 'BEST LAP', formatTime(player.bestLap));
  // Speed, the biggest number on the bar.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`${speedKmh(player)}`, width - 78, 42);
  ctx.fillStyle = '#9a9aa8';
  ctx.font = '13px sans-serif';
  ctx.fillText('km/h', width - 30, 42);
  // Speed bar under the number.
  const ratio = Math.abs(player.speed) / player.def.topSpeed;
  ctx.fillStyle = '#2a2a33';
  ctx.fillRect(width - 230, 50, 200, 7);
  ctx.fillStyle = player.drifting ? '#ff7a1a' : '#2ee66b';
  ctx.fillRect(width - 230, 50, 200 * ratio, 7);
  // Status flag under the speed bar: drift / off-track / scrape reads at once.
  ctx.textAlign = 'right';
  ctx.fillStyle = player.drifting ? '#ff7a1a' : player.offTrack ? '#ffb84d' : player.scraping ? '#ff5a5a' : '#2ee66b';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(player.drifting ? 'DRIFT!' : player.offTrack ? 'OFF TRACK — SLOW' : player.scraping ? 'WALL SCRAPE!' : 'GRIP', width - 30, 78);
  // Gap to the car ahead, when it matters.
  if (state.gapText) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c9c9d4';
    ctx.font = '14px sans-serif';
    ctx.fillText(state.gapText, width / 2, 92);
  }
  drawMinimap(ctx, state, width, height);
}

function drawHudCell(ctx, x, label, value) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9a9aa8';
  ctx.font = '12px sans-serif';
  ctx.fillText(label, x, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(value, x, 50);
}

/** Track outline + car dots, bottom-right corner. */
export function drawMinimap(ctx, state, width, height) {
  const { track } = state;
  const mw = 218;
  const mh = 138;
  const mx = width - mw - 16;
  const my = height - mh - 16;
  ctx.fillStyle = 'rgba(10,10,16,0.82)';
  ctx.fillRect(mx - 8, my - 8, mw + 16, mh + 16);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx - 8, my - 8, mw + 16, mh + 16);
  const scale = Math.min(mw / 2600, mh / 1650);
  const ox = mx + (mw - 2600 * scale) / 2;
  const oy = my + (mh - 1650 * scale) / 2;
  // Track outline.
  ctx.beginPath();
  track.points.forEach((p, i) => {
    const x = ox + p.x * scale;
    const y = oy + p.y * scale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = track.barrier;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Finish line tick.
  const f = track.points[0];
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(ox + f.x * scale - 3, oy + f.y * scale - 3, 6, 6);
  // Car dots.
  for (const car of state.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : car.def.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#9a9aa8';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TRACK MAP', mx, my - 12 + 8);
}
