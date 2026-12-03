// Track data for APEX DRIFT: THREE CIRCUITS.
//
// Each track is a closed loop of waypoints in world coordinates. The loop is
// smoothed with a Catmull-Rom spline into a dense centreline, from which the
// game derives length, racing line, lap progress and off-track checks. The
// three tracks are deliberately different shapes: a fast oval with a hairpin,
// a serpentine switchback course, and a long-sweeper loop with a bridge gantry.

export const TRACK_COUNT = 3;
export const LAP_COUNT = 3;

/** Catmull-Rom samples per waypoint segment; higher = smoother centreline. */
const SAMPLES_PER_SEGMENT = 24;

/**
 * Smooth a closed waypoint loop into dense centreline points.
 * @param {Array<[number, number]>} waypoints closed loop, in order
 * @returns {Array<{x:number,y:number}>} dense centreline points
 */
export function smoothLoop(waypoints) {
  const n = waypoints.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = waypoints[(i - 1 + n) % n];
    const p1 = waypoints[i];
    const p2 = waypoints[(i + 1) % n];
    const p3 = waypoints[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      const t = s / SAMPLES_PER_SEGMENT;
      const t2 = t * t;
      const t3 = t2 * t;
      pts.push({
        x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      });
    }
  }
  return pts;
}

/**
 * Build the runtime form of a track: centreline, cumulative distances,
 * total length and a curvature sample used by the AI braking logic.
 * @param {object} def raw track definition
 */
export function buildTrack(def) {
  const points = smoothLoop(def.waypoints);
  const cum = [0];
  for (let i = 1; i <= points.length; i++) {
    const a = points[i - 1];
    const b = points[i % points.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const totalLength = cum[points.length];
  // Curvature ahead: angle change per metre, sampled every few points.
  const curvature = points.map((_, i) => {
    const a = points[(i - 6 + points.length) % points.length];
    const b = points[(i + 6) % points.length];
    const angA = Math.atan2(points[(i + 1) % points.length].y - a.y, points[(i + 1) % points.length].x - a.x);
    const angB = Math.atan2(b.y - points[(i - 1 + points.length) % points.length].y, b.x - points[(i - 1 + points.length) % points.length].x);
    let d = angB - angA;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  });
  return { ...def, points, cum, totalLength, curvature };
}

/** Centreline point at a distance along the track (wraps around). */
export function pointAtDistance(track, distance) {
  const d = ((distance % track.totalLength) + track.totalLength) % track.totalLength;
  const pts = track.points;
  let lo = 0;
  let hi = track.cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] <= d) lo = mid; else hi = mid;
  }
  const a = pts[lo % pts.length];
  const b = pts[(lo + 1) % pts.length];
  const seg = track.cum[lo + 1] - track.cum[lo] || 1;
  const t = (d - track.cum[lo]) / seg;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, index: lo, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

/** Tangent angle of the centreline at a distance along the track. */
export function angleAtDistance(track, distance) {
  return pointAtDistance(track, distance).angle;
}

/**
 * Nearest centreline sample to a world position. `hint` is the caller's last
 * known index, so the search stays local and cheap (and stable where the
 * track passes near itself). Returns index, lateral distance and along-track
 * distance.
 */
export function nearestOnTrack(track, x, y, hint) {
  const pts = track.points;
  const n = pts.length;
  const start = Number.isInteger(hint) ? hint : 0;
  let best = -1;
  let bestD2 = Infinity;
  // Search a window around the hint; if the hint is stale, fall back to full scan.
  const window = 90;
  for (let k = -window; k <= window; k++) {
    const i = (((start + k) % n) + n) % n;
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  if (bestD2 > 220 * 220) {
    for (let i = 0; i < n; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
  }
  return { index: best, lateral: Math.sqrt(bestD2), along: track.cum[best] };
}

/** Curvature (radians of direction change) a given distance ahead. */
export function curvatureAhead(track, along, aheadMetres) {
  const idx = pointAtDistance(track, along + aheadMetres).index;
  return track.curvature[idx] ?? 0;
}

// ---------------------------------------------------------------------------
// The three circuits
// ---------------------------------------------------------------------------

export const TRACK_DEFS = [
  {
    id: 'ember-ring',
    name: 'EMBER RING',
    tagline: 'Fast oval · one brutal hairpin',
    description: 'Flat-out sweepers, then brake HARD for the hairpin at the east end. Late brakers run wide onto the gravel.',
    width: 96,
    ground: '#3d2b1f',
    groundAlt: '#463322',
    grass: '#4a6b2f',
    asphalt: '#33363d',
    asphaltEdge: '#e8e4d8',
    barrier: '#d8442c',
    barrierAlt: '#f2ede2',
    scenery: [
      { kind: 'grandstand', x: 1150, y: 620, w: 420, h: 90, label: 'EMBER STAND' },
      { kind: 'grandstand', x: 1150, y: 980, w: 420, h: 90, label: 'PIT STAND' },
      { kind: 'tyres', x: 2150, y: 480, n: 3 },
      { kind: 'tyres', x: 2050, y: 1020, n: 3 },
      { kind: 'tree', x: 500, y: 550, n: 6 },
      { kind: 'tree', x: 1500, y: 450, n: 5 },
      { kind: 'tree', x: 900, y: 1150, n: 6 },
      { kind: 'tent', x: 700, y: 800, label: 'PITS' },
      { kind: 'flame', x: 2280, y: 780, label: 'HAIRPIN' },
    ],
    waypoints: [
      [330, 430], [850, 280], [1550, 270], [2050, 330], [2280, 560],
      [2060, 760], [2260, 1020], [1850, 1230], [1050, 1290], [480, 1150], [270, 800],
    ],
  },
  {
    id: 'harbor-switchbacks',
    name: 'HARBOR SWITCHBACKS',
    tagline: 'Tight S-curves · container chicane',
    description: 'A serpentine dockside course. Brake early for every S or the containers eat your lap time. Grip beats power here.',
    width: 88,
    ground: '#2c3540',
    groundAlt: '#323d47',
    grass: '#3c5a44',
    asphalt: '#3a3f47',
    asphaltEdge: '#ffd23e',
    barrier: '#2b7fb8',
    barrierAlt: '#f2ede2',
    scenery: [
      { kind: 'container', x: 1450, y: 500, w: 200, h: 60, color: '#c65a2e' },
      { kind: 'container', x: 1450, y: 580, w: 200, h: 60, color: '#2b7fb8' },
      { kind: 'container', x: 700, y: 1250, w: 220, h: 60, color: '#7a9a3a' },
      { kind: 'container', x: 1750, y: 700, w: 160, h: 60, color: '#c9a227' },
      { kind: 'crane', x: 1850, y: 450, label: 'CRANE 07' },
      { kind: 'crane', x: 550, y: 1000, label: 'CRANE 03' },
      { kind: 'tyres', x: 1150, y: 800, n: 4 },
      { kind: 'tyres', x: 1600, y: 1150, n: 3 },
      { kind: 'tent', x: 950, y: 450, label: 'DOCKS' },
    ],
    waypoints: [
      [330, 330], [850, 360], [1250, 620], [950, 920], [1350, 1120],
      [1850, 950], [2120, 1220], [1700, 1460], [1000, 1420], [520, 1200], [360, 800],
    ],
  },
  {
    id: 'neon-loop',
    name: 'NEON LOOP',
    tagline: 'Long sweepers · bridge crossover',
    description: 'Sweeping high-speed curves under the neon bridge. Carry speed through the sweepers — lifting mid-corner costs a second a lap.',
    width: 92,
    ground: '#1d1b2e',
    groundAlt: '#232038',
    grass: '#27355c',
    asphalt: '#2e2c40',
    asphaltEdge: '#39d0ff',
    barrier: '#ff2e88',
    barrierAlt: '#39d0ff',
    scenery: [
      { kind: 'neon', x: 1150, y: 560, label: 'APEX DRIFT' },
      { kind: 'neon', x: 1150, y: 1000, label: 'NEON LOOP' },
      { kind: 'bridge', x: 1150, y: 780, w: 560, h: 46 },
      { kind: 'grandstand', x: 1150, y: 700, w: 380, h: 60, label: 'NEON STAND' },
      { kind: 'tyres', x: 2050, y: 800, n: 3 },
      { kind: 'tyres', x: 500, y: 800, n: 3 },
      { kind: 'tree', x: 900, y: 500, n: 5 },
      { kind: 'tree', x: 1600, y: 1100, n: 5 },
      { kind: 'tent', x: 1150, y: 1150, label: 'PADDOCK' },
    ],
    waypoints: [
      [600, 330], [1250, 260], [1850, 320], [2180, 620], [2080, 1050],
      [1550, 1330], [850, 1340], [420, 1080], [360, 650],
    ],
  },
];

export const TRACKS = TRACK_DEFS.map(buildTrack);
