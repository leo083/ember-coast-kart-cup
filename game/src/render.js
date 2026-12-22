// Rendering: a dusk festival circuit seen from above — lantern-lit
// asphalt ribbon, harbour water, grandstand, item boxes that glow,
// karts distinct by colour, and a HUD that always answers three
// questions: what lap, what place, what am I holding?

import { ROAD_HALF, SAMPLES, SHORTCUT } from './track.js';
import { ITEM_DEFS } from './items.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildScenery(track) {
  const rand = seededRand(20261223);
  const trees = [];
  const lanterns = [];
  const stalls = [];
  for (let i = 0; i < SAMPLES; i += 7) {
    const p = track.points[i];
    const side = i % 14 === 0 ? 1 : -1;
    const off = ROAD_HALF + 58 + rand() * 130;
    const x = p.x - Math.sin(p.angle) * off * side;
    const y = p.y + Math.cos(p.angle) * off * side;
    if (rand() < 0.72) trees.push({ x, y, r: 17 + rand() * 20, hue: rand() });
    else stalls.push({ x, y, angle: p.angle, hue: rand() });
  }
  for (let i = 0; i < SAMPLES; i += 18) {
    const p = track.points[i];
    for (const side of [-1, 1]) {
      lanterns.push({
        x: p.x - Math.sin(p.angle) * (ROAD_HALF + 22) * side,
        y: p.y + Math.cos(p.angle) * (ROAD_HALF + 22) * side,
        phase: rand() * Math.PI * 2,
      });
    }
  }
  return { trees, lanterns, stalls };
}

function pathFromPoints(ctx, points, step = 3) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += step) {
    const p = points[i];
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

export function drawWorld(ctx, race, camera, time) {
  const { track, scenery } = race;
  ctx.save();
  ctx.translate(VIEW_W / 2 - camera.x, VIEW_H / 2 - camera.y);

  // Festival ground and harbour.
  const ground = ctx.createRadialGradient(0, 0, 300, 0, 0, 2400);
  ground.addColorStop(0, '#2e7d4f');
  ground.addColorStop(0.62, '#256b43');
  ground.addColorStop(1, '#17456b');
  ctx.fillStyle = ground;
  ctx.fillRect(camera.x - VIEW_W, camera.y - VIEW_H, VIEW_W * 2, VIEW_H * 2);

  // Mown stripes on the infield.
  ctx.save();
  ctx.globalAlpha = 0.10;
  ctx.fillStyle = '#ffffff';
  for (let x = -1600; x < 1600; x += 160) {
    if ((x / 160) % 2 === 0) ctx.fillRect(x, -1500, 80, 3000);
  }
  ctx.restore();

  // Harbour water with lantern reflections, east side.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(1750, -80, 620, 1250, 0.12, 0, Math.PI * 2);
  ctx.fillStyle = '#14507e';
  ctx.fill();
  ctx.clip();
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 46; i++) {
    const y = -1150 + i * 52 + Math.sin(time * 1.4 + i) * 5;
    ctx.fillStyle = i % 3 ? '#7fd4ff' : '#ffb347';
    ctx.fillRect(1240 + (i * 67) % 520, y, 42 + (i * 31) % 70, 4);
  }
  ctx.restore();

  // Dirt shortcut across the hairpin, signposted and dusty.
  ctx.save();
  ctx.strokeStyle = '#9a6b3f';
  ctx.lineWidth = 132;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.from.x, SHORTCUT.from.y);
  ctx.lineTo(SHORTCUT.to.x, SHORTCUT.to.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,226,170,0.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 30]);
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.from.x, SHORTCUT.from.y);
  ctx.lineTo(SHORTCUT.to.x, SHORTCUT.to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Asphalt ribbon: kerb, surface, centre dashes, edge lines.
  const ribbon = (width, style) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    pathFromPoints(ctx, track.points);
    ctx.stroke();
  };
  ribbon(ROAD_HALF * 2 + 34, '#c93b3b');
  ribbon(ROAD_HALF * 2 + 22, '#f4f1e6');
  ribbon(ROAD_HALF * 2, '#3c4450');
  ribbon(ROAD_HALF * 2 - 16, '#454f5c');
  ctx.save();
  ctx.strokeStyle = 'rgba(255,244,200,0.75)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 42]);
  pathFromPoints(ctx, track.points);
  ctx.stroke();
  ctx.restore();

  drawStartLine(ctx, track, time);
  drawGrandstand(ctx, track);
  for (const stall of scenery.stalls) drawStall(ctx, stall);
  for (const tree of scenery.trees) drawTree(ctx, tree);
  for (const lantern of scenery.lanterns) drawLantern(ctx, lantern, time);

  for (const box of race.boxes) if (box.taken <= 0) drawItemBox(ctx, box, time);
  for (const peel of race.peels) drawPeel(ctx, peel);
  for (const kart of race.karts) drawSkidMarks(ctx, kart);
  const drawOrder = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of drawOrder) drawKart(ctx, kart, time);
  for (const orb of race.orbs) drawOrb(ctx, orb, time);
  for (const particle of race.particles) drawParticle(ctx, particle);

  ctx.restore();
}

function drawStartLine(ctx, track, time) {
  const p = track.points[0];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const cell = 22;
  for (let row = 0; row < 2; row++) {
    for (let col = -5; col < 5; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : '#16181d';
      ctx.fillRect(row * cell - cell, col * cell + cell / 2, cell, cell);
    }
  }
  // Gantry with the cup name, readable from the grid.
  ctx.fillStyle = '#20242e';
  ctx.fillRect(-14, -ROAD_HALF - 58, 16, 52);
  ctx.fillRect(-14, ROAD_HALF + 6, 16, 52);
  const banner = ctx.createLinearGradient(0, -ROAD_HALF - 30, 0, ROAD_HALF + 30);
  banner.addColorStop(0, '#ff7a1a');
  banner.addColorStop(0.5, '#e63b5f');
  banner.addColorStop(1, '#7b3fe4');
  ctx.fillStyle = banner;
  roundRect(ctx, -30, -ROAD_HALF - 34, 60, (ROAD_HALF + 34) * 2, 16);
  ctx.fill();
  ctx.save();
  ctx.translate(0, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 37px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  ctx.fillText('EMBER COAST KART CUP', 0, 2);
  ctx.restore();
  ctx.restore();
}

function drawGrandstand(ctx, track) {
  const p = track.points[46];
  ctx.save();
  ctx.translate(p.x - Math.sin(p.angle) * (ROAD_HALF + 128),
    p.y + Math.cos(p.angle) * (ROAD_HALF + 128));
  ctx.rotate(p.angle);
  ctx.fillStyle = '#26303e';
  roundRect(ctx, -190, -52, 380, 104, 12); ctx.fill();
  const rand = seededRand(77);
  const colours = ['#ffd23f', '#ff7a1a', '#59c2ff', '#ffffff', '#e63b5f', '#12a150'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 44; i++) {
      ctx.fillStyle = colours[Math.floor(rand() * colours.length)];
      ctx.beginPath();
      ctx.arc(-176 + i * 8.2 + rand() * 3, -38 + row * 17, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#f4f1e6';
  ctx.font = '900 25px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LANTERN BAY', 0, 46);
  ctx.restore();
}

function drawTree(ctx, tree) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(tree.x + 7, tree.y + 9, tree.r, tree.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  const greens = ['#1d6b3c', '#26854b', '#2f9e57'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.arc(tree.x + (i - 1) * tree.r * 0.38, tree.y - i * tree.r * 0.3,
      tree.r * (0.78 - i * 0.14), 0, Math.PI * 2);
    ctx.fill();
  }
  if (tree.hue > 0.62) {
    ctx.fillStyle = '#ffb347';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(tree.x + Math.sin(i * 2.4) * tree.r * 0.55,
        tree.y + Math.cos(i * 2.4) * tree.r * 0.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawStall(ctx, stall) {
  ctx.save();
  ctx.translate(stall.x, stall.y);
  ctx.rotate(stall.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  roundRect(ctx, -34, -20, 72, 46, 6); ctx.fill();
  const awning = ['#e63b5f', '#ff7a1a', '#2470e0', '#12a150'][Math.floor(stall.hue * 4) % 4];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : awning;
    ctx.fillRect(-36 + i * 12, -26, 12, 30);
  }
  ctx.fillStyle = '#6b4a2a';
  ctx.fillRect(-36, 4, 72, 18);
  ctx.restore();
}

function drawLantern(ctx, lantern, time) {
  const glow = 0.75 + Math.sin(time * 2.6 + lantern.phase) * 0.25;
  ctx.save();
  ctx.strokeStyle = '#2a2f38';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(lantern.x, lantern.y + 12);
  ctx.lineTo(lantern.x, lantern.y - 14);
  ctx.stroke();
  const halo = ctx.createRadialGradient(lantern.x, lantern.y - 20, 2, lantern.x, lantern.y - 20, 34);
  halo.addColorStop(0, `rgba(255,190,80,${0.55 * glow})`);
  halo.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(lantern.x, lantern.y - 20, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.ellipse(lantern.x, lantern.y - 20, 9, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff0c2';
  ctx.beginPath(); ctx.ellipse(lantern.x, lantern.y - 20, 4.5, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.2 + box.spin) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  halo.addColorStop(0, 'rgba(120,220,255,0.65)');
  halo.addColorStop(1, 'rgba(120,220,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(box.spin) * 0.22);
  const grad = ctx.createLinearGradient(-20, -20, 20, 20);
  grad.addColorStop(0, '#aef1ff');
  grad.addColorStop(0.5, '#3fa9f5');
  grad.addColorStop(1, '#7b3fe4');
  ctx.fillStyle = grad;
  roundRect(ctx, -20, -20, 40, 40, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  roundRect(ctx, -20, -20, 40, 40, 9); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

function drawPeel(ctx, peel) {
  ctx.save();
  ctx.translate(peel.x, peel.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(2, 4, 17, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  for (let i = -1; i <= 1; i++) {
    ctx.save();
    ctx.rotate(i * 0.85);
    ctx.beginPath();
    ctx.ellipse(0, -11, 6, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#f2c018';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawOrb(ctx, orb, time) {
  ctx.save();
  const halo = ctx.createRadialGradient(orb.x, orb.y, 2, orb.x, orb.y, 40);
  halo.addColorStop(0, 'rgba(255,170,40,0.9)');
  halo.addColorStop(1, 'rgba(255,90,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(orb.x, orb.y, 40, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff8a00';
  ctx.beginPath(); ctx.arc(orb.x, orb.y, 13 + Math.sin(time * 18) * 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3a6';
  ctx.beginPath(); ctx.arc(orb.x - 3, orb.y - 3, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSkidMarks(ctx, kart) {
  ctx.save();
  ctx.strokeStyle = 'rgba(20,22,28,0.5)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const mark of kart.skid) {
    ctx.globalAlpha = Math.max(0, mark.life) * 0.8;
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawKart(ctx, kart, time) {
  const spec = kart.spec;
  ctx.save();
  ctx.translate(kart.x, kart.y);

  // Name plate so the pack reads at a glance.
  ctx.save();
  ctx.font = '900 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  const label = kart.isPlayer ? '▼ YOU' : spec.name;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? 'rgba(255,122,26,0.92)' : 'rgba(10,24,40,0.72)';
  roundRect(ctx, -w / 2, -58, w, 22, 11); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 0, -42);
  ctx.restore();

  ctx.rotate(kart.angle);

  // Boost flames first, under the body.
  if (kart.boostTimer > 0 || kart.starTimer > 0) {
    const flicker = 30 + Math.sin(time * 42 + kart.slot) * 12;
    for (const side of [-11, 11]) {
      const flame = ctx.createLinearGradient(-24, side, -24 - flicker - 26, side);
      flame.addColorStop(0, '#fff3a6');
      flame.addColorStop(0.45, '#ff8a00');
      flame.addColorStop(1, 'rgba(230,59,95,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-22, side - 7);
      ctx.lineTo(-30 - flicker, side);
      ctx.lineTo(-22, side + 7);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (kart.drifting) {
    const tier = kart.driftCharge >= 1.55 ? '#ff8a00'
      : kart.driftCharge >= 0.75 ? '#59c2ff' : '#ffffff';
    ctx.fillStyle = tier;
    for (const side of [-16, 16]) {
      ctx.beginPath();
      ctx.arc(-18, side, 5 + Math.sin(time * 30) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(3, 7, 31, 20, 0, 0, Math.PI * 2); ctx.fill();

  // Wheels, front pair steered.
  ctx.fillStyle = '#16181d';
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    roundRect(ctx, -9, -6, 18, 12, 4); ctx.fill();
    ctx.fillStyle = '#8b95a5';
    ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#16181d';
    ctx.restore();
  };
  wheel(19, -19, kart.steerVis * 0.45);
  wheel(19, 19, kart.steerVis * 0.45);
  wheel(-19, -20, 0);
  wheel(-19, 20, 0);

  // Body: nose cone, side pods, rear wing, racing stripe.
  ctx.fillStyle = spec.body;
  roundRect(ctx, -27, -17, 56, 34, 13); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(20, -13); ctx.lineTo(38, 0); ctx.lineTo(20, 13);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = spec.trim;
  roundRect(ctx, -27, -5, 58, 10, 5); ctx.fill();
  ctx.fillStyle = spec.body;
  roundRect(ctx, -34, -24, 10, 48, 4); ctx.fill();
  ctx.fillStyle = spec.trim;
  ctx.font = '900 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(-29, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillText(String(kart.slot + 1), 0, 4);
  ctx.restore();

  // Seat, driver suit and helmet with visor.
  ctx.fillStyle = '#20242e';
  roundRect(ctx, -16, -12, 26, 24, 8); ctx.fill();
  ctx.fillStyle = spec.body;
  ctx.beginPath(); ctx.arc(-3, 0, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = spec.helmet;
  ctx.beginPath(); ctx.arc(1, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = spec.body;
  ctx.beginPath(); ctx.arc(1, 0, 10.5, -0.7, 0.7); ctx.fill();
  ctx.fillStyle = '#1b2a3d';
  roundRect(ctx, 5, -7, 7, 14, 3); ctx.fill();

  // Steering wheel.
  ctx.strokeStyle = '#16181d';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(13, 0, 6.5, kart.steerVis * 0.8 - 2.4, kart.steerVis * 0.8 + 2.4);
  ctx.stroke();

  if (kart.shieldTimer > 0) {
    ctx.strokeStyle = 'rgba(89,194,255,0.9)';
    ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(89,194,255,0.16)';
    ctx.beginPath(); ctx.arc(0, 0, 42 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  if (kart.starTimer > 0) {
    ctx.fillStyle = '#fff3a6';
    for (let i = 0; i < 6; i++) {
      const a = time * 5 + i * Math.PI / 3;
      drawStar(ctx, Math.cos(a) * 40, Math.sin(a) * 40, 8);
    }
  }
  if (kart.spinTimer > 0) {
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + i * 2.1;
      drawStar(ctx, Math.cos(a) * 26, Math.sin(a) * 26 - 8, 7);
    }
  }
  ctx.restore();
}

function drawStar(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = i * Math.PI / 5 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawParticle(ctx, p) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function formatTime(seconds) {
  if (!seconds || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(7,22,38,0.78)';
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 16); ctx.stroke();
}

export function drawItemIcon(ctx, item, x, y, size) {
  const def = ITEM_DEFS[item];
  ctx.save();
  ctx.translate(x, y);
  const s = size / 44;
  ctx.scale(s, s);
  if (item === 'pepper') {
    ctx.fillStyle = '#ff4b2e';
    ctx.beginPath();
    ctx.moveTo(-14, -8);
    ctx.quadraticCurveTo(16, -20, 15, 4);
    ctx.quadraticCurveTo(14, 18, -8, 15);
    ctx.quadraticCurveTo(-18, 4, -14, -8);
    ctx.fill();
    ctx.strokeStyle = '#12a150';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-13, -9); ctx.quadraticCurveTo(-18, -18, -9, -20); ctx.stroke();
  } else if (item === 'bubble') {
    ctx.fillStyle = 'rgba(89,194,255,0.35)';
    ctx.strokeStyle = '#59c2ff';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(-7, -8, 6, 3.6, -0.7, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'peel') {
    ctx.fillStyle = '#ffd23f';
    for (let i = -1; i <= 1; i++) {
      ctx.save(); ctx.rotate(i * 0.85);
      ctx.beginPath(); ctx.ellipse(0, -12, 6.5, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#f2c018';
    ctx.beginPath(); ctx.arc(0, 2, 7, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'orb') {
    const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, 20);
    g.addColorStop(0, '#fff3a6'); g.addColorStop(0.55, '#ff8a00'); g.addColorStop(1, '#e63b5f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'comet') {
    ctx.fillStyle = '#fff3a6';
    drawStar(ctx, 2, 0, 20);
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(-22, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, -2); ctx.lineTo(-24, 2); ctx.stroke();
  }
  ctx.restore();
  return def;
}

export function drawHud(ctx, race, time) {
  const player = race.player;
  const position = race.standings.indexOf(player) + 1;

  // Lap + place, top left, big enough to read in a thumbnail.
  panel(ctx, 22, 20, 252, 104);
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 25px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, race.totalLaps)}/${race.totalLaps}`, 42, 58);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px "Trebuchet MS", sans-serif';
  ctx.fillText(`${position}${ordinal(position)}`, 40, 112);
  ctx.font = '700 19px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#bfe0ff';
  ctx.fillText(`of ${race.karts.length}  ·  ${formatTime(race.raceTime)}`, 132, 110);

  // Standings tower, right side (results screen has its own table).
  if (race.state !== 'results') {
  panel(ctx, VIEW_W - 218, 20, 196, 34 + race.standings.length * 30);
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 18px "Trebuchet MS", sans-serif';
  ctx.fillText('STANDINGS', VIEW_W - 198, 48);
  race.standings.forEach((kart, i) => {
    const y = 78 + i * 30;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,122,26,0.85)';
      roundRect(ctx, VIEW_W - 208, y - 20, 176, 27, 8); ctx.fill();
    }
    ctx.fillStyle = kart.spec.body;
    ctx.beginPath(); ctx.arc(VIEW_W - 190, y - 6, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px "Trebuchet MS", sans-serif';
    ctx.fillText(`${i + 1}  ${kart.spec.name}`, VIEW_W - 174, y);
    ctx.font = '700 15px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#bfe0ff';
    ctx.textAlign = 'right';
    ctx.fillText(kart.finished ? 'FIN' : `L${Math.min(kart.lap, race.totalLaps)}`, VIEW_W - 40, y);
    ctx.textAlign = 'left';
  });
  }

  // Held item, bottom left: the slot pulses when loaded.
  const pulse = player.item ? 1 + Math.sin(time * 6) * 0.045 : 1;
  ctx.save();
  ctx.translate(86, VIEW_H - 86);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(7,22,38,0.82)';
  roundRect(ctx, -58, -58, 116, 116, 20); ctx.fill();
  ctx.strokeStyle = player.item ? ITEM_DEFS[player.item].color : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 4;
  roundRect(ctx, -58, -58, 116, 116, 20); ctx.stroke();
  if (player.item) {
    drawItemIcon(ctx, player.item, 0, -8, 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 15px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ITEM_DEFS[player.item].label, 0, 42);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '900 17px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NO ITEM', 0, -4);
    ctx.font = '700 14px "Trebuchet MS", sans-serif';
    ctx.fillText('hit a ? box', 0, 20);
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.font = '700 14px "Trebuchet MS", sans-serif';
  ctx.fillText('SPACE / click = use item', 118, VIEW_H - 12);

  // Speed + drift charge, bottom right.
  panel(ctx, VIEW_W - 252, VIEW_H - 128, 230, 106);
  const kmh = Math.round(Math.hypot(player.vx, player.vy) * 0.32);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_W - 108, VIEW_H - 66);
  ctx.font = '700 17px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#bfe0ff';
  ctx.fillText('km/h', VIEW_W - 44, VIEW_H - 66);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(ctx, VIEW_W - 232, VIEW_H - 48, 190, 13, 7); ctx.fill();
  const charge = Math.min(1, player.driftCharge / 1.55);
  if (charge > 0) {
    ctx.fillStyle = player.driftCharge >= 1.55 ? '#ff8a00'
      : player.driftCharge >= 0.75 ? '#59c2ff' : '#ffffff';
    roundRect(ctx, VIEW_W - 232, VIEW_H - 48, 190 * charge, 13, 7); ctx.fill();
  }
  ctx.fillStyle = '#bfe0ff';
  ctx.font = '700 14px "Trebuchet MS", sans-serif';
  ctx.font = '700 13px "Trebuchet MS", sans-serif';
  ctx.fillText(player.drifting ? 'DRIFT BOOST CHARGING…' : 'SHIFT in corners = drift boost', VIEW_W - 232, VIEW_H - 14);

  if (race.state === 'racing' || race.state === 'paused') drawMinimap(ctx, race);

  if (race.banner && race.banner.until > time) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (race.banner.until - time) * 2);
    ctx.fillStyle = 'rgba(7,22,38,0.72)';
    const w = 520;
    roundRect(ctx, VIEW_W / 2 - w / 2, 184, w, 66, 18); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 40px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(race.banner.text, VIEW_W / 2, 228);
    ctx.restore();
  }
}

function ordinal(n) {
  return ['th', 'st', 'nd', 'rd'][n] || 'th';
}

function drawMinimap(ctx, race) {
  const box = { x: VIEW_W / 2 - 118, y: 18, w: 236, h: 150 };
  panel(ctx, box.x, box.y, box.w, box.h);
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 14px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LANTERN BAY', box.x + 14, box.y + 24);
  const scale = 0.082;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2 + 12;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  race.track.points.forEach((p, i) => {
    if (i % 6) return;
    const x = cx + p.x * scale;
    const y = cy + p.y * scale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,190,80,0.8)';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(cx + SHORTCUT.from.x * scale, cy + SHORTCUT.from.y * scale);
  ctx.lineTo(cx + SHORTCUT.to.x * scale, cy + SHORTCUT.to.y * scale);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const kart of race.karts) {
    ctx.fillStyle = kart.spec.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(cx + kart.x * scale, cy + kart.y * scale, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

export function drawCountdown(ctx, race, time) {
  const n = Math.ceil(race.countdown);
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,26,0.38)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px "Trebuchet MS", sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 10;
  ctx.fillText('EMBER COAST KART CUP', VIEW_W / 2, 150);
  ctx.font = '800 27px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('3 laps · 8 karts · items on · first across the line wins', VIEW_W / 2, 196);
  // Start lights.
  for (let i = 0; i < 3; i++) {
    const lit = race.countdown <= 3 - i;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 74 + i * 74, 300, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 120px "Trebuchet MS", sans-serif';
  ctx.fillText(race.countdown > 0.15 ? String(Math.max(1, n)) : 'GO!', VIEW_W / 2, 500);
  ctx.font = '700 24px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#eaf4ff';
  ctx.fillText('Arrows / WASD drive · SHIFT drift · SPACE item · P pause · R restart', VIEW_W / 2, VIEW_H - 42);
  ctx.restore();
}

export function drawResults(ctx, race, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,26,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 620;
  const h = 168 + race.standings.length * 44;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  const playerPos = race.standings.indexOf(race.player) + 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 46px "Trebuchet MS", sans-serif';
  ctx.fillText(playerPos === 1 ? '🏆 YOU WIN THE CUP!' : `FINISHED ${playerPos}${ordinal(playerPos)}`, VIEW_W / 2, y + 62);
  ctx.fillStyle = '#bfe0ff';
  ctx.font = '700 21px "Trebuchet MS", sans-serif';
  ctx.fillText(`Your time ${formatTime(race.player.finishTime)} · best lap ${formatTime(race.player.bestLap)}`, VIEW_W / 2, y + 96);
  race.standings.forEach((kart, i) => {
    const rowY = y + 140 + i * 44;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,122,26,0.85)';
      roundRect(ctx, x + 26, rowY - 30, w - 52, 40, 10); ctx.fill();
    }
    ctx.fillStyle = kart.spec.body;
    ctx.beginPath(); ctx.arc(x + 62, rowY - 10, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${kart.spec.name}`, x + 92, rowY);
    ctx.textAlign = 'right';
    ctx.font = '700 23px "Trebuchet MS", sans-serif';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : 'racing…', x + w - 44, rowY);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 23px "Trebuchet MS", sans-serif';
  ctx.fillText('Press R or click to race again', VIEW_W / 2, y + h - 24);
  ctx.restore();
}

export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,14,26,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 64px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
  ctx.font = '700 24px "Trebuchet MS", sans-serif';
  ctx.fillText('P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 52);
  ctx.restore();
}
