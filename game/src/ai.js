// Rival drivers: aim at a point ahead on the spline, brake for the bend
// the track data already measured, drift the fast corners, use items,
// and rubber-band gently so the pack stays a race, not a parade.

import { sampleAt } from './track.js';
import { headingError } from './kart.js';

export function aiInput(kart, track, player, raceTime) {
  const speed = Math.hypot(kart.vx, kart.vy);
  const lookAhead = 34 + speed * 0.11;
  kart.wobble += 0.004;
  const laneWander = Math.sin(kart.wobble + kart.slot * 1.7) * 26;
  const target = sampleAt(track, kart.index + lookAhead);
  const lane = kart.lane + laneWander;
  const tx = target.x - Math.sin(target.angle) * lane;
  const ty = target.y + Math.cos(target.angle) * lane;
  const wanted = Math.atan2(ty - kart.y, tx - kart.x);
  const error = headingError(kart, wanted);

  const bend = Math.abs(sampleAt(track, kart.index + 30).curve);
  const cornerSpeed = 430 - Math.min(215, bend * 260);
  // Gentle rubber-banding around the player keeps comebacks possible
  // without ever making a rival visibly teleport or crawl.
  const gap = player.raceDistance - kart.raceDistance;
  const catchUp = Math.max(-0.045, Math.min(0.075, gap * 0.00006));
  const targetSpeed = cornerSpeed * (kart.spec.skill + catchUp);

  const input = { gas: true, brake: false, left: false, right: false, drift: false };
  if (error > 0.045) input.right = true;
  if (error < -0.045) input.left = true;
  if (speed > targetSpeed + 26 && bend > 0.34) {
    input.gas = false;
    input.brake = speed > targetSpeed + 95;
  }
  // Drift the sweeping corners, release on the straight for the boost.
  if (bend > 0.42 && speed > 265 && Math.abs(error) > 0.16) input.drift = true;
  if (kart.drifting && bend < 0.18) input.drift = false;
  if (kart.offRoad && !kart.onShortcut) input.gas = true; // fight back to asphalt

  kart.aiUseItemAt = kart.aiUseItemAt || 0;
  if (kart.item && raceTime > kart.aiUseItemAt) {
    kart.aiUseItemAt = raceTime + 2.5 + Math.random() * 4;
    kart.aiWantsItem = true;
  }
  return input;
}

export function rankKarts(karts) {
  return [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceDistance - a.raceDistance;
  });
}

export function positionOf(karts, kart) {
  return rankKarts(karts).indexOf(kart) + 1;
}
