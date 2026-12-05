// The Einstein solid, closed form. Pure: no DOM. Temperatures t are kT in units of the level spacing epsilon.

export const THREE_R = 24.94;   // J/(mol K): 3R, the classical (Dulong-Petit) molar heat capacity

// Mean energy of one oscillator above its zero point, in epsilon: 1 / (e^(1/t) - 1).
export function meanEnergy(t) {
  if (!(t > 0)) return 0;
  return 1 / Math.expm1(1 / t);
}

// Heat capacity of one oscillator in units of k: x^2 e^x / (e^x - 1)^2 with x = 1/t.
// Written with e^(-x) so a large x underflows to 0 instead of overflowing to Infinity / Infinity.
export function heatCapacity(t) {
  if (!(t > 0)) return 0;
  const x = 1 / t;
  const q = Math.exp(-x);
  const d = -Math.expm1(-x);   // 1 - e^(-x), accurate for small x
  return x * x * q / (d * d);
}

// Probability that one oscillator is in level n: (1 - e^(-x)) e^(-n x).
export function levelProb(n, t) {
  if (!(t > 0)) return n === 0 ? 1 : 0;
  const x = 1 / t;
  return -Math.expm1(-x) * Math.exp(-n * x);
}

// Molar heat capacity in J/(mol K) at temperature T (kelvin) for Einstein temperature theta (kelvin).
export function molarC(T, theta) {
  return THREE_R * heatCapacity(T / theta);
}

// Root-mean-square gap between measured and model C. points: [[T, C], ...].
export function rmsMiss(points, theta) {
  if (!points.length) return 0;
  let s = 0;
  for (const [T, C] of points) {
    const d = C - molarC(T, theta);
    s += d * d;
  }
  return Math.sqrt(s / points.length);
}

// Smallest rmsMiss over the slider grid min, min + step, ... <= max.
export function bestMiss(points, min, max, step) {
  let best = Infinity;
  for (let i = 0; min + i * step <= max + 1e-9; i++) {
    best = Math.min(best, rmsMiss(points, min + i * step));
  }
  return best;
}

// A fit counts as "closest this model gets" when its miss is within 2 times the best miss the slider can reach (instructor decision, 2026-12-04: at 1.1
// lead lit at one slider step only).
export const GOOD_FIT_SHARE = 2;

// The one rule: a miss is good when it is within GOOD_FIT_SHARE (2) times the best miss. (Stage 3 caches the best per material and uses this directly.)
export function isGoodMiss(miss, best) {
  return miss <= GOOD_FIT_SHARE * best;
}

export function isGoodFit(points, theta, min, max, step) {
  return isGoodMiss(rmsMiss(points, theta), bestMiss(points, min, max, step));
}

// The point farthest from the curve, by absolute gap in C. null for an empty list (callers draw no ring and write no numbers line).
export function worstPoint(points, theta) {
  if (!points.length) return null;
  let index = 0, gap = -1;
  points.forEach(([T, C], i) => {
    const g = Math.abs(C - molarC(T, theta));
    if (g > gap) { gap = g; index = i; }
  });
  const [T, measured] = points[index];
  return { index, T, measured, model: molarC(T, theta) };
}

// ---- fitting the sampled solid -------------------------------------------------------------------------
export const FIT_LEVELS = 16;   // levels n = 0 .. 15 enter the fit

// Weighted least squares of ln(count) on n, weight = count. The slope is ln r, so r = e^slope and kT = -1/slope. n0 is e^intercept, the
// count the fitted line gives at level 0 (the line is n0 r^n; divide by accSweeps x 400 for a fraction of the atoms).
// counts[n] = oscillator-sweeps seen at level n; accSweeps = sampled sweeps so far; need = the sampled sweeps this measurement needs (the snapshot's `need`).
export function fitRatio(counts, accSweeps, need) {
  if (!(accSweeps >= need)) return { ready: false };
  let w = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, levels = 0;
  for (let n = 0; n < FIT_LEVELS && n < counts.length; n++) {
    const c = counts[n];
    if (!(c > 0)) continue;
    const y = Math.log(c);
    w += c; sx += c * n; sy += c * y; sxx += c * n * n; sxy += c * n * y;
    levels++;
  }
  if (levels < 2) return { ready: false };
  const slope = (w * sxy - sx * sy) / (w * sxx - sx * sx);
  if (!(slope < 0)) return { ready: false };
  const intercept = (sy - slope * sx) / w;
  return { ready: true, r: Math.exp(slope), kT: -1 / slope, n0: Math.exp(intercept) };
}
