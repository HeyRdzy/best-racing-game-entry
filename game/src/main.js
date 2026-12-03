// Boot and the one loop for APEX DRIFT: THREE CIRCUITS.
//
// Screens: title (pick a track + a car, watch the demo cars circulate) ->
// countdown (3-2-1-GO start lights) -> race (3 laps, 4 cars) -> results.
// The loop runs in fixed 1/60 s steps. `?shot=start|cover|battle|results`
// stages a real gameplay scene instead of the title screen and sets
// window.__shotReady when it has been painted twice, for screenshots.
// `?auto=1` drives the player with the same autopilot the AI uses, so a
// headless browser can play a whole race hands-free. `window.__apex`
// exposes a small read-only summary for testing.

import { TRACKS, LAP_COUNT, pointAtDistance, nearestOnTrack } from './tracks.js';
import { CAR_DEFS, createCar, stepCarPhysics, gridSlot, speedKmh } from './car.js';
import { AI_DRIVERS, createAiDriver, driveAi, racePositions } from './ai.js';
import { createRenderer, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS, formatTime } from './render.js';
import { drawHud } from './hud.js';
import { createInput, insideRect, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_TITLE, ACTION_TRACK_1, ACTION_TRACK_2, ACTION_TRACK_3, ACTION_CAR_NEXT } from './input.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const autoPlay = params.get('auto') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261203;

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas);

// --- deterministic demo wobble (title backdrop) ---------------------------
let rngState = seed >>> 0;
function random() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}

// --- game state ------------------------------------------------------------
const state = {
  screen: SCREEN_TITLE,
  trackIndex: 0,
  carIndex: 2, // Balanced by default
  track: TRACKS[0],
  tracks: TRACKS,
  carDefs: CAR_DEFS.filter((d) => !d.aiOnly), // title screen shows the 3 picks
  cars: [],
  aiDrivers: [],
  player: null,
  positions: new Map(),
  raceTime: 0,
  countdownT: 3,
  lapFlash: 0,
  lapFlashLabel: '',
  skidMarks: [],
  particles: [],
  results: null,
  gapText: '',
  finishDelay: 0,
  ui: { trackRects: [], carRects: [], raceRect: null, againRect: null, titleRect: null },
};

function setStatus(text) {
  statusEl.textContent = text;
}

/** Place the cars on the grid and (re)start the race clock. */
function setupRace(trackIndex, carIndex) {
  state.trackIndex = trackIndex;
  state.carIndex = carIndex;
  state.track = TRACKS[trackIndex];
  state.skidMarks = [];
  state.particles = [];
  state.raceTime = 0;
  state.countdownT = 3;
  state.lapFlash = 0;
  state.results = null;
  state.finishDelay = 0;
  state.gapText = '';
  const selectable = CAR_DEFS.filter((d) => !d.aiOnly);
  const playerDef = selectable[carIndex];
  const rivals = CAR_DEFS.filter((d) => d.id !== playerDef.id); // 3 rivals, incl. Phantom
  const grid = [
    { def: playerDef, isPlayer: true, slot: 0, side: -1, name: 'YOU' },
    { def: rivals[0], isPlayer: false, slot: 0, side: 1, name: AI_DRIVERS[0].name },
    { def: rivals[1], isPlayer: false, slot: 1, side: -1, name: AI_DRIVERS[1].name },
    { def: rivals[2], isPlayer: false, slot: 1, side: 1, name: AI_DRIVERS[2].name },
  ];
  state.cars = grid.map((g) => {
    const slot = gridSlot(state.track, g.slot, g.side);
    const car = createCar(g.def, slot.x, slot.y, slot.angle, g.isPlayer);
    car.driverName = g.name;
    const near = nearestOnTrack(state.track, car.x, car.y, 0);
    car.trackIndex = near.index;
    car.lastAlong = near.along;
    car.progress = near.along - state.track.totalLength; // behind the line
    return car;
  });
  state.player = state.cars.find((c) => c.isPlayer);
  state.aiDrivers = state.cars
    .filter((c) => !c.isPlayer)
    .map((car, i) => createAiDriver(AI_DRIVERS[i], car));
  state.positions = racePositions(state.cars);
  state.screen = SCREEN_COUNTDOWN;
  setStatus(`Race on ${state.track.name}. Countdown.`);
}

/** Title backdrop: four cars circulating the selected track on autopilot. */
function setupTitleDemo() {
  state.track = TRACKS[state.trackIndex];
  state.skidMarks = [];
  state.particles = [];
  state.cars = [0, 1, 2, 3].map((i) => {
    const along = (state.track.totalLength * i) / 4;
    const p = pointAtDistance(state.track, along);
    const car = createCar(CAR_DEFS[i % CAR_DEFS.length], p.x, p.y, p.angle, i === 0);
    car.driverName = i === 0 ? 'YOU' : AI_DRIVERS[(i - 1) % 3].name;
    car.speed = 200;
    car.velX = Math.cos(p.angle) * 200;
    car.velY = Math.sin(p.angle) * 200;
    const near = nearestOnTrack(state.track, car.x, car.y, 0);
    car.trackIndex = near.index;
    car.lastAlong = near.along;
    car.progress = near.along;
    return car;
  });
  state.player = state.cars[0];
  state.aiDrivers = state.cars.slice(1).map((car, i) => createAiDriver(AI_DRIVERS[i], car));
  state.positions = racePositions(state.cars);
  state.screen = SCREEN_TITLE;
  setStatus('APEX DRIFT title screen. Pick a track and a car, then race.');
}

/** One AI step for a title-demo car (no race clock, no laps). */
function stepTitleCar(ai, dt) {
  driveAi(ai, state.track, dt, ai.car.progress, state.raceTime);
}

/** Spawn a smoke/spark/dust particle at a world position. */
function spawnParticle(kind, x, y) {
  if (state.particles.length > 220) state.particles.shift();
  state.particles.push({
    kind,
    x: x + (random() - 0.5) * 14,
    y: y + (random() - 0.5) * 14,
    vx: (random() - 0.5) * 30,
    vy: (random() - 0.5) * 30,
    size: 6 + random() * 9,
    life: 0.55 + random() * 0.35,
    maxLife: 0.9,
  });
}

/** Record a skid-mark segment behind a sliding car. */
function addSkidMark(car) {
  if (state.skidMarks.length > 700) state.skidMarks.splice(0, 40);
  const backX = car.x - Math.cos(car.angle) * 18;
  const backY = car.y - Math.sin(car.angle) * 18;
  const nx = -Math.sin(car.angle);
  const ny = Math.cos(car.angle);
  for (const side of [-9, 9]) {
    state.skidMarks.push({
      x1: backX + nx * side, y1: backY + ny * side,
      x2: backX + nx * side - car.velX * STEP * 2, y2: backY + ny * side - car.velY * STEP * 2,
      life: 1,
    });
  }
}

/** Lap bookkeeping after a physics step: lap++ and finish detection. */
function updateLapAndFinish(car, dt) {
  car.raceTime += dt;
  const lapLine = car.lap * state.track.totalLength;
  if (car.progress >= lapLine) {
    const lapMs = car.raceTime - car.lapStart;
    if (car.lap > 0 && lapMs > 5) {
      car.lastLapMs = lapMs;
      if (lapMs < car.bestLap) car.bestLap = lapMs;
    }
    car.lap += 1;
    car.lapStart = car.raceTime;
    if (car.isPlayer) {
      if (car.lap <= LAP_COUNT) {
        state.lapFlash = 2.2;
        state.lapFlashLabel = car.lap === LAP_COUNT ? 'FINAL LAP!' : `LAP ${car.lap}`;
        setStatus(`${state.lapFlashLabel} — ${car.name} on lap ${car.lap} of ${LAP_COUNT}.`);
      }
    }
  }
  if (!car.finished && car.progress >= LAP_COUNT * state.track.totalLength) {
    car.finished = true;
    car.finishTime = car.raceTime;
    if (car.isPlayer) {
      state.finishDelay = 1.6;
      setStatus(`Finished! ${formatTime(car.finishTime)}.`);
    }
  }
}

/** Build the results table once the player has finished. */
function buildResults() {
  const raceTime = state.raceTime;
  const rows = state.cars.map((car) => {
    let time = car.finishTime;
    if (!car.finished) {
      // Projected finish: remaining distance at the car's recent speed.
      const remaining = Math.max(0, LAP_COUNT * state.track.totalLength - car.progress);
      const avg = Math.max(120, Math.abs(car.speed));
      time = raceTime + remaining / avg;
    }
    return {
      name: car.driverName || car.name,
      car: car.name,
      isPlayer: car.isPlayer,
      time,
      finished: car.finished,
    };
  });
  rows.sort((a, b) => a.time - b.time);
  rows.forEach((row, i) => { row.position = i + 1; });
  const playerRow = rows.find((r) => r.isPlayer);
  state.results = {
    rows,
    playerPosition: playerRow.position,
    playerTime: formatTime(playerRow.time),
    bestLap: formatTime(state.player.bestLap),
  };
  state.screen = SCREEN_RESULTS;
  setStatus(`Race complete. You finished P${playerRow.position}. Best lap ${state.results.bestLap}.`);
}

/** Gap text for the HUD: who is ahead/behind and by how much. */
function updateGapText() {
  const player = state.player;
  const ahead = state.cars
    .filter((c) => c !== player && c.progress > player.progress)
    .sort((a, b) => a.progress - b.progress)[0];
  const behind = state.cars
    .filter((c) => c !== player && c.progress <= player.progress)
    .sort((a, b) => b.progress - a.progress)[0];
  if (player.finished) { state.gapText = ''; return; }
  if (ahead) {
    const gap = (ahead.progress - player.progress) / Math.max(120, Math.abs(player.speed));
    state.gapText = `P${state.positions.get(player)}/4 · ${gap.toFixed(1)}s behind ${ahead.driverName || ahead.name}`;
  } else if (behind) {
    const gap = (player.progress - behind.progress) / Math.max(120, Math.abs(player.speed));
    state.gapText = `P1/4 · ${gap.toFixed(1)}s ahead of ${behind.driverName || behind.name}`;
  } else state.gapText = '';
}

/** Autopilot for the player (used by ?auto=1 and by shot staging). */
function drivePlayerAutopilot(dt) {
  const ghost = { car: state.player, skill: 0.97, aggression: 0.9, wobble: 1.7 };
  return driveAi(ghost, state.track, dt, state.player.progress, state.raceTime);
}

/** One fixed race step: player + AI + particles + lap logic. */
function stepRace(dt) {
  const player = state.player;
  let events;
  if (autoPlay || state.autoDrive) events = drivePlayerAutopilot(dt);
  else events = stepCarPhysics(player, input.driveControls(), dt, state.track);
  handleFeelEvents(player, events);
  for (const ai of state.aiDrivers) {
    const ev = driveAi(ai, state.track, dt, player.progress, state.raceTime);
    handleFeelEvents(ai.car, ev);
  }
  for (const car of state.cars) updateLapAndFinish(car, dt);
  state.positions = racePositions(state.cars);
  updateGapText();
  updateParticles(dt);
  for (const mark of state.skidMarks) mark.life -= dt * 0.02;
  state.skidMarks = state.skidMarks.filter((m) => m.life > 0);
  if (state.lapFlash > 0) state.lapFlash -= dt;
  if (state.player.finished) {
    state.finishDelay -= dt;
    if (state.finishDelay <= 0) buildResults();
  }
}

function handleFeelEvents(car, events) {
  if (events.skid) addSkidMark(car);
  if (events.smoke) {
    if (car.drifting) spawnParticle('smoke', car.x - Math.cos(car.angle) * 18, car.y - Math.sin(car.angle) * 18);
    else if (car.offTrack) spawnParticle('dust', car.x, car.y);
    else if (car.scraping) spawnParticle('spark', car.x, car.y);
  }
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

// --- shot staging: real gameplay scenes for the screenshots --------------
function stageShot(name) {
  if (name === 'start') {
    setupRace(0, 2);
    state.screen = SCREEN_COUNTDOWN;
    state.countdownT = 1.4; // two red lights lit
    return;
  }
  if (name === 'cover') {
    // Solo hero shot: the red Comet alone, mid-drift on the run to the
    // finish line on Harbor Switchbacks, lap 2, with a real best lap.
    // No rivals: the hero car must read at a glance, with no label mush.
    setupRace(1, 0); // Harbor Switchbacks, Comet: the drifty car
    const player = state.player;
    state.cars = [player];
    state.aiDrivers = [];
    state.positions = racePositions(state.cars);
    state.cameraZoom = 0.95; // tighter framing: the hero car reads large
    const track = state.track;
    // Final approach, just before the last corner onto the finish straight:
    // the checkered line is just ahead, up-frame, and the S-curves sweep
    // away to the right behind the car.
    const along = 5400;
    const spot = pointAtDistance(track, along);
    player.x = spot.x;
    player.y = spot.y;
    player.trackIndex = spot.index;
    player.lastAlong = along;
    // Mid-race lap 2, most of the way round, with a recorded best lap.
    player.lap = 2;
    player.progress = track.totalLength + along;
    player.lapStart = 74.5; // 22 s into lap 2
    player.raceTime = 96.5;
    player.lastLapMs = 58.234;
    player.bestLap = 58.234;
    state.raceTime = 96.5;
    // Mid-drift pose: nose yawed off the racing line, velocity along it.
    const yaw = 0.65;
    player.angle = spot.angle + yaw;
    player.speed = 315; // ~195 km/h
    player.velX = Math.cos(spot.angle) * player.speed;
    player.velY = Math.sin(spot.angle) * player.speed;
    player.drifting = true;
    // Skid marks trailing behind, following the racing line.
    for (let d = along - 420; d < along - 8; d += 12) {
      const p = pointAtDistance(track, d);
      const q = pointAtDistance(track, d + 12);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      for (const side of [-9, 9]) {
        state.skidMarks.push({
          x1: p.x + nx * side, y1: p.y + ny * side,
          x2: q.x + nx * side, y2: q.y + ny * side,
          life: 1,
        });
      }
    }
    // Tyre smoke trailing behind the car: a loose plume, not a dotted line.
    for (let i = 0; i < 16; i++) {
      const p = pointAtDistance(track, along - 25 - i * 16);
      state.particles.push({
        kind: 'smoke',
        x: p.x + (random() - 0.5) * 44,
        y: p.y + (random() - 0.5) * 44,
        vx: (random() - 0.5) * 30,
        vy: (random() - 0.5) * 30,
        size: 10 + random() * 10,
        life: 0.7,
        maxLife: 0.9,
      });
    }
    state.lapFlash = 0;
    state.screen = SCREEN_RACE;
    return;
  }
  if (name === 'battle') {
    // Spaced battle on Neon Loop: a frozen staging pose (like the cover).
    // The live field bunches into a pile, so the four cars are parked a
    // car-length apart through the bottom sweeper on lap 2, each with
    // daylight between it and the next — close racing, not a collision.
    // The NEON LOOP sign and the bridge sit just above the pack in frame.
    setupRace(2, 2); // Neon Loop, Balanced
    const track = state.track;
    const player = state.player;
    state.cameraZoom = 0.88; // tight framing, but the NEON LOOP sign stays clear of the gap text
    // Lap 2, 13.2 s in: lap 1 took 0:26.418 (the seeded best lap).
    const lap1 = 26.418;
    state.raceTime = lap1 + 13.182;
    // Along-track slots, 150 px apart (~a car-length of daylight between
    // bumpers), each nudged sideways off the centreline like real racers:
    // VEX leads, YOU chase in P2, NOVA and JUNO behind.
    const baseAlong = 3090; // bottom sweeper, heading west past (1251, 1367)
    const slots = [
      { car: state.cars.find((c) => c.driverName === 'VEX'), along: baseAlong + 150, lateral: -12, speed: 345 },
      { car: player, along: baseAlong, lateral: 10, speed: 340 },
      { car: state.cars.find((c) => c.driverName === 'NOVA'), along: baseAlong - 150, lateral: -14, speed: 332 },
      { car: state.cars.find((c) => c.driverName === 'JUNO'), along: baseAlong - 300, lateral: 12, speed: 325 },
    ];
    for (const slot of slots) {
      const car = slot.car;
      const spot = pointAtDistance(track, slot.along);
      const nx = -Math.sin(spot.angle);
      const ny = Math.cos(spot.angle);
      car.x = spot.x + nx * slot.lateral;
      car.y = spot.y + ny * slot.lateral;
      car.angle = spot.angle;
      car.trackIndex = spot.index;
      car.lastAlong = slot.along;
      car.lap = 2;
      car.progress = track.totalLength + slot.along;
      car.lapStart = lap1;
      car.raceTime = state.raceTime;
      car.lastLapMs = lap1;
      car.bestLap = lap1;
      car.speed = slot.speed; // ~211 km/h for the player: a sweeper, not a launch
      car.velX = Math.cos(spot.angle) * slot.speed;
      car.velY = Math.sin(spot.angle) * slot.speed;
      car.drifting = false;
    }
    state.positions = racePositions(state.cars);
    updateGapText();
    state.lapFlash = 0;
    state.screen = SCREEN_RACE;
    return;
  }
  if (name === 'results') {
    setupRace(2, 2); // Neon Loop, Balanced
    state.autoDrive = true;
    runSimulationUntil(() => state.player.finished, 240);
    state.autoDrive = false;
    if (state.player.finished) buildResults();
    return;
  }
  setupTitleDemo();
}

/** Fast-forward the race with the autopilot until `done` or a time cap. */
function runSimulationUntil(done, maxSeconds) {
  state.screen = SCREEN_RACE;
  state.countdownT = 0;
  let steps = 0;
  const maxSteps = Math.floor(maxSeconds / STEP);
  while (steps < maxSteps) {
    stepRace(STEP);
    state.raceTime += STEP;
    steps += 1;
    if (state.screen === SCREEN_RESULTS) break;
    if (done(state)) break;
  }
}

// --- main loop -------------------------------------------------------------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(MAX_FRAME, (now - last) / 1000 || STEP);
  last = now;
  accumulator += dt;
  while (accumulator >= STEP) {
    accumulator -= STEP;
    tick(STEP);
  }
  renderFrame();
}

let last = performance.now();
let accumulator = 0;

function tick(dt) {
  // Shot staging (?shot=...) freezes the staged scene: the screenshot must
  // show the exact frame the simulation reached, not a decayed one.
  if (shot) return;
  // Edge-triggered actions.
  if (input.takeAction(ACTION_PAUSE)) {
    if (state.screen === SCREEN_RACE || state.screen === SCREEN_COUNTDOWN) {
      state.screen = SCREEN_PAUSED;
      setStatus('Paused.');
    } else if (state.screen === SCREEN_PAUSED) {
      state.screen = state.countdownT > 0 ? SCREEN_COUNTDOWN : SCREEN_RACE;
      setStatus('Resumed.');
    }
  }
  if (input.takeAction(ACTION_RESTART)) {
    if (state.screen === SCREEN_RACE || state.screen === SCREEN_PAUSED || state.screen === SCREEN_RESULTS) {
      setupRace(state.trackIndex, state.carIndex);
    }
  }
  if (input.takeAction(ACTION_TITLE)) {
    if (state.screen !== SCREEN_TITLE) setupTitleDemo();
  }
  if (state.screen === SCREEN_TITLE) {
    if (input.takeAction(ACTION_TRACK_1)) { state.trackIndex = 0; setupTitleDemo(); }
    if (input.takeAction(ACTION_TRACK_2)) { state.trackIndex = 1; setupTitleDemo(); }
    if (input.takeAction(ACTION_TRACK_3)) { state.trackIndex = 2; setupTitleDemo(); }
    if (input.takeAction(ACTION_CAR_NEXT)) { state.carIndex = (state.carIndex + 1) % state.carDefs.length; }
    if (input.takeAction(ACTION_CONFIRM)) setupRace(state.trackIndex, state.carIndex);
    const click = input.takeClick();
    if (click) {
      for (const r of state.ui.trackRects) {
        if (insideRect(click.x, click.y, r)) { state.trackIndex = r.index; setupTitleDemo(); }
      }
      for (const r of state.ui.carRects) {
        if (insideRect(click.x, click.y, r)) state.carIndex = r.index;
      }
      if (insideRect(click.x, click.y, state.ui.raceRect)) setupRace(state.trackIndex, state.carIndex);
    }
    // Demo cars keep circulating behind the menu.
    for (const ai of state.aiDrivers) stepTitleCar(ai, dt);
    const demo = state.cars[0];
    if (demo) {
      const ghost = { car: demo, skill: 0.9, aggression: 0.8, wobble: 0.4 };
      driveAi(ghost, state.track, dt, demo.progress, state.raceTime);
    }
    state.raceTime += dt;
    updateParticles(dt);
    return;
  }
  if (state.screen === SCREEN_COUNTDOWN) {
    state.countdownT -= dt;
    if (state.countdownT <= 0) {
      state.screen = SCREEN_RACE;
      state.countdownT = 0;
      setStatus('GO! Race on.');
    }
    return;
  }
  if (state.screen === SCREEN_RACE) {
    state.raceTime += dt;
    stepRace(dt);
    return;
  }
  if (state.screen === SCREEN_RESULTS) {
    if (input.takeAction(ACTION_CONFIRM) || input.takeAction(ACTION_RESTART)) setupRace(state.trackIndex, state.carIndex);
    const click = input.takeClick();
    if (click) {
      if (insideRect(click.x, click.y, state.ui.againRect)) setupRace(state.trackIndex, state.carIndex);
      if (insideRect(click.x, click.y, state.ui.titleRect)) setupTitleDemo();
    }
    return;
  }
  if (state.screen === SCREEN_PAUSED) {
    const click = input.takeClick();
    if (click) state.screen = SCREEN_RACE;
    return;
  }
}

function renderFrame() {
  renderer.draw(state);
  if (state.screen === SCREEN_RACE || state.screen === SCREEN_COUNTDOWN || state.screen === SCREEN_PAUSED) {
    drawHud(canvas.getContext('2d'), state, renderer.width, renderer.height);
  }
  if (shot) {
    painted += 1;
    if (painted >= 2) window.__shotReady = true;
  }
}
let painted = 0;

// --- test / debug handle ---------------------------------------------------
window.__apex = {
  screen: () => state.screen,
  track: () => state.track.name,
  player: () => ({
    x: Math.round(state.player.x),
    y: Math.round(state.player.y),
    speedKmh: speedKmh(state.player),
    lap: state.player.lap,
    progress: Math.round(state.player.progress),
    finished: state.player.finished,
    offTrack: state.player.offTrack,
    drifting: state.player.drifting,
  }),
  cars: () => state.cars.map((c) => ({
    name: c.driverName || c.name,
    lap: c.lap,
    progress: Math.round(c.progress),
    speedKmh: speedKmh(c),
    finished: c.finished,
  })),
  positions: () => [...state.positions.entries()].map(([car, pos]) => [car.driverName || car.name, pos]),
  raceTime: () => state.raceTime,
  results: () => state.results,
};

// --- boot ------------------------------------------------------------------
if (shot) {
  stageShot(shot);
} else {
  setupTitleDemo();
}
renderer.resize(1280, 720);
requestAnimationFrame(frame);
