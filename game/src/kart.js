// Kart physics: arcade velocity model with a real drift state.
// Heading and velocity are separate, so a drift is a held slip angle
// that charges a boost, not a steering multiplier.

import { locateOnTrack, distanceToShortcut, ROAD_HALF, SAMPLES } from './track.js';

export const RACERS = [
  { name: 'YOU', body: '#ff7a1a', trim: '#ffd23f', helmet: '#fff3d6', skill: 1.0 },
  { name: 'MIO', body: '#e63b5f', trim: '#ffffff', helmet: '#ffd9e2', skill: 0.985 },
  { name: 'KAI', body: '#2470e0', trim: '#bfe0ff', helmet: '#eaf4ff', skill: 0.975 },
  { name: 'ZARA', body: '#7b3fe4', trim: '#ffd23f', helmet: '#f0e4ff', skill: 0.965 },
  { name: 'TOMO', body: '#12a150', trim: '#ffffff', helmet: '#dcffe9', skill: 0.955 },
  { name: 'PIP', body: '#f2c018', trim: '#333333', helmet: '#fff8d6', skill: 0.945 },
  { name: 'NOVA', body: '#0fb5ba', trim: '#ffffff', helmet: '#dcfbff', skill: 0.935 },
  { name: 'REX', body: '#454b57', trim: '#ff7a1a', helmet: '#e8ecf2', skill: 0.925 },
];

const MAX_SPEED = 430;        // world px per second on asphalt
const BOOST_SPEED = 610;
const ACCEL = 330;
const BRAKE = 520;
const REVERSE_MAX = 130;

export function makeKart(track, slot, spec, isPlayer) {
  return {
    slot, spec, isPlayer,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    index: 0, lateral: 0, offRoad: false, onShortcut: false,
    lap: 1, progress: 0, raceDistance: -slot, finished: false,
    finishTime: 0, lapStart: 0, bestLap: 0, lastLap: 0,
    driftCharge: 0, drifting: false, driftDir: 0,
    boostTimer: 0, spinTimer: 0, shieldTimer: 0, starTimer: 0,
    item: null, itemCooldown: 0, lane: (slot % 3 - 1) * 44,
    wobble: Math.random() * Math.PI * 2, steerVis: 0, wheelSpin: 0,
    skid: [],
  };
}

export function placeOnGrid(kart, slotPose) {
  kart.x = slotPose.x;
  kart.y = slotPose.y;
  kart.angle = slotPose.angle;
  kart.index = slotPose.index;
  kart.vx = 0; kart.vy = 0;
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// input: { gas, brake, left, right, drift } booleans for this frame.
export function stepKart(kart, input, dt, track, raceTime) {
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  const forwardSpeed = kart.vx * fx + kart.vy * fy;
  const speed = Math.hypot(kart.vx, kart.vy);

  kart.boostTimer = Math.max(0, kart.boostTimer - dt);
  kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
  kart.starTimer = Math.max(0, kart.starTimer - dt);
  kart.itemCooldown = Math.max(0, kart.itemCooldown - dt);

  if (kart.spinTimer > 0) {
    kart.spinTimer -= dt;
    kart.angle += dt * 11 * (kart.spinTimer > 0.25 ? 1 : 0.4);
    kart.vx *= Math.pow(0.12, dt);
    kart.vy *= Math.pow(0.12, dt);
    kart.drifting = false;
    kart.driftCharge = 0;
    moveKart(kart, dt, track, raceTime);
    return;
  }

  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  kart.steerVis += (steer - kart.steerVis) * Math.min(1, dt * 12);

  // Drift: hold the button while steering at speed. The kart keeps its
  // velocity, the nose points into the corner, charge builds in tiers.
  const wantDrift = input.drift && steer !== 0 && forwardSpeed > 190;
  if (wantDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = steer;
    kart.driftCharge = 0;
  }
  if (kart.drifting) {
    if (!input.drift || forwardSpeed < 130) {
      if (kart.driftCharge >= 1.55) kart.boostTimer = Math.max(kart.boostTimer, 1.15);
      else if (kart.driftCharge >= 0.75) kart.boostTimer = Math.max(kart.boostTimer, 0.62);
      kart.drifting = false;
      kart.driftCharge = 0;
    } else {
      kart.driftCharge += dt * (steer === kart.driftDir ? 1.25 : 0.7);
    }
  }

  const turnRate = kart.drifting ? 2.55 : 2.05;
  const gripTurn = Math.min(1, Math.abs(forwardSpeed) / 150);
  kart.angle += steer * turnRate * gripTurn * dt *
    (forwardSpeed < 0 ? -1 : 1);

  // Surface: asphalt, the dirt shortcut, or festival grass.
  const surfaceDrag = kart.offRoad && !kart.onShortcut ? 0.55 : 1;
  let topSpeed = MAX_SPEED * kart.spec.skill * surfaceDrag;
  if (kart.boostTimer > 0 || kart.starTimer > 0) topSpeed = BOOST_SPEED;
  if (kart.onShortcut && kart.boostTimer <= 0) topSpeed = MAX_SPEED * 0.82;

  if (input.gas) {
    const push = ACCEL * (kart.boostTimer > 0 ? 1.7 : 1);
    kart.vx += fx * push * dt;
    kart.vy += fy * push * dt;
  }
  if (input.brake) {
    if (forwardSpeed > 24) {
      kart.vx -= fx * BRAKE * dt;
      kart.vy -= fy * BRAKE * dt;
    } else {
      kart.vx -= fx * ACCEL * 0.55 * dt;
      kart.vy -= fy * ACCEL * 0.55 * dt;
    }
  }

  // Tyre grip: kill sideways velocity, less of it while drifting, which
  // is exactly what makes the kart slide wide and feel alive.
  const rx = -fy;
  const ry = fx;
  const lateralSpeed = kart.vx * rx + kart.vy * ry;
  const grip = kart.drifting ? 2.1 : 7.5;
  const kill = lateralSpeed * Math.min(1, grip * dt);
  kart.vx -= rx * kill;
  kart.vy -= ry * kill;

  // Rolling drag toward the surface's top speed.
  const drag = kart.offRoad && !kart.onShortcut ? 1.5 : 0.42;
  const damp = Math.pow(Math.exp(-drag), dt);
  kart.vx *= damp;
  kart.vy *= damp;
  const newForward = kart.vx * fx + kart.vy * fy;
  if (newForward > topSpeed) {
    const excess = (newForward - topSpeed) * Math.min(1, dt * 3.2);
    kart.vx -= fx * excess;
    kart.vy -= fy * excess;
  }
  if (newForward < -REVERSE_MAX) {
    kart.vx -= fx * (newForward + REVERSE_MAX);
    kart.vy -= fy * (newForward + REVERSE_MAX);
  }

  kart.wheelSpin += speed * dt * 0.09;
  moveKart(kart, dt, track, raceTime);
}

function moveKart(kart, dt, track, raceTime) {
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  const before = kart.index;
  const located = locateOnTrack(track, kart.x, kart.y, kart.index);
  kart.index = located.index;
  kart.lateral = located.lateral;
  kart.offRoad = located.distance > ROAD_HALF;
  kart.onShortcut = distanceToShortcut(kart.x, kart.y) < 74;

  // Lap counting by unwrapping the spline index: crossing sample 0
  // forward is a new lap, crossing it backward un-counts, so cutting
  // across the infield can never fake a lap.
  let step = kart.index - before;
  if (step > SAMPLES / 2) step -= SAMPLES;
  if (step < -SAMPLES / 2) step += SAMPLES;
  kart.progress += step;
  if (kart.progress >= SAMPLES) {
    kart.progress -= SAMPLES;
    kart.lap += 1;
    kart.lastLap = raceTime - kart.lapStart;
    if (!kart.bestLap || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
    kart.lapStart = raceTime;
  } else if (kart.progress < -SAMPLES * 0.25) {
    kart.progress += SAMPLES;
    kart.lap = Math.max(1, kart.lap - 1);
  }
  kart.raceDistance = (kart.lap - 1) * SAMPLES + kart.progress;
}

export function spinKart(kart, seconds = 0.95) {
  if (kart.shieldTimer > 0 || kart.starTimer > 0) {
    kart.shieldTimer = 0;
    return false; // the bubble ate the hit
  }
  kart.spinTimer = Math.max(kart.spinTimer, seconds);
  kart.boostTimer = 0;
  return true;
}

export function headingError(kart, targetAngle) {
  return angleDelta(targetAngle, kart.angle);
}
