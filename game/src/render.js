// Canvas rendering for APEX DRIFT: the track, the cars, the feel.
//
// Everything is drawn in code — no images, no network. The camera follows
// the player without rotating, so the track's shape stays recognisable in
// every screenshot. Skid marks, tyre smoke, wall sparks, speed lines and
// screen shake are the speed and drift feedback (the game is silent by
// design: nothing to hear, everything to see).

import { speedKmh } from './car.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

/** Create a renderer bound to a canvas. Call draw(state) every frame. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 1280;
  let height = 720;
  let shake = 0;

  function resize(w, h) {
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
  }
  resize(1280, 720);

  /** Camera: centred on the player, clamped to the world. */
  function cameraFor(player, track, zoom = 0.62) {
    const cx = Math.max(width / 2 / zoom, Math.min(2600 - width / 2 / zoom, player.x));
    const cy = Math.max(height / 2 / zoom, Math.min(1650 - height / 2 / zoom, player.y));
    return { x: cx, y: cy, zoom };
  }

  function drawTrack(state) {
    const { track } = state;
    // Ground: two-tone infield so the track reads at a glance.
    ctx.fillStyle = track.ground;
    ctx.fillRect(-400, -400, 3400, 2450);
    ctx.fillStyle = track.groundAlt;
    for (let i = 0; i < 40; i++) {
      const gx = ((i * 397) % 2600) - 100;
      const gy = ((i * 631) % 1650) - 100;
      ctx.fillRect(gx, gy, 130, 90);
    }
    drawScenery(state);
    // Asphalt: wide dark ribbon, then a lighter inner ribbon, then edge lines.
    traceCentreline(track, track.width + 34);
    ctx.strokeStyle = track.barrier;
    ctx.lineWidth = track.width + 34;
    ctx.stroke();
    traceCentreline(track, track.width + 8);
    ctx.strokeStyle = track.barrierAlt;
    ctx.lineWidth = track.width + 8;
    ctx.globalAlpha = 0.35;
    ctx.stroke();
    ctx.globalAlpha = 1;
    traceCentreline(track, track.width);
    ctx.strokeStyle = track.asphalt;
    ctx.lineWidth = track.width;
    ctx.stroke();
    // Centre dashes.
    traceCentreline(track, 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Edge lines.
    traceCentreline(track, track.width - 8);
    ctx.strokeStyle = track.asphaltEdge;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;
    drawFinishLine(state);
  }

  function traceCentreline(track, width) {
    ctx.beginPath();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = width;
    const pts = track.points;
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  function drawFinishLine(state) {
    const { track } = state;
    const p = track.points[0];
    const q = track.points[1];
    const angle = Math.atan2(q.y - p.y, q.x - p.x);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    const half = track.width / 2;
    const cell = 11;
    for (let row = -half; row < half; row += cell) {
      for (let col = 0; col < 22; col += cell) {
        const even = (Math.floor(row / cell) + Math.floor(col / cell)) % 2 === 0;
        ctx.fillStyle = even ? '#111111' : '#ffffff';
        ctx.fillRect(col - 11, row, cell, cell);
      }
    }
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', 0, -half - 10);
    ctx.restore();
  }

  function drawScenery(state) {
    const { track } = state;
    for (const s of track.scenery) {
      if (s.kind === 'grandstand') drawGrandstand(s);
      else if (s.kind === 'container') drawContainer(s);
      else if (s.kind === 'tree') drawTrees(s);
      else if (s.kind === 'tyres') drawTyreStack(s);
      else if (s.kind === 'tent') drawTent(s);
      else if (s.kind === 'crane') drawCrane(s);
      else if (s.kind === 'neon') drawNeonSign(s);
      else if (s.kind === 'bridge') drawBridge(s);
      else if (s.kind === 'flame') drawFlameMarker(s);
    }
  }

  function drawGrandstand(s) {
    ctx.fillStyle = '#22242c';
    ctx.fillRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h);
    ctx.fillStyle = '#3a3d47';
    for (let i = 0; i < 5; i++) ctx.fillRect(s.x - s.w / 2 + 8, s.y - s.h / 2 + 10 + i * 14, s.w - 16, 8);
    // Crowd dots.
    const cols = ['#ff5a3c', '#ffd23e', '#39d0ff', '#ffffff', '#ff2e88'];
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(s.x - s.w / 2 + 12 + ((i * 37) % (s.w - 24)), s.y - s.h / 2 + 12 + ((i * 53) % (s.h - 24)), 5, 5);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.label, s.x, s.y - s.h / 2 - 10);
  }

  function drawContainer(s) {
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(s.x - s.w / 2 + (s.w / 6) * i, s.y - s.h / 2);
      ctx.lineTo(s.x - s.w / 2 + (s.w / 6) * i, s.y + s.h / 2);
      ctx.stroke();
    }
    ctx.strokeRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h);
  }

  function drawTrees(s) {
    for (let i = 0; i < s.n; i++) {
      const x = s.x + ((i * 83) % 260) - 130;
      const y = s.y + ((i * 47) % 120) - 60;
      ctx.fillStyle = '#2c4a22';
      ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3f6b2f';
      ctx.beginPath(); ctx.arc(x - 5, y - 5, 13, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawTyreStack(s) {
    for (let i = 0; i < s.n; i++) {
      const x = s.x + i * 34;
      ctx.fillStyle = '#15161a';
      ctx.beginPath(); ctx.arc(x, s.y, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2c2e35';
      ctx.beginPath(); ctx.arc(x, s.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8e4d8';
      ctx.beginPath(); ctx.arc(x, s.y, 15, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.stroke();
    }
  }

  function drawTent(s) {
    ctx.fillStyle = '#f2ede2';
    ctx.beginPath();
    ctx.moveTo(s.x - 70, s.y + 30); ctx.lineTo(s.x, s.y - 42); ctx.lineTo(s.x + 70, s.y + 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8442c';
    ctx.fillRect(s.x - 70, s.y + 30, 140, 8);
    ctx.fillStyle = '#22242c';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.label, s.x, s.y + 58);
  }

  function drawCrane(s) {
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y + 60); ctx.lineTo(s.x, s.y - 90);
    ctx.lineTo(s.x + 130, s.y - 90); ctx.lineTo(s.x + 130, s.y - 55);
    ctx.stroke();
    ctx.fillStyle = '#22242c';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.label, s.x + 60, s.y + 84);
  }

  function drawNeonSign(s) {
    ctx.save();
    ctx.shadowColor = '#ff2e88';
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#ff2e88';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.label, s.x, s.y);
    ctx.shadowColor = '#39d0ff';
    ctx.fillStyle = '#39d0ff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(s.label, s.x, s.y);
    ctx.restore();
  }

  function drawBridge(s) {
    ctx.fillStyle = '#3a3d47';
    ctx.fillRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h);
    ctx.fillStyle = '#565b68';
    ctx.fillRect(s.x - s.w / 2, s.y - s.h / 2, s.w, 10);
    ctx.fillStyle = '#ffd23e';
    for (let i = 0; i < 9; i++) ctx.fillRect(s.x - s.w / 2 + 20 + i * 58, s.y - 4, 30, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NEON BRIDGE — CARS PASS UNDER', s.x, s.y + s.h / 2 + 22);
  }

  function drawFlameMarker(s) {
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 26); ctx.quadraticCurveTo(s.x + 22, s.y + 4, s.x + 10, s.y + 22);
    ctx.quadraticCurveTo(s.x, s.y + 30, s.x - 10, s.y + 22);
    ctx.quadraticCurveTo(s.x - 22, s.y + 4, s.x, s.y - 26);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.label, s.x, s.y + 48);
  }

  /** One car, drawn top-down: distinct silhouette per body type. */
  function drawCar(car, isPlayer, label) {
    const def = car.def;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(2, 4, 26, 13, 0, 0, Math.PI * 2); ctx.fill();
    // Wheels.
    ctx.fillStyle = '#0c0d10';
    const wheelY = def.body === 'boxy' ? 15 : 13;
    for (const [wx, wy] of [[-14, -wheelY], [14, -wheelY], [-14, wheelY], [14, wheelY]]) {
      ctx.fillRect(wx - 7, wy - 5, 14, 10);
    }
    // Body silhouette by type.
    ctx.fillStyle = def.color;
    ctx.strokeStyle = def.colorDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (def.body === 'wedge') {
      ctx.moveTo(30, 0); ctx.lineTo(18, -11); ctx.lineTo(-16, -12); ctx.lineTo(-26, -8);
      ctx.lineTo(-26, 8); ctx.lineTo(-16, 12); ctx.lineTo(18, 11); ctx.closePath();
    } else if (def.body === 'boxy') {
      ctx.moveTo(26, -9); ctx.lineTo(28, 9); ctx.lineTo(-24, 12); ctx.lineTo(-28, 8);
      ctx.lineTo(-28, -8); ctx.lineTo(-24, -12); ctx.closePath();
    } else {
      ctx.moveTo(28, 0); ctx.lineTo(20, -10); ctx.lineTo(-12, -12); ctx.lineTo(-26, -9);
      ctx.lineTo(-26, 9); ctx.lineTo(-12, 12); ctx.lineTo(20, 10); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
    // Cockpit + stripe.
    ctx.fillStyle = '#101319';
    if (def.body === 'wedge') { ctx.beginPath(); ctx.ellipse(-2, 0, 11, 7, 0, 0, Math.PI * 2); ctx.fill(); }
    else if (def.body === 'boxy') { ctx.fillRect(-10, -8, 16, 16); }
    else { ctx.beginPath(); ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = def.accent;
    ctx.fillRect(-24, -2, 14, 4);
    // Rear wing for the wedge, roof stripe for the coupe.
    if (def.body === 'wedge') { ctx.fillStyle = def.colorDark; ctx.fillRect(-30, -13, 5, 26); }
    if (def.body === 'coupe') { ctx.fillStyle = def.accent; ctx.fillRect(8, -2, 10, 4); }
    // Player marker: white ring + name above.
    if (isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    // Name tag (unrotated, readable).
    ctx.fillStyle = isPlayer ? '#ffffff' : 'rgba(255,255,255,0.85)';
    ctx.font = (isPlayer ? 'bold 13px' : '12px') + ' sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, car.x, car.y - 42);
    // Drift smoke ring under a sliding car.
    if (car.drifting) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('DRIFT!', car.x, car.y + 48);
    }
  }

  function drawSkidMarks(state) {
    for (const mark of state.skidMarks) {
      ctx.strokeStyle = `rgba(12,12,14,${Math.max(0, mark.life * 0.55)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
      ctx.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const life = p.life / p.maxLife;
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(230,230,230,${life * 0.55})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - life * 0.6), 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255,210,62,${life})`;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      } else if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(190,160,110,${life * 0.6})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  /** Speed lines at the screen edges when the player is flat out. */
  function drawSpeedLines(state) {
    const player = state.player;
    const speedRatio = Math.abs(player.speed) / player.def.topSpeed;
    if (speedRatio < 0.72 || state.screen !== SCREEN_RACE) return;
    const n = Math.floor((speedRatio - 0.7) * 40);
    ctx.strokeStyle = `rgba(255,255,255,${0.35 * speedRatio})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const a = (i * 2.39996) % (Math.PI * 2); // golden-angle spread
      const r1 = Math.min(width, height) * 0.42;
      const r2 = r1 + 26 + speedRatio * 40;
      const cx = width / 2 + Math.cos(a) * r1;
      const cy = height / 2 + Math.sin(a) * r1;
      const ex = width / 2 + Math.cos(a) * r2;
      const ey = height / 2 + Math.sin(a) * r2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
    }
  }

  /** Start lights: three red lamps, then green GO. */
  function drawCountdownLights(state) {
    const t = state.countdownT; // seconds left in the countdown
    const lit = t > 2 ? 1 : t > 1 ? 2 : t > 0 ? 3 : 0;
    const go = t <= 0;
    const cx = width / 2;
    const cy = 118;
    ctx.fillStyle = 'rgba(10,10,14,0.88)';
    roundRect(cx - 150, cy - 34, 300, 68, 12);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const on = go ? true : i < lit;
      ctx.fillStyle = go ? '#2ee66b' : on ? '#ff2e2e' : '#3a1515';
      if (go || on) { ctx.shadowColor = go ? '#2ee66b' : '#ff2e2e'; ctx.shadowBlur = 18; }
      ctx.beginPath(); ctx.arc(cx - 90 + i * 90, cy, 24, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(go ? 'GO!' : t > 2 ? '3' : t > 1 ? '2' : '1', cx, cy + 62);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** Main draw entry. `state` carries screen, track, cars, particles, HUD data. */
  function draw(state) {
    const player = state.player;
    if (state.screen === SCREEN_TITLE) {
      drawTitle(state);
      return;
    }
    if (state.screen === SCREEN_RESULTS) {
      drawWorld(state);
      drawResults(state);
      return;
    }
    drawWorld(state);
    if (state.screen === SCREEN_COUNTDOWN) drawCountdownLights(state);
    if (state.screen === SCREEN_PAUSED) drawPaused(state);
    if (state.lapFlash > 0 && state.screen === SCREEN_RACE) drawLapBanner(state);
  }

  function drawWorld(state) {
    const player = state.player;
    const cam = cameraFor(player, state.track, state.cameraZoom);
    shake = player.scraping ? 5 : Math.max(0, shake - 0.4);
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;
    ctx.save();
    ctx.clearRect(0, 0, width, height);
    ctx.translate(width / 2 + sx, height / 2 + sy);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    drawTrack(state);
    drawSkidMarks(state);
    drawParticles(state);
    // AI cars first, player on top. Name labels stay readable: the player
    // always, plus the rival directly ahead and the rival directly behind —
    // and a rival's label is hidden when another car is close enough that
    // the two labels would collide into mush.
    const ordered = [...state.cars].sort((a, b) => b.progress - a.progress);
    const playerIdx = ordered.indexOf(player);
    const labelled = new Set([player]);
    if (ordered[playerIdx - 1]) labelled.add(ordered[playerIdx - 1]);
    if (ordered[playerIdx + 1]) labelled.add(ordered[playerIdx + 1]);
    for (const c of state.cars) {
      if (c.isPlayer) continue;
      const crowded = state.cars.some((o) => o !== c && Math.hypot(o.x - c.x, o.y - c.y) < 120);
      drawCar(c, false, labelled.has(c) && !crowded ? (c.driverName || c.name) : '');
    }
    drawCar(player, true, 'YOU · ' + player.name);
    ctx.restore();
    drawSpeedLines(state);
  }

  function drawLapBanner(state) {
    ctx.fillStyle = 'rgba(10,10,14,0.85)';
    roundRect(width / 2 - 170, 150, 340, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.lapFlashLabel, width / 2, 196);
  }

  function drawPaused(state) {
    ctx.fillStyle = 'rgba(8,8,12,0.72)';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', width / 2, 300);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#c9c9d4';
    ctx.fillText('Esc — resume   ·   R — restart race   ·   T — back to title', width / 2, 350);
  }

  function drawTitle(state) {
    const { track, carIndex } = state;
    // Backdrop: the selected track, zoomed out, with a demo car on it.
    ctx.fillStyle = track.ground;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    const scale = Math.min(width / 2700, height / 1750);
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-1300, -825);
    drawTrack(state);
    drawSkidMarks(state);
    for (const c of state.cars) drawCar(c, c.isPlayer, c.driverName || c.name);
    ctx.restore();
    // Dark panel for readability.
    ctx.fillStyle = 'rgba(8,8,14,0.62)';
    ctx.fillRect(0, 0, width, height);
    // Masthead.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('APEX DRIFT', width / 2, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('THREE CIRCUITS · 3 LAPS · 4 CARS · ONE WINNER', width / 2, 132);
    // Track cards.
    state.ui.trackRects = [];
    state.tracks.forEach((t, i) => {
      const x = 150 + i * 340;
      const y = 170;
      const w = 300;
      const h = 150;
      const selected = state.trackIndex === i;
      ctx.fillStyle = selected ? '#ffd23e' : '#2a2a33';
      roundRect(x - 4, y - 4, w + 8, h + 8, 12);
      ctx.fill();
      ctx.fillStyle = selected ? '#ffd23e' : '#1c1c26';
      roundRect(x, y, w, h, 10);
      ctx.fill();
      ctx.fillStyle = selected ? '#14141c' : '#ffd23e';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(t.name, x + w / 2, y + 38);
      ctx.fillStyle = selected ? '#33333f' : '#c9c9d4';
      ctx.font = '15px sans-serif';
      ctx.fillText(t.tagline, x + w / 2, y + 66);
      ctx.font = '13px sans-serif';
      wrapText(t.description, x + 16, y + 88, w - 32, 17);
      ctx.fillStyle = selected ? '#14141c' : '#8a8a96';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(selected ? '● SELECTED — press ' + (i + 1) : 'press ' + (i + 1), x + w / 2, y + h - 12);
      state.ui.trackRects.push({ x, y, w, h, index: i });
    });
    // Car cards.
    state.ui.carRects = [];
    const { carDefs } = state;
    carDefs.forEach((c, i) => {
      const x = 150 + i * 340;
      const y = 350;
      const w = 300;
      const h = 150;
      const selected = carIndex === i;
      ctx.fillStyle = selected ? c.color : 'rgba(20,20,28,0.92)';
      roundRect(x - 4, y - 4, w + 8, h + 8, 12);
      ctx.fill();
      ctx.fillStyle = '#14141c';
      roundRect(x, y, w, h, 10);
      ctx.fill();
      // Mini silhouette.
      ctx.save();
      ctx.translate(x + w / 2, y + 44);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      if (c.body === 'wedge') { ctx.moveTo(52, 0); ctx.lineTo(30, -13); ctx.lineTo(-28, -14); ctx.lineTo(-44, -9); ctx.lineTo(-44, 9); ctx.lineTo(-28, 14); ctx.lineTo(30, 13); ctx.closePath(); }
      else if (c.body === 'boxy') { ctx.fillRect(-48, -14, 96, 28); }
      else { ctx.moveTo(48, 0); ctx.lineTo(34, -12); ctx.lineTo(-22, -14); ctx.lineTo(-46, -10); ctx.lineTo(-46, 10); ctx.lineTo(-22, 14); ctx.lineTo(34, 12); ctx.closePath(); }
      ctx.fill();
      ctx.fillStyle = c.accent;
      ctx.fillRect(-40, -3, 22, 6);
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(c.name, x + w / 2, y + 96);
      ctx.fillStyle = '#c9c9d4';
      ctx.font = '14px sans-serif';
      ctx.fillText(c.tagline, x + w / 2, y + 120);
      ctx.fillStyle = selected ? '#ffffff' : '#8a8a96';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(selected ? '● SELECTED' : 'click to pick', x + w / 2, y + h - 12);
      state.ui.carRects.push({ x, y, w, h, index: i });
    });
    // Race button + controls.
    state.ui.raceRect = { x: width / 2 - 180, y: 530, w: 360, h: 62 };
    ctx.fillStyle = '#2ee66b';
    roundRect(state.ui.raceRect.x, state.ui.raceRect.y, 360, 62, 12);
    ctx.fill();
    ctx.fillStyle = '#0a2412';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('▶  RACE — ENTER', width / 2, 570);
    ctx.fillStyle = '#e8e8ef';
    ctx.font = '16px sans-serif';
    ctx.fillText('Drive: ↑ / W accelerate · ↓ / S brake · ← → / A D steer · R restart · Esc pause', width / 2, 628);
    ctx.fillStyle = '#9a9aa8';
    ctx.font = '14px sans-serif';
    ctx.fillText('3 laps · 3 AI rivals that rubber-band to keep the field close · brake early for the hairpin', width / 2, 656);
    ctx.fillText('APEX DRIFT is an original game — no real cars, no real circuits, all art drawn in code.', width / 2, 680);
  }

  function wrapText(text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    let cy = y;
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x + maxWidth / 2, cy);
        line = word;
        cy += lineHeight;
      } else line = test;
    }
    if (line) ctx.fillText(line, x + maxWidth / 2, cy);
  }

  function drawResults(state) {
    ctx.fillStyle = 'rgba(8,8,14,0.78)';
    ctx.fillRect(0, 0, width, height);
    const r = state.results;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(r.playerPosition === 1 ? '🏆 YOU WIN!' : 'RACE COMPLETE', width / 2, 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(`${state.track.name}  ·  ${state.player.name}  ·  3 LAPS`, width / 2, 158);
    // Results table.
    const x0 = width / 2 - 330;
    const y0 = 200;
    ctx.fillStyle = 'rgba(20,20,28,0.95)';
    roundRect(x0, y0, 660, 250, 12);
    ctx.fill();
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#9a9aa8';
    ctx.fillText('POS', x0 + 50, y0 + 34);
    ctx.fillText('DRIVER', x0 + 190, y0 + 34);
    ctx.fillText('CAR', x0 + 380, y0 + 34);
    ctx.fillText('TOTAL TIME', x0 + 560, y0 + 34);
    r.rows.forEach((row, i) => {
      const y = y0 + 70 + i * 40;
      const isPlayer = row.isPlayer;
      ctx.fillStyle = isPlayer ? '#ffd23e' : '#ffffff';
      ctx.font = (isPlayer ? 'bold 20px' : '20px') + ' sans-serif';
      ctx.fillText('P' + row.position, x0 + 50, y);
      ctx.fillText(row.name, x0 + 190, y);
      ctx.fillText(row.car, x0 + 380, y);
      ctx.fillText(formatTime(row.time), x0 + 560, y);
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px sans-serif';
    ctx.fillText(`Your best lap: ${r.bestLap}   ·   Total: ${r.playerTime}`, width / 2, 486);
    ctx.fillStyle = '#c9c9d4';
    ctx.font = '16px sans-serif';
    ctx.fillText('The finish line meant something: crossing it on lap 3 ended the race.', width / 2, 516);
    state.ui.againRect = { x: width / 2 - 260, y: 550, w: 240, h: 56 };
    state.ui.titleRect = { x: width / 2 + 20, y: 550, w: 240, h: 56 };
    ctx.fillStyle = '#2ee66b';
    roundRect(state.ui.againRect.x, state.ui.againRect.y, 240, 56, 10);
    ctx.fill();
    ctx.fillStyle = '#0a2412';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('↻ RACE AGAIN (R)', width / 2 - 140, 586);
    ctx.fillStyle = '#ffffff';
    roundRect(state.ui.titleRect.x, state.ui.titleRect.y, 240, 56, 10);
    ctx.fill();
    ctx.fillStyle = '#14141c';
    ctx.fillText('CHANGE CAR (T)', width / 2 + 140, 586);
  }

  return { draw, resize, get width() { return width; }, get height() { return height; } };
}

/** Format seconds as M:SS.mmm. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Speed in km/h, exported for the HUD module. */
export { speedKmh };
