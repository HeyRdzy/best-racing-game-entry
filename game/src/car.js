// Car definitions and driving physics for APEX DRIFT.
//
// Every car is a point mass with a heading: throttle accelerates along the
// heading, steering turns harder at low speed, and hard cornering at speed
// breaks the rear loose (drift). Off the asphalt the car bogs down on
// grass/gravel. The three cars genuinely differ: top speed, grip, accel and
// how eagerly they slide.

import { nearestOnTrack, pointAtDistance } from './tracks.js';

/** World speed unit: 1 unit = 1 px/s. Display km/h = speed * KMH. */
export const KMH = 0.62;

/** The three selectable cars. Silhouette + colour + handling all differ. */
export const CAR_DEFS = [
  {
    id: 'comet',
    name: 'COMET',
    tagline: 'Top speed 312 km/h · loose rear',
    description: 'The fastest car here — and the hardest to hold. Brake early, catch the slide, and it rewards you. Brake late and it rewards the wall.',
    color: '#ff4d2e',
    colorDark: '#a11e0c',
    accent: '#ffd23e',
    body: 'wedge', // long low nose, wide rear wing
    topSpeed: 505, // px/s ≈ 312 km/h
    accel: 265,
    brake: 520,
    grip: 2.35, // lateral grip: lower = slides sooner
    steer: 2.55,
    drift: 0.62, // how much rear slip the car keeps in a slide
  },
  {
    id: 'turtle-gt',
    name: 'TURTLE GT',
    tagline: 'Top speed 262 km/h · glued to the road',
    description: 'A wide, boxy GT that grips and grips. Slower on the straights, but it brakes later and never bites. The switchbacks car.',
    color: '#19b37a',
    colorDark: '#0a6b45',
    accent: '#e8f7ee',
    body: 'boxy', // tall cabin, square nose, fat tyres
    topSpeed: 422,
    accel: 300,
    brake: 560,
    grip: 3.4,
    steer: 2.9,
    drift: 0.22,
  },
  {
    id: 'balanced',
    name: 'BALANCED',
    tagline: 'Top speed 287 km/h · does everything',
    description: 'The middle car: quick enough on the straights, honest in the corners, forgiving when you overcook it. The safe pick for a first win.',
    color: '#2f7bff',
    colorDark: '#173f8f',
    accent: '#ffffff',
    body: 'coupe', // classic coupe silhouette
    topSpeed: 462,
    accel: 285,
    brake: 540,
    grip: 2.9,
    steer: 2.75,
    drift: 0.4,
  },
  {
    id: 'phantom',
    name: 'PHANTOM',
    tagline: 'Rival only · top speed 296 km/h',
    description: 'A rival-only prototype: a black wedge with a violet stripe. It never appears on the title screen — it only appears in your mirrors.',
    color: '#8a2be2',
    colorDark: '#3d0a6e',
    accent: '#e0b0ff',
    body: 'wedge',
    topSpeed: 478,
    accel: 275,
    brake: 530,
    grip: 2.6,
    steer: 2.65,
    drift: 0.5,
    aiOnly: true, // not selectable; the third AI rival drives it
  },
];

/**
 * Create a race car at a grid slot.
 * @param {object} def one of CAR_DEFS
 * @param {number} x world x
 * @param {number} y world y
 * @param {number} angle heading in radians
 * @param {boolean} isPlayer
 */
export function createCar(def, x, y, angle, isPlayer) {
  return {
    def,
    name: def.name,
    x, y,
    angle,
    speed: 0, // forward speed along heading (px/s, negative = reversing)
    velX: 0, velY: 0, // world velocity, lets the rear step out in a drift
    steerAngle: 0,
    drifting: false,
    offTrack: false,
    scraping: false, // rubbing a barrier this frame
    lap: 1,
    progress: 0, // unwrapped distance along the track (px)
    lastAlong: 0,
    trackIndex: 0,
    raceTime: 0,
    lapStart: 0,
    bestLap: Infinity,
    lastLapMs: 0,
    finished: false,
    finishTime: 0,
    isPlayer: !!isPlayer,
    lapFlash: 0, // timer for the "LAP 2" banner
  };
}

/**
 * Advance one car one physics step.
 * @param {object} car car state (mutated)
 * @param {object} ctrl {throttle 0..1, brake 0..1, steer -1..1}
 * @param {number} dt seconds
 * @param {object} track the built track
 * @returns {{skid: boolean, smoke: boolean}} feel events for this step
 */
export function stepCarPhysics(car, ctrl, dt, track) {
  const def = car.def;
  const events = { skid: false, smoke: false };

  // --- longitudinal: throttle, braking, drag, reverse ---
  if (ctrl.throttle > 0) {
    // Acceleration fades as the car nears its top speed.
    const headroom = Math.max(0, 1 - car.speed / def.topSpeed);
    car.speed += def.accel * headroom * ctrl.throttle * dt;
  }
  if (ctrl.brake > 0) {
    if (car.speed > 12) car.speed -= def.brake * ctrl.brake * dt;
    else car.speed -= 90 * ctrl.brake * dt; // gentle reverse
    if (car.speed < -70) car.speed = -70;
  }
  car.speed -= car.speed * 0.12 * dt; // drag
  if (Math.abs(car.speed) < 2 && ctrl.throttle === 0 && ctrl.brake === 0) car.speed = 0;

  // --- steering: strong even at low speed (hairpins, recovering from grass),
  // easing off a little at top speed so the car stays stable flat out ---
  const speedFactor = 0.45 + 0.55 * Math.min(1, Math.abs(car.speed) / 200);
  const targetSteer = ctrl.steer * (1.15 - 0.6 * Math.min(1, Math.abs(car.speed) / def.topSpeed));
  car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, dt * 10);
  const yawRate = car.steerAngle * def.steer * speedFactor * Math.sign(car.speed || 1);
  car.angle += yawRate * dt;

  // --- velocity: heading plus a sideways slip component when drifting ---
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const lateralG = Math.abs(yawRate) * Math.abs(car.speed);
  const slideThreshold = def.grip * 90;
  car.drifting = lateralG > slideThreshold && Math.abs(car.speed) > 170;
  const slip = car.drifting ? def.drift : 0.08;
  // Blend world velocity toward the heading; drift keeps old sideways motion.
  const targetVx = forwardX * car.speed;
  const targetVy = forwardY * car.speed;
  const blend = Math.min(1, dt * (car.drifting ? 2.2 : 9));
  car.velX += (targetVx - car.velX) * blend * (1 - slip * 0.55);
  car.velY += (targetVy - car.velY) * blend * (1 - slip * 0.55);
  if (car.drifting) {
    events.skid = true;
    events.smoke = true;
    car.speed *= 1 - 0.25 * dt; // sliding scrubs speed
  }

  car.x += car.velX * dt;
  car.y += car.velY * dt;

  // --- track surface: on asphalt, off it the car bogs down ---
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  const halfWidth = track.width / 2;
  car.offTrack = near.lateral > halfWidth + 6;
  if (car.offTrack) {
    car.speed *= 1 - 1.4 * dt; // grass/gravel drag
    car.velX *= 1 - 1.4 * dt;
    car.velY *= 1 - 1.4 * dt;
    events.smoke = true;
  }

  // --- barriers: soft wall at the track edge, with a scrape, not a stop ---
  const wallAt = halfWidth + 26;
  if (near.lateral > wallAt) {
    const p = track.points[near.index];
    const nx = (car.x - p.x) / (near.lateral || 1);
    const ny = (car.y - p.y) / (near.lateral || 1);
    car.x = p.x + nx * wallAt;
    car.y = p.y + ny * wallAt;
    // Kill the velocity component into the wall, keep the along-track part.
    const intoWall = car.velX * nx + car.velY * ny;
    if (intoWall > 0) {
      car.velX -= nx * intoWall * 1.35;
      car.velY -= ny * intoWall * 1.35;
      car.speed *= 0.94;
      car.scraping = true;
      events.smoke = true;
    }
  } else {
    car.scraping = false;
  }

  // --- lap progress: unwrap along-track distance, lap on crossing the line ---
  let along = near.along;
  let delta = along - car.lastAlong;
  if (delta < -track.totalLength / 2) delta += track.totalLength;
  if (delta > track.totalLength / 2) delta -= track.totalLength;
  car.progress += delta;
  car.lastAlong = along;
  return events;
}

/** Distance (px) from a car to the finish line along the racing line. */
export function distanceToFinish(car, track) {
  const remaining = track.totalLength - (car.lastAlong % track.totalLength);
  return remaining + (LAP_COUNT - car.lap) * track.totalLength;
}

/** Grid slot world position: `slot` rows back, `side` -1 left / +1 right. */
export function gridSlot(track, slot, side) {
  const start = pointAtDistance(track, -14 - slot * 62);
  const nx = -Math.sin(start.angle);
  const ny = Math.cos(start.angle);
  return {
    x: start.x + nx * side * 26,
    y: start.y + ny * side * 26,
    angle: start.angle,
  };
}

/** Speed shown on the HUD, in km/h. */
export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * KMH);
}
