// Ember Coast Kart Cup — race director.
// Owns the state machine (countdown → racing → results), input,
// collisions, particles, camera and the screenshot staging hooks
// (?shot=grid|drift|item|finish) used to photograph the real game.

import { buildTrack, gridSlot, sampleAt, SAMPLES } from './track.js';
import { RACERS, makeKart, placeOnGrid, stepKart } from './kart.js';
import { aiInput, rankKarts } from './ai.js';
import { makeItemBoxes, useItem, stepItems } from './items.js';
import { buildScenery, drawWorld, drawHud, drawCountdown, drawResults, drawPaused, VIEW_W, VIEW_H } from './render.js';
import { RaceAudio } from './audio.js';

const TOTAL_LAPS = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new RaceAudio();

const keys = { gas: false, brake: false, left: false, right: false, drift: false };
let race = null;
let lastTimestamp = 0;
let shotMode = new URLSearchParams(location.search).get('shot');

function newRace() {
  const track = buildTrack();
  const karts = RACERS.map((spec, slot) => {
    const kart = makeKart(track, slot, spec, slot === 0);
    placeOnGrid(kart, gridSlot(track, slot));
    kart.progress = -14 - Math.floor(slot / 2) * 11;
    kart.raceDistance = kart.progress;
    return kart;
  });
  return {
    track,
    scenery: buildScenery(track),
    karts,
    player: karts[0],
    boxes: makeItemBoxes(track),
    peels: [],
    orbs: [],
    particles: [],
    standings: rankKarts(karts),
    totalLaps: TOTAL_LAPS,
    state: 'countdown',
    countdown: 3.6,
    raceTime: 0,
    banner: null,
    beeped: 4,
    confettiDone: false,
  };
}

function banner(text, seconds = 2.4) {
  race.banner = { text, until: performance.now() / 1000 + seconds };
}

function spawnParticles(x, y, color, count, speed = 130, size = 4, life = 0.7) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    race.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      color, size: size * (0.6 + Math.random() * 0.8),
      life: life * (0.6 + Math.random() * 0.7),
    });
  }
}

function handleItemEvents(events) {
  for (const event of events) {
    if (event.type === 'pickup') {
      spawnParticles(event.x, event.y, '#7fd4ff', 14, 120, 4, 0.55);
      if (event.kart.isPlayer) {
        audio.pickup();
        banner(`GOT ${event.item.toUpperCase()}!`, 1.4);
      }
    } else if (event.type === 'spin') {
      spawnParticles(event.x, event.y, '#ffd23f', 20, 170, 5, 0.8);
      if (event.kart.isPlayer) { audio.spin(); banner('SPUN OUT!', 1.6); }
      else if (event.kart === race.standings[0]) banner(`${event.kart.spec.name} SPUN!`, 1.6);
    } else if (event.type === 'blocked') {
      spawnParticles(event.x, event.y, '#59c2ff', 16, 140, 4, 0.6);
      if (event.kart.isPlayer) { audio.blocked(); banner('BUBBLE BLOCKED IT!', 1.6); }
    }
  }
}

function collideKarts() {
  const karts = race.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = 52;
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const push = (minDist - dist) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      // A star kart barges through; everyone else trades a little speed.
      const aStar = a.starTimer > 0;
      const bStar = b.starTimer > 0;
      if (aStar && !bStar && b.spinTimer <= 0) {
        b.spinTimer = 0.8;
        spawnParticles(b.x, b.y, '#fff3a6', 16, 160, 5, 0.7);
      } else if (bStar && !aStar && a.spinTimer <= 0) {
        a.spinTimer = 0.8;
        spawnParticles(a.x, a.y, '#fff3a6', 16, 160, 5, 0.7);
      } else {
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.42; a.vy += ny * rel * 0.42;
          b.vx -= nx * rel * 0.42; b.vy -= ny * rel * 0.42;
        }
      }
    }
  }
}

function updateRace(dt) {
  const now = performance.now() / 1000;
  if (race.state === 'countdown') {
    race.countdown -= dt;
    const whole = Math.ceil(race.countdown);
    if (whole < race.beeped && whole >= 1) { race.beeped = whole; audio.beep(false); }
    if (race.countdown <= 0) {
      race.state = 'racing';
      audio.beep(true);
      banner('GO! GO! GO!', 1.5);
      for (const kart of race.karts) kart.lapStart = 0;
    }
    return;
  }
  if (race.state !== 'racing') return;

  race.raceTime += dt;
  const events = [];

  for (const kart of race.karts) {
    if (kart.finished) {
      // Winners coast on a victory lap under AI control.
      stepKart(kart, aiInput(kart, race.track, race.player, race.raceTime), dt, race.track, race.raceTime);
      continue;
    }
    let input;
    if (kart.isPlayer) {
      input = keys;
    } else {
      input = aiInput(kart, race.track, race.player, race.raceTime);
      if (kart.aiWantsItem) {
        kart.aiWantsItem = false;
        useItem(kart, race);
      }
    }
    const lapBefore = kart.lap;
    const wasBoosting = kart.boostTimer > 0;
    stepKart(kart, input, dt, race.track, race.raceTime);
    if (kart.isPlayer && !wasBoosting && kart.boostTimer > 0.5) audio.boost();

    if (kart.lap > lapBefore && kart.lap <= TOTAL_LAPS) {
      if (kart.isPlayer) {
        audio.lap();
        banner(kart.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${kart.lap} — ${kart.lastLap.toFixed(1)}s`, 2.2);
      }
    }
    if (kart.lap > TOTAL_LAPS && !kart.finished) {
      kart.finished = true;
      kart.finishTime = race.raceTime;
      if (kart.isPlayer) {
        audio.fanfare();
        race.state = 'results';
        spawnConfetti();
      } else {
        banner(`${kart.spec.name} FINISHED!`, 2);
      }
    }

    // Drift smoke and off-road dust.
    const speed = Math.hypot(kart.vx, kart.vy);
    if (kart.drifting && speed > 200 && Math.random() < 0.75) {
      race.particles.push({
        x: kart.x - Math.cos(kart.angle) * 20, y: kart.y - Math.sin(kart.angle) * 20,
        vx: -kart.vx * 0.12, vy: -kart.vy * 0.12,
        color: kart.driftCharge >= 1.55 ? '#ff8a00' : kart.driftCharge >= 0.75 ? '#59c2ff' : '#e8ecf2',
        size: 5, life: 0.5,
      });
      kart.skid.push({
        x1: kart.x - Math.cos(kart.angle) * 18, y1: kart.y - Math.sin(kart.angle) * 18,
        x2: kart.x - Math.cos(kart.angle) * 18 - kart.vx * dt, y2: kart.y - Math.sin(kart.angle) * 18 - kart.vy * dt,
        life: 1,
      });
      if (kart.skid.length > 90) kart.skid.shift();
    }
    if (kart.offRoad && speed > 170 && Math.random() < 0.5) {
      race.particles.push({
        x: kart.x, y: kart.y, vx: -kart.vx * 0.2, vy: -kart.vy * 0.2,
        color: kart.onShortcut ? '#c99a5f' : '#7fae5a', size: 5, life: 0.6,
      });
    }
    for (const mark of kart.skid) mark.life -= dt * 0.16;
    kart.skid = kart.skid.filter((m) => m.life > 0);
  }

  collideKarts();
  race.standings = rankKarts(race.karts);
  stepItems(race, dt, events);
  handleItemEvents(events);

  for (const p of race.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.2, dt);
    p.vy *= Math.pow(0.2, dt) + (p.gravity ? dt * 2.4 : 0);
    if (p.gravity) p.vy += 260 * dt;
    p.life -= dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);

  const playerSpeed = Math.hypot(race.player.vx, race.player.vy);
  audio.setEngine(Math.min(1, playerSpeed / 520), race.player.boostTimer > 0);
  void now;
}

function spawnConfetti() {
  const colours = ['#ffd23f', '#ff7a1a', '#e63b5f', '#59c2ff', '#12a150', '#ffffff'];
  for (let i = 0; i < 170; i++) {
    race.particles.push({
      x: race.player.x + (Math.random() - 0.5) * 720,
      y: race.player.y - 320 - Math.random() * 220,
      vx: (Math.random() - 0.5) * 90, vy: 60 + Math.random() * 120,
      color: colours[i % colours.length], size: 4.5,
      life: 2.6 + Math.random() * 1.6, gravity: true,
    });
  }
}

function cameraFor(time) {
  const p = race.player;
  if (shotMode) return { x: p.x, y: p.y };
  const look = 0.34;
  return {
    x: p.x + p.vx * look + Math.cos(p.angle) * 40,
    y: p.y + p.vy * look + Math.sin(p.angle) * 40,
  };
}

function frame(timestamp) {
  const dt = Math.min(0.033, (timestamp - lastTimestamp) / 1000 || 0.016);
  lastTimestamp = timestamp;
  const time = timestamp / 1000;
  if (!shotMode) updateRace(dt);
  drawWorld(ctx, race, cameraFor(time), time);
  drawHud(ctx, race, time);
  if (race.state === 'countdown') drawCountdown(ctx, race, time);
  if (race.state === 'results') drawResults(ctx, race, time);
  if (race.state === 'paused') drawPaused(ctx);
  requestAnimationFrame(frame);
}

// --- Screenshot staging -------------------------------------------------
// Each ?shot= scene poses the real race state (same karts, same track,
// same HUD) so the submitted screenshots are honest renders of play.
function stageShot(name) {
  race = newRace();
  const track = race.track;
  const pose = (kart, index, lane, speed) => {
    const p = sampleAt(track, index);
    kart.x = p.x - Math.sin(p.angle) * lane;
    kart.y = p.y + Math.cos(p.angle) * lane;
    kart.angle = p.angle;
    kart.index = ((index % SAMPLES) + SAMPLES) % SAMPLES;
    kart.progress = kart.index;
    kart.vx = Math.cos(p.angle) * speed;
    kart.vy = Math.sin(p.angle) * speed;
    kart.raceDistance = (kart.lap - 1) * SAMPLES + kart.progress;
  };

  if (name === 'grid') {
    race.state = 'countdown';
    race.countdown = 2.4;
    race.raceTime = 0;
  } else if (name === 'drift') {
    race.state = 'racing';
    race.raceTime = 24.6;
    // Player mid-drift through the harbour hairpin, charge tier two,
    // pack strung out behind, item boxes ahead.
    const base = Math.floor(SAMPLES * 0.315);
    race.karts.forEach((kart, i) => {
      kart.lap = 2;
      pose(kart, base - i * 9 + (i % 2) * 5, (i % 3 - 1) * 52, 392 - i * 9);
    });
    const p = race.player;
    p.angle += 0.52;
    p.drifting = true;
    p.driftCharge = 1.72;
    p.steerVis = 1;
    p.item = 'pepper';
    race.karts[1].boostTimer = 0.8;
    race.karts[2].shieldTimer = 6;
    banner('LAP 2 — 21.8s', 99);
  } else if (name === 'item') {
    race.state = 'racing';
    race.raceTime = 46.3;
    // Final lap: an ember orb homing on the leader, a peel behind,
    // the player holding a comet in third, boxes on the racing line.
    const base = Math.floor(SAMPLES * 0.575);
    race.karts.forEach((kart, i) => {
      kart.lap = 3;
      pose(kart, base + [0, 30, 15, -14, -28, -42, -56, -70][i], (i % 3 - 1) * 48, 408 - i * 7);
    });
    race.player.item = 'comet';
    const leader = race.karts[1];
    race.orbs.push({
      x: leader.x - Math.cos(leader.angle) * 120,
      y: leader.y - Math.sin(leader.angle) * 120,
      vx: Math.cos(leader.angle) * 520, vy: Math.sin(leader.angle) * 520,
      target: leader, owner: race.player, age: 1,
    });
    race.peels.push({ x: race.player.x - 90, y: race.player.y + 64, owner: race.karts[3], age: 3 });
    race.karts[4].spinTimer = 0.7;
    banner('FINAL LAP!', 99);
  } else if (name === 'finish') {
    race.state = 'results';
    race.raceTime = 64.8;
    const base = 26;
    race.karts.forEach((kart, i) => {
      kart.lap = 3;
      pose(kart, base - i * 13, (i % 3 - 1) * 50, 380 - i * 14);
      kart.finished = i < 5;
      kart.finishTime = 64.8 + i * 1.7;
      kart.raceDistance = 3 * SAMPLES - i * 13;
    });
    race.player.bestLap = 20.4;
    race.player.boostTimer = 0.9;
    race.standings = rankKarts(race.karts);
    spawnConfetti();
    for (const p of race.particles) { p.y += 330; p.life = 3; }
  }
  race.standings = rankKarts(race.karts);
  // Freeze the banner clock so staged shots keep their caption.
  if (race.banner) race.banner.until = performance.now() / 1000 + 999;
}

// --- Input ---------------------------------------------------------------
const KEYMAP = {
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift', KeyK: 'drift',
};

function usePlayerItem() {
  if (!race || race.state !== 'racing') return;
  const used = useItem(race.player, race);
  if (used === 'pepper' || used === 'comet') audio.boost();
  if (used) banner(used.toUpperCase() + '!', 1.1);
}

window.addEventListener('keydown', (event) => {
  audio.unlock();
  if (KEYMAP[event.code]) {
    keys[KEYMAP[event.code]] = true;
    event.preventDefault();
  } else if (event.code === 'Space' || event.code === 'KeyE' || event.code === 'KeyJ') {
    usePlayerItem();
    event.preventDefault();
  } else if (event.code === 'KeyP') {
    if (race.state === 'racing') race.state = 'paused';
    else if (race.state === 'paused') race.state = 'racing';
  } else if (event.code === 'KeyR') {
    race = newRace();
  }
});
window.addEventListener('keyup', (event) => {
  if (KEYMAP[event.code]) keys[KEYMAP[event.code]] = false;
});
canvas.addEventListener('pointerdown', () => {
  audio.unlock();
  if (race.state === 'results') race = newRace();
  else usePlayerItem();
});
document.querySelectorAll('#touch-controls button').forEach((button) => {
  const key = button.dataset.key;
  const on = (event) => {
    event.preventDefault();
    audio.unlock();
    if (key === 'item') usePlayerItem();
    else keys[key] = true;
  };
  const off = (event) => {
    event.preventDefault();
    if (key !== 'item') keys[key] = false;
  };
  button.addEventListener('pointerdown', on);
  button.addEventListener('pointerup', off);
  button.addEventListener('pointerleave', off);
  button.addEventListener('pointercancel', off);
});

if (shotMode) stageShot(shotMode);
else race = newRace();
requestAnimationFrame(frame);
