// Items that create comebacks: the further back you are, the stronger
// the box. Every effect is readable before it lands — a glowing orb
// homes in the open, a peel sits where everyone can see it.

import { ITEM_ROWS, ITEM_LANES, sampleAt, SAMPLES } from './track.js';
import { spinKart } from './kart.js';

export const ITEM_DEFS = {
  pepper: { label: 'PEPPER POD', icon: 'pepper', color: '#ff4b2e', blurb: 'instant boost' },
  bubble: { label: 'BUBBLE SHIELD', icon: 'bubble', color: '#59c2ff', blurb: 'blocks one hit' },
  peel: { label: 'MOON PEEL', icon: 'peel', color: '#ffd23f', blurb: 'drops a slick peel' },
  orb: { label: 'EMBER ORB', icon: 'orb', color: '#ff8a00', blurb: 'homes on the kart ahead' },
  comet: { label: 'COMET STAR', icon: 'comet', color: '#fff3a6', blurb: 'fast and untouchable' },
};

export function makeItemBoxes(track) {
  const boxes = [];
  for (const row of ITEM_ROWS) {
    for (const lane of ITEM_LANES) {
      const p = sampleAt(track, Math.floor(row * SAMPLES));
      boxes.push({
        x: p.x - Math.sin(p.angle) * lane,
        y: p.y + Math.cos(p.angle) * lane,
        taken: 0, spin: Math.random() * Math.PI * 2,
      });
    }
  }
  return boxes;
}

export function rollItem(position, fieldSize) {
  const back = (position - 1) / Math.max(1, fieldSize - 1); // 0 leader, 1 last
  const table = [
    ['peel', 0.30 - back * 0.14],
    ['pepper', 0.34],
    ['bubble', 0.22],
    ['orb', 0.10 + back * 0.20],
    ['comet', back * back * 0.16],
  ];
  let roll = Math.random();
  for (const [name, weight] of table) {
    roll -= weight;
    if (roll <= 0) return name;
  }
  return 'pepper';
}

export function useItem(kart, race) {
  const item = kart.item;
  if (!item || kart.spinTimer > 0) return null;
  kart.item = null;
  if (item === 'pepper') {
    kart.boostTimer = Math.max(kart.boostTimer, 1.35);
  } else if (item === 'bubble') {
    kart.shieldTimer = 9;
  } else if (item === 'comet') {
    kart.starTimer = 5.2;
    kart.boostTimer = Math.max(kart.boostTimer, 5.2);
  } else if (item === 'peel') {
    race.peels.push({
      x: kart.x - Math.cos(kart.angle) * 46,
      y: kart.y - Math.sin(kart.angle) * 46,
      owner: kart, age: 0,
    });
  } else if (item === 'orb') {
    const ahead = race.karts
      .filter((k) => k !== kart && !k.finished && k.raceDistance > kart.raceDistance)
      .sort((a, b) => a.raceDistance - b.raceDistance)[0];
    race.orbs.push({
      x: kart.x + Math.cos(kart.angle) * 40,
      y: kart.y + Math.sin(kart.angle) * 40,
      vx: Math.cos(kart.angle) * 380,
      vy: Math.sin(kart.angle) * 380,
      target: ahead || null, owner: kart, age: 0,
    });
  }
  return item;
}

export function stepItems(race, dt, events) {
  for (const box of race.boxes) {
    box.spin += dt * 2.4;
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const kart of race.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 44) {
        const position = race.standings.indexOf(kart) + 1;
        kart.item = rollItem(position, race.karts.length);
        box.taken = 6;
        events.push({ type: 'pickup', kart, item: kart.item, x: box.x, y: box.y });
        break;
      }
    }
  }

  for (const peel of race.peels) {
    peel.age += dt;
    for (const kart of race.karts) {
      if (kart.finished || kart.spinTimer > 0) continue;
      if (peel.owner === kart && peel.age < 1.2) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 34) {
        peel.dead = true;
        const spun = spinKart(kart);
        events.push({ type: spun ? 'spin' : 'blocked', kart, x: peel.x, y: peel.y });
        break;
      }
    }
  }
  race.peels = race.peels.filter((p) => !p.dead && p.age < 45);

  for (const orb of race.orbs) {
    orb.age += dt;
    if (orb.target && !orb.target.finished) {
      const dx = orb.target.x - orb.x;
      const dy = orb.target.y - orb.y;
      const dist = Math.hypot(dx, dy) || 1;
      const steer = 1150 * dt;
      orb.vx += (dx / dist) * steer;
      orb.vy += (dy / dist) * steer;
      const speed = Math.hypot(orb.vx, orb.vy);
      const cap = 560;
      if (speed > cap) { orb.vx *= cap / speed; orb.vy *= cap / speed; }
      if (dist < 40) {
        orb.dead = true;
        const spun = spinKart(orb.target);
        events.push({ type: spun ? 'spin' : 'blocked', kart: orb.target, x: orb.x, y: orb.y });
      }
    }
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;
    if (orb.age > 7) orb.dead = true;
  }
  race.orbs = race.orbs.filter((o) => !o.dead);
}
