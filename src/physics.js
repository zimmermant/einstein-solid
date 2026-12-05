import { levelProb, meanEnergy, heatCapacity, rmsMiss, bestMiss, isGoodMiss, worstPoint, fitRatio } from './einstein.js';
import { SOLID_N } from './solid.js';
import { pairCapacities, PAIR_MIN_GAP } from './points.js';
import { fmtFixed } from './format.js';
import { unitText, fieldByKey } from './fields.js';
import { MATERIALS } from './data.js';

// The physics shown by stage 2 (one oscillator): pure functions of the stored inputs, no DOM. The closed forms are in
// einstein.js; this file turns the state into what the page shows. The slider rules (clamp, round, snap, keyboard jump)
// are not here: they come from the FIELDS table in fields.js. `derive` is the one place where everything that is shown
// but not stored is computed.
export const LADDER_LEVELS = 9;     // the ladder shows n = 0 .. 8
export const MEAN_DP = 3;           // decimals printed for the average energy <E>, in epsilon (precision script: see lab_notebook.md)
export const CAP_DP = 3;            // decimals printed for the heat capacity C, in k
export const PAIR_GAP_TEXT = unitText(fmtFixed(PAIR_MIN_GAP, 2), 'ε');   // the least gap in kT between two points that make a heat capacity, as the page says it ("0.15 ε"): always from PAIR_MIN_GAP
export const PERCENT_DP = 1;        // decimals printed for a level's chance, in percent
export const MOLAR_DP = 2;          // decimals printed for a molar heat capacity and for the fit's typical miss, in J/(mol K)
export const MOLAR_UNIT = 'J/(mol·K)';   // the unit of every molar heat capacity of stage 3
// The kT and energy axes of the energy plots of stages 1 and 2 (the one place they are set): 0 to 5 epsilon on both, so a point reads the same on either stage.
export const AXIS_KT_MAX = 5;
export const AXIS_E_MAX = 5;
export const SHARE_BINS = 13;       // the histogram shows n = 0 .. 12 units held
export const SHARE_REFRESH_SWEEPS = 10;   // once the fit is ready, the figure's numbers (panel, readout, ring) follow it every this many sampled sweeps, not every frame
// Sweeps until the first fit of THIS measurement: its burn-in, then the sampled sweeps a fit needs (both from the snapshot: they grow with u).
export const shareNeedSweeps = (snapshot) => snapshot.burn + snapshot.need;
export const PERCENT_FLOOR = 0.05;  // a chance below this many percent prints as the label below (it would round to 0.0)
const PERCENT_FLOOR_LABEL = '0.1';

// A chance (0 to 1) as printed on the ladder: "63.2 %", or "< 0.1 %" when it is under 0.05 %.
export function percentText(p) {
  const pct = 100 * p;
  if (pct < PERCENT_FLOOR) return `< ${unitText(PERCENT_FLOOR_LABEL, '%')}`;
  return unitText(fmtFixed(pct, PERCENT_DP), '%');
}

// How well the Einstein curve of one theta fits one material's data: the typical (root-mean-square) miss in J/(mol K), whether
// that is a good fit (within GOOD_FIT_SHARE = 2 times the best any theta on the slider grid min, min + step, ... <= max can reach: the best is not
// shown), and the data point farthest from the curve. points: [[T, C], ...].
// The best miss the slider can reach never changes for a material, so it is scanned once per material key (lazily) and kept.
const physicsBest = new Map();
let physicsScans = 0;
export function physicsBestScans() {
  return physicsScans;
}
function physicsBestMiss(key, points, min, max, step) {
  if (!physicsBest.has(key)) {
    physicsScans++;
    physicsBest.set(key, bestMiss(points, min, max, step));
  }
  return physicsBest.get(key);
}

export function fitOf(points, theta, min, max, step, key = null) {
  const miss = rmsMiss(points, theta);
  const best = key === null ? bestMiss(points, min, max, step) : physicsBestMiss(key, points, min, max, step);
  return { miss, good: isGoodMiss(miss, best), worst: worstPoint(points, theta) };
}

// Stage 3's values: the selected material s.mat and ITS OWN theta (the field th<key>); nothing for the other materials, so a
// slider tick does the work for one material only. A state without a known material gives {}.
function physicsFit(s) {
  const m = MATERIALS.find(x => x.key === s.mat);
  if (!m) return {};
  const f = fieldByKey(`th${m.key}`);
  return { theta: s[f.key], ...fitOf(m.points, s[f.key], f.min, f.max, f.step, m.key), source: m.source, pressure: m.pressure, matName: m.name };
}

// Everything that is derived from the stored inputs, never stored. s.t is kT in epsilon.
//   ground  chance (0 to 1) that the oscillator is in its lowest level
//   meanE   average energy above the zero point, in epsilon
//   C       heat capacity in k
//   levels  chance of each level n = 0 .. 8
// and, when the state names a material (stage 3), for that material and its own theta:
//   theta   its Einstein temperature, K          miss    typical miss of the curve, J/(mol K)
//   good    the fit is within 2 times the best   worst   { index, T, measured, model } of the point the curve misses most
//   source  where its data come from             pressure  true when its data are constant-pressure values   matName  its name
// and, when `extra.snapshot` (a snapshot of the shared solid, stage 1: it needs its `occ`) is given, shareDerive's values (below) and `points`.
export function derive(s, extra) {
  const levels = Array.from({ length: LADDER_LEVELS }, (_, n) => levelProb(n, s.t));
  const share = extra && extra.snapshot && extra.snapshot.occ ? { ...shareDerive(extra.snapshot, extra.points), points: (extra.points || []).map(p => ({ u: p.u, kT: p.kT })) } : {};
  return { ground: levels[0], meanE: meanEnergy(s.t), C: heatCapacity(s.t), levels, ...physicsFit(s), ...share };
}

// Stage 1 (share the energy), from a snapshot of the solid and the recorded points. The only place a temperature comes from: the fit of the
// sampled histogram (fitRatio); nothing here turns the energy per atom into a temperature by a formula.
//   fit           fitRatio of the sampled counts: { ready: false } or { ready, r, kT, n0 }
//   fractionsNow  the share of the 400 atoms holding n units now, n = 0 .. 12
//   fractionsAvg  the same averaged over the sampled sweeps (zeros before the first sampled sweep)
//   progress      sweeps so far, at most progressMax (burn-in plus sampled sweeps needed at this u)
//   pairs, skipped  the heat capacities made from the points, and the u of the points passed over (too close in kT to a neighbour)
// Cheap: the figure calls it every frame.
export function shareDerive(snapshot, points = []) {
  const now = new Array(SHARE_BINS).fill(0);
  for (let i = 0; i < SOLID_N; i++) if (snapshot.occ[i] < SHARE_BINS) now[snapshot.occ[i]]++;
  const seen = snapshot.accSweeps * SOLID_N;
  const { pairs, skipped } = pairCapacities(points);
  return {
    fit: fitRatio(snapshot.counts, snapshot.accSweeps, snapshot.need),
    fractionsNow: now.map(c => c / SOLID_N),
    fractionsAvg: Array.from({ length: SHARE_BINS }, (_, n) => (seen > 0 ? (snapshot.counts[n] || 0) / seen : 0)),
    progress: Math.min(snapshot.sweeps, shareNeedSweeps(snapshot)),
    progressMax: shareNeedSweeps(snapshot),
    pairs, skipped
  };
}
