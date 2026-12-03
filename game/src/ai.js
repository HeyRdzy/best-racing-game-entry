// AI opponents for APEX DRIFT.
//
// Each AI driver chases a lookahead point on the racing line, brakes for
// corners by reading the track curvature ahead (the same corners reward the
// player for braking early), and gets rubber-banded: a car behind the player
// runs a little faster, a car far ahead eases off, so the field stays close
// for a whole race instead of spreading out. Each AI also has its own skill
// (a small top-speed and braking offset) so the three rivals feel different.

import { angleAtDistance, curvatureAhead, pointAtDistance } from './tracks.js';
import { stepCarPhysics } from './car.js';

/** The three AI rivals: name, car, skill. Skill scales top speed / braking. */
export const AI_DRIVERS = [
  { name: 'VEX', skill: 1.0, aggression: 0.95 },
  { name: 'NOVA', skill: 0.96, aggression: 0.85 },
  { name: 'JUNO', skill: 0.92, aggression: 0.75 },
];

/** Create an AI driver state bound to a car. */
export function createAiDriver(driver, car) {
  return { ...driver, car, targetSpeed: 0, wobble: Math.random() * Math.PI * 2 };
}

/**
 * Steer one AI car for a step. Returns the control fed to the physics.
 * @param {object} ai driver state
 * @param {object} track built track
 * @param {number} dt seconds
 * @param {number} playerProgress unwrapped player progress (rubber-band input)
 * @param {number} elapsed race seconds (for the wobble)
 */
export function driveAi(ai, track, dt, playerProgress, elapsed) {
  const car = ai.car;
  const lookahead = 90 + Math.abs(car.speed) * 0.55;
  const target = pointAtDistance(track, car.lastAlong + lookahead);
  // A little lateral personality: each driver takes a slightly different line.
  const lateralOffset = Math.sin(elapsed * 0.35 + ai.wobble) * 14;
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * lateralOffset;
  const ty = target.y + ny * lateralOffset;

  const desired = Math.atan2(ty - car.y, tx - car.x);
  let steerErr = desired - car.angle;
  while (steerErr > Math.PI) steerErr -= Math.PI * 2;
  while (steerErr < -Math.PI) steerErr += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, steerErr * 2.4));

  // Corner speed: read curvature ahead and brake for it, like a good driver.
  // Tight corners (hairpin, switchbacks) demand an early lift; sweepers don't.
  const curveNear = curvatureAhead(track, car.lastAlong, 130);
  const curveFar = curvatureAhead(track, car.lastAlong, 320);
  const curve = Math.max(curveNear, curveFar * 0.8);
  // curve ~0.05 on a straight, ~0.5+ in a hairpin.
  const cornerSpeed = car.def.topSpeed * Math.max(0.34, 1 - curve * 1.15);

  // Rubber-banding: behind the player -> faster; far ahead -> ease off.
  // The gap is measured in metres of track, capped so it never feels fake.
  const gap = playerProgress - car.progress; // positive: player ahead
  const band = Math.max(-0.10, Math.min(0.12, gap / 2400));
  const targetSpeed = Math.min(
    car.def.topSpeed * ai.skill * (1 + band) * ai.aggression + 22,
    cornerSpeed * (1 + band * 0.5),
  );

  const ctrl = { throttle: 0, brake: 0, steer };
  if (car.speed < targetSpeed) ctrl.throttle = 1;
  else if (car.speed > targetSpeed + 26) ctrl.brake = 0.85;
  else if (Math.abs(steerErr) > 0.9 && car.speed > 170) ctrl.brake = 0.5; // too sideways: lift

  ai.targetSpeed = targetSpeed;
  return stepCarPhysics(car, ctrl, dt, track);
}

/** Position of each car in the race, 1st first, by total progress. */
export function racePositions(cars) {
  const order = [...cars].sort((a, b) => totalProgress(b) - totalProgress(a));
  const pos = new Map();
  order.forEach((car, i) => pos.set(car, i + 1));
  return pos;
}

/** Total race progress including laps, for ordering the field. */
export function totalProgress(car) {
  return car.progress;
}
