// Lantern Bay circuit: a closed Catmull-Rom spline through hand-placed
// control points, sampled once so every kart can ask "where am I on the
// lap, and how far from the racing surface am I?" in O(1)-ish time.

export const ROAD_HALF = 118;          // half the asphalt width, world px
export const SAMPLES = 900;            // spline samples per lap

const CONTROL = [
  [0, -980], [520, -940], [940, -700], [1080, -300], [900, 40],
  [1120, 360], [980, 760], [520, 940], [80, 820], [-260, 1020],
  [-720, 900], [-1020, 560], [-880, 160], [-1140, -220],
  [-940, -640], [-520, -860],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const points = [];
  const n = CONTROL.length;
  for (let i = 0; i < SAMPLES; i++) {
    const f = (i / SAMPLES) * n;
    const seg = Math.floor(f) % n;
    const t = f - Math.floor(f);
    const [x, y] = catmullRom(
      CONTROL[(seg + n - 1) % n], CONTROL[seg],
      CONTROL[(seg + 1) % n], CONTROL[(seg + 2) % n], t);
    points.push({ x, y, angle: 0, curve: 0 });
  }
  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = points[i];
    const b = points[(i + 1) % SAMPLES];
    const c = points[(i + SAMPLES - 1) % SAMPLES];
    a.angle = Math.atan2(b.y - c.y, b.x - c.x);
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < SAMPLES; i++) {
    const ahead = points[(i + 26) % SAMPLES];
    let d = ahead.angle - points[i].angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    points[i].curve = d; // signed bend over the next stretch: AI braking cue
  }
  return { points, length };
}

export function sampleAt(track, index) {
  const i = ((Math.round(index) % SAMPLES) + SAMPLES) % SAMPLES;
  return track.points[i];
}

// Nearest spline sample to (x, y), searching a window around the kart's
// last known index so a kart can never "teleport" across the infield.
export function locateOnTrack(track, x, y, hint) {
  let best = hint;
  let bestDist = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = (((hint + k) % SAMPLES) + SAMPLES) % SAMPLES;
    const p = track.points[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  const p = track.points[best];
  const dx = x - p.x;
  const dy = y - p.y;
  const lateral = -Math.sin(p.angle) * dx + Math.cos(p.angle) * dy;
  return { index: best, lateral, distance: Math.sqrt(bestDist) };
}

// The dirt shortcut: a chord cutting the harbour hairpin on the east side.
// Driving it is legal (it is drawn, signposted and slower without boost),
// and it is where races are won by drivers who go looking.
export const SHORTCUT = (() => {
  const from = { x: 1010, y: -520 };
  const to = { x: 1010, y: 210 };
  return { from, to };
})();

export function distanceToShortcut(x, y) {
  const { from, to } = SHORTCUT;
  const vx = to.x - from.x;
  const vy = to.y - from.y;
  const t = Math.max(0, Math.min(1,
    ((x - from.x) * vx + (y - from.y) * vy) / (vx * vx + vy * vy)));
  const px = from.x + vx * t;
  const py = from.y + vy * t;
  return Math.hypot(x - px, y - py);
}

// Item-box rows: progress fractions around the lap, three boxes a row.
export const ITEM_ROWS = [0.10, 0.34, 0.58, 0.82];
export const ITEM_LANES = [-62, 0, 62];

export function gridSlot(track, slot) {
  // Two columns behind the start line (sample 0), pole on the inside.
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const index = SAMPLES - 14 - row * 11;
  const p = sampleAt(track, index);
  const lateral = col === 0 ? -46 : 46;
  return {
    x: p.x - Math.sin(p.angle) * lateral,
    y: p.y + Math.cos(p.angle) * lateral,
    angle: p.angle,
    index: ((index % SAMPLES) + SAMPLES) % SAMPLES,
  };
}
