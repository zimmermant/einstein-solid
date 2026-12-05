import test from 'node:test';
import assert from 'node:assert/strict';
import { MEAN_DP, CAP_DP, PERCENT_DP, LADDER_LEVELS, derive, percentText, fitOf, physicsBestScans, MOLAR_DP, MOLAR_UNIT } from '../src/physics.js';
import { MATERIALS } from '../src/data.js';
import { FIELDS } from '../src/fields.js';
import { DEFAULTS } from '../src/state.js';
import { molarC, rmsMiss, worstPoint, bestMiss, isGoodFit, GOOD_FIT_SHARE } from '../src/einstein.js';
import { nb } from './nb.js';

// Hand-derived values (worked on paper, with x = ε/kT): ground = 1 − e^(−x), <E> = 1/(e^x − 1), C = x² e^x / (e^x − 1)².
// kT = 1 ε: x = 1, e = 2.71828: ground 0.63212, <E> = 1/1.71828 = 0.58198, C = 2.71828/2.95249 = 0.92067.
// kT = 4 ε: x = 0.25: ground 0.22120; <E> = 1/x − 1/2 + x/12 − x³/720 = 3.52081; C = 1 − x²/12 + x⁴/240 = 0.99481.
// kT = 0.05 ε: x = 20: e^(−20) = 2.06e-9: ground = 1 − 2.06e-9, <E> = 2.06e-9, C = 400 × 2.06e-9 = 8.25e-7.
const near = (a, b, tol = 5e-6) => Math.abs(a - b) < tol;

test('derive at kT = 1 ε: ground 63.2 %, <E> 0.582 ε, C 0.921 k', () => {
  const d = derive({ t: 1 });
  assert.deepEqual(Object.keys(d).sort(), ['C', 'ground', 'levels', 'meanE']);
  assert.ok(near(d.ground, 0.63212) && near(d.meanE, 0.58198) && near(d.C, 0.92067));
  assert.equal(d.levels.length, LADDER_LEVELS);
  assert.equal(d.levels[0], d.ground);
  assert.ok(near(d.levels[1], 0.63212 * Math.exp(-1)), 'each step up multiplies by e^(−ε/kT) = 0.368');
});

test('derive at kT = 4 ε (hot): ground 22.1 %, <E> 3.521 ε, C 0.995 k, nearly classical', () => {
  const d = derive({ t: 4 });
  assert.ok(near(d.ground, 0.22120, 5e-5) && near(d.meanE, 3.52081, 5e-5) && near(d.C, 0.99481, 5e-5));
});

test('derive at kT = 0.05 ε (cold): everything in the ground level, no overflow, no NaN', () => {
  const d = derive({ t: 0.05 });
  assert.ok(near(d.ground, 1, 1e-8) && near(d.meanE, 2.06e-9, 1e-10) && near(d.C, 8.25e-7, 1e-8));
  for (const v of [d.ground, d.meanE, d.C, ...d.levels]) assert.ok(Number.isFinite(v) && v >= 0);
});

test('derive: the chances of all levels sum to 1 minus the tail; extra is optional and ignored', () => {
  const d = derive({ t: 2 });
  assert.ok(d.levels.reduce((a, b) => a + b, 0) <= 1);
  assert.deepEqual(derive({ t: 2 }, { snapshot: {}, points: [] }), d);
});

test('decimals: <E> and C print 3 decimals (precision script), chances 1 decimal', () => {
  assert.equal(MEAN_DP, 3);
  assert.equal(CAP_DP, 3);
  assert.equal(PERCENT_DP, 1);
});

test('percentText: one decimal with the percent unit; under 0.05 % prints "< 0.1 %"', () => {
  assert.equal(percentText(0.63212), nb('63.2~%'));
  assert.equal(percentText(1), nb('100.0~%'));
  assert.equal(percentText(0.0006), nb('0.1~%'), '0.06 % rounds to 0.1 %');
  assert.equal(percentText(0.0005), nb('0.1~%'), '0.05 % is the first that prints as a number');
  assert.equal(percentText(0.00049), nb('< 0.1~%'));
  assert.equal(percentText(0), nb('< 0.1~%'));
});

// ---- stage 3: the fit of the selected material ---------------------------------------------------

const s3 = (mat, th) => ({ ...DEFAULTS, stage: '3', mat, [`th${mat}`]: th });

test('derive adds the fit of the SELECTED material from its own theta field only', () => {
  const base = Object.keys(derive({ t: 1 })).sort();
  for (const m of MATERIALS) {
    const s = { ...s3(m.key, 300), thd: 111, tha: 222, thc: 333, thp: 444, [`th${m.key}`]: 300 };
    const d = derive(s);
    assert.deepEqual(Object.keys(d).sort(), [...base, 'good', 'matName', 'miss', 'pressure', 'source', 'theta', 'worst'].sort(), m.key);
    assert.equal(d.theta, 300, `${m.key}: its own theta, not another material's`);
    assert.equal(d.miss, rmsMiss(m.points, 300));
    assert.deepEqual(d.worst, worstPoint(m.points, 300));
    assert.equal(d.source, m.source);
    assert.equal(d.matName, m.name);
    assert.equal(d.pressure, m.pressure);
  }
});

test('derive without a material (the stage 2 tests\' states) adds nothing; the stage 2 values do not change with the material', () => {
  assert.equal('miss' in derive({ t: 1 }), false);
  const a = derive({ ...s3('c', 500), t: 2 }), b = derive({ ...s3('p', 500), t: 2 });
  for (const k of ['ground', 'meanE', 'C', 'levels']) assert.deepEqual(a[k], b[k], k);
});

test('good fit: within 2 times the best the slider can reach, on the slider grid 40 to 2000 in steps of 5; the window spans at least 5 slider steps and contains the best theta, for every material', () => {
  assert.equal(GOOD_FIT_SHARE, 2);
  for (const m of MATERIALS) {
    const f = FIELDS.find(g => g.key === `th${m.key}`);
    assert.deepEqual([f.min, f.max, f.step], [40, 2000, 5]);
    const best = bestMiss(m.points, 40, 2000, 5);
    let bestTheta = 40;
    for (let t = 40; t <= 2000; t += 5) if (rmsMiss(m.points, t) < rmsMiss(m.points, bestTheta)) bestTheta = t;
    assert.equal(derive(s3(m.key, bestTheta)).good, true, `${m.name} at its best theta ${bestTheta}`);
    assert.ok(Math.abs(derive(s3(m.key, bestTheta)).miss - best) < 1e-12);
    assert.equal(derive(s3(m.key, bestTheta === 2000 ? 40 : 2000)).good, false, `${m.name} far from the best`);
    assert.equal(derive(s3(m.key, 40)).good, false, `${m.name} at 40 K`);
    let steps = 0;
    for (let t = 40; t <= 2000; t += 5) if (derive(s3(m.key, t)).good) steps++;
    assert.ok(steps >= 5, `${m.name}: the window holds only ${steps} slider steps`);
  }
});

test('hand-checked: copper at 225 K is good (miss 0.547), at 240 K too (0.898 = 1.64 x 0.547), at 250 K it is not (2.27 x)', () => {
  const near = (a, b, tol = 5e-3) => Math.abs(a - b) < tol;
  const c225 = derive(s3('c', 225)), c240 = derive(s3('c', 240)), c250 = derive(s3('c', 250));
  assert.ok(near(c225.miss, 0.547) && c225.good);
  assert.ok(near(c240.miss, 0.898) && c240.good);
  assert.ok(!c250.good);
  assert.equal(c240.worst.T, 40, 'copper at 240 K misses most at the 40 K point (model 2.24, measured 3.81)');
});

test('the 2 times edge, copper: 215 K is 1.20 x the best miss (good), 245 K and 250 K are about 1.9 x and 2.27 x (the first good, the second not), 200 K is 2.22 x (not good)', () => {
  const best = derive(s3('c', 225)).miss;
  const at = (th) => derive(s3('c', th));
  assert.ok(Math.abs(at(215).miss / best - 1.20) < 0.01 && at(215).good);
  assert.ok(at(245).miss / best < 2 && at(245).good);
  assert.ok(Math.abs(at(250).miss / best - 2.27) < 0.01 && !at(250).good);
  assert.ok(Math.abs(at(200).miss / best - 2.22) < 0.01 && !at(200).good);
});

// A synthetic material: the Einstein curve for theta 700, with +-0.4 on alternate points.
const SYN = [50, 100, 200, 300, 500, 800].map((T, i) => [T, molarC(T, 700) + (i % 2 ? 0.4 : -0.4)]);
test('fitOf on a synthetic solid: good at 700 and 705 (within 2 times the best), not at 400 or 1000', () => {
  assert.equal(fitOf(SYN, 700, 40, 2000, 5).good, true);
  assert.equal(fitOf(SYN, 705, 40, 2000, 5).good, true);
  assert.equal(fitOf(SYN, 400, 40, 2000, 5).good, false);
  assert.equal(fitOf(SYN, 1000, 40, 2000, 5).good, false);
  const f = fitOf(SYN, 400, 40, 2000, 5);
  assert.equal(f.miss, rmsMiss(SYN, 400));
  assert.deepEqual(f.worst, worstPoint(SYN, 400));
});

test('fitOf with no data points: no worst point (null), a zero miss, no throw', () => {
  const f = fitOf([], 700, 40, 2000, 5);
  assert.equal(f.worst, null);
  assert.equal(f.miss, 0);
});

test('the unit of a molar heat capacity and its decimals', () => {
  assert.equal(MOLAR_UNIT, 'J/(mol·K)');
  assert.equal(MOLAR_DP, 2);
});

test('good from the cached best equals isGoodFit for every material over a theta grid', () => {
  let goods = 0;
  for (const m of MATERIALS) for (let th = 40; th <= 2000; th += 25) {
    const want = isGoodFit(m.points, th, 40, 2000, 5);
    assert.equal(derive(s3(m.key, th)).good, want, `${m.key} ${th}`);
    if (want) goods++;
  }
  assert.ok(goods > 0);
});

test('the best miss is scanned once per material: later derive calls do not rescan', () => {
  for (const m of MATERIALS) derive(s3(m.key, 300));
  const n = physicsBestScans();
  assert.ok(n >= MATERIALS.length && n <= MATERIALS.length);
  for (const m of MATERIALS) for (let th = 40; th <= 2000; th += 100) derive(s3(m.key, th));
  assert.equal(physicsBestScans(), n);
});

// ---- stage 1: what derive adds for a snapshot of the shared solid ---------------------------------------
import { shareDerive, SHARE_BINS, shareNeedSweeps } from '../src/physics.js';
import { settled } from './share.js';
import { fitRatio } from '../src/einstein.js';

test('derive without a snapshot has no stage 1 keys (stage 2 and 3 states are unchanged); with one it adds fit, fractions, progress, pairs, skipped and points', () => {
  assert.ok(!('fit' in derive({ t: 1 })));
  const snap = settled(3, 70, 1);
  const d = derive({ t: 1, e: 1 }, { snapshot: snap, points: [{ u: 1, kT: 1.4 }] });
  for (const k of ['fit', 'fractionsNow', 'fractionsAvg', 'progress', 'pairs', 'skipped', 'points']) assert.ok(k in d, k);
  assert.equal(d.fractionsNow.length, 13);
  assert.equal(d.fractionsAvg.length, 13);
  assert.equal(SHARE_BINS, 13);
  assert.equal(shareNeedSweeps(snap), 60);
  assert.equal(d.progressMax, 60);
  assert.deepEqual(d.points, [{ u: 1, kT: 1.4 }]);
  assert.equal(d.ground, derive({ t: 1 }).ground, 'stage 2 values are still there');
});

test('fractionsNow counts the atoms at each level out of 400; fractionsAvg is the running histogram over the sampled sweeps; both sum to about 1', () => {
  const snap = settled(3, 70, 1);
  const d = shareDerive(snap, []);
  const now = Array.from({ length: 13 }, (_, n) => Array.from(snap.occ).filter(v => v === n).length / 400);
  assert.deepEqual(d.fractionsNow, now);
  d.fractionsAvg.forEach((f, n) => assert.equal(f, snap.counts[n] / (snap.accSweeps * 400)));
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  assert.ok(sum(d.fractionsNow) > 0.99 && sum(d.fractionsNow) <= 1 + 1e-12);
  assert.ok(sum(d.fractionsAvg) > 0.99 && sum(d.fractionsAvg) <= 1 + 1e-12);
});

test('progress is the sweeps so far, capped at 60 at u = 1; the fit is exactly fitRatio of the sampled counts; nothing is ready before 60 sweeps', () => {
  for (const [sweeps, progress] of [[0, 0], [10, 10], [59, 59], [60, 60], [200, 60]]) {
    const snap = settled(3, sweeps, 1);
    const d = shareDerive(snap, []);
    assert.equal(d.progress, progress, `${sweeps} sweeps`);
    assert.deepEqual(d.fit, fitRatio(snap.counts, snap.accSweeps, snap.need));
    assert.equal(d.fit.ready, sweeps >= 60, `${sweeps} sweeps`);
  }
  assert.deepEqual(shareDerive(settled(3, 0, 1), []).fractionsAvg, Array(13).fill(0), 'no sampled sweeps: no average, and no division by zero');
});

test('progress and readiness follow the measurement\'s own wait: at u = 2 the bar runs to 136 and the fit is ready at 136 sweeps, at u = 4 to 376', () => {
  for (const [u, total] of [[0.05, 60], [1, 60], [2, 136], [3, 240], [4, 376]]) {
    for (const [sweeps, ready] of [[total - 1, false], [total, true]]) {
      const snap = settled(3, sweeps, u);
      const d = shareDerive(snap, []);
      assert.equal(d.progressMax, total, `u = ${u}`);
      assert.equal(shareNeedSweeps(snap), total);
      assert.equal(d.progress, sweeps, `u = ${u}, ${sweeps} sweeps`);
      assert.equal(d.fit.ready, ready, `u = ${u}, ${sweeps} sweeps`);
    }
    assert.equal(shareDerive(settled(3, total + 50, u), []).progress, total, 'capped at the total');
  }
});

test('the settled fit gives r and kT by the page\'s own rule: kT = -1 / ln r (no theory used), near the known 1/ln 2 at one unit per atom', () => {
  const d = shareDerive(settled(3, 200, 1), []);
  assert.equal(d.fit.ready, true);
  assert.ok(Math.abs(d.fit.kT + 1 / Math.log(d.fit.r)) < 1e-12);
  assert.ok(Math.abs(d.fit.r - 0.5) < 0.04, `r = ${d.fit.r}`);
  assert.ok(Math.abs(d.fit.kT - 1 / Math.log(2)) < 0.25, `kT = ${d.fit.kT}`);
});

test('the fit also carries the height of its line at level 0 (n0), so the figure can draw it', () => {
  const snap = settled(3, 200, 1);
  const f = shareDerive(snap, []).fit;
  const frac0 = f.n0 / (snap.accSweeps * 400);
  assert.ok(Math.abs(frac0 - 0.5) < 0.05, `${frac0}`);
});

test('pairs and skipped come from the points: two points too close in kT give no pair and the later one is skipped', () => {
  const snap = settled(3, 70, 1);
  const d = shareDerive(snap, [{ u: 0.05, kT: 0.3 }, { u: 0.1, kT: 0.35 }]);
  assert.deepEqual(d.pairs, []);
  assert.deepEqual(d.skipped, [0.1]);
});
