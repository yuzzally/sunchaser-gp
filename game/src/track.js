// The circuit: a closed centreline smoothed from the control points, with the
// helpers every other module needs — where a car is along the lap, where the
// racing line goes next, and whether a point is on the asphalt or out in the gravel.
// Nothing here draws or reads input; it is pure geometry over the sampled line.
import {
  CHECKPOINT_FRACTIONS, NITRO_PAD_DISTANCES, TRACK_HALF_WIDTH,
  TRACK_POINTS, TRACK_SAMPLES_PER_SEGMENT,
} from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createTrack() {
  const points = TRACK_POINTS;
  const count = points.length;
  const samples = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let j = 0; j < TRACK_SAMPLES_PER_SEGMENT; j += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, j / TRACK_SAMPLES_PER_SEGMENT));
    }
  }
  const n = samples.length;
  const dist = new Float64Array(n + 1);
  for (let i = 0; i < n; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    dist[i + 1] = dist[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const length = dist[n];
  const tangent = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    tangent[i] = Math.atan2(b.y - a.y, b.x - a.x);
  }
  const checkpoints = CHECKPOINT_FRACTIONS.map((f) => f * length);
  // The hairpin is control point 10 (the tight apex at the top of the circuit);
  // its sample index is where the drift screenshot stages its slide.
  const hairpinIndex = 10 * TRACK_SAMPLES_PER_SEGMENT;
  const start = { x: samples[0].x, y: samples[0].y, angle: tangent[0] };
  const track = {
    samples, dist, tangent, length, n, halfWidth: TRACK_HALF_WIDTH,
    checkpoints, hairpinIndex, hairpinDist: dist[hairpinIndex],
    nitroPads: NITRO_PAD_DISTANCES.map((d) => ({ dist: d, x: 0, y: 0, angle: 0 })),
    start,
  };
  for (const pad of track.nitroPads) {
    const at = pointAtDist(track, pad.dist);
    pad.x = at.x;
    pad.y = at.y;
    pad.angle = at.angle;
  }
  return track;
}

/** Centreline point (with heading) at a distance along the lap, wrapped. */
export function pointAtDist(track, d) {
  const wrapped = ((d % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.dist[mid + 1] < wrapped) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, track.n - 1);
  const a = track.samples[i];
  const b = track.samples[(i + 1) % track.n];
  const span = Math.max(1e-6, track.dist[i + 1] - track.dist[i]);
  const t = Math.min(1, Math.max(0, (wrapped - track.dist[i]) / span));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: track.tangent[i], index: i };
}

/**
 * The nearest centreline sample to (x, y), searching a window around the hint
 * index (a car moves only a little per step) and falling back to a coarse global
 * search when the hint is stale. Returns the sample index, the distance to the
 * centreline, and the signed distance along the lap between two samples.
 */
export function nearestSample(track, x, y, hint) {
  const n = track.n;
  let best = hint | 0;
  let bestD2 = Infinity;
  const search = (i) => {
    const s = track.samples[((i % n) + n) % n];
    const dx = s.x - x;
    const dy = s.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = ((i % n) + n) % n; }
  };
  for (let k = -90; k <= 90; k += 1) search(hint + k);
  if (bestD2 > (track.halfWidth + 220) * (track.halfWidth + 220)) {
    for (let i = 0; i < n; i += 20) search(i);
    for (let k = -20; k <= 20; k += 1) search(best + k);
  }
  return { index: best, dist: Math.sqrt(bestD2) };
}

/** Signed lap distance from sample `from` to sample `to` (short way around the loop). */
export function sampleDeltaDist(track, from, to) {
  let d = track.dist[to] - track.dist[from];
  const half = track.length / 2;
  if (d > half) d -= track.length;
  if (d < -half) d += track.length;
  return d;
}

/** True when (x, y) is off the asphalt (out in the gravel). */
export function isOffTrack(track, x, y, hint) {
  return nearestSample(track, x, y, hint).dist > track.halfWidth;
}
