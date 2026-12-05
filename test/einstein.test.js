import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE_R, meanEnergy, heatCapacity, levelProb, molarC, rmsMiss, bestMiss, isGoodFit, worstPoint, FIT_LEVELS, fitRatio } from '../src/einstein.js';
import { createRng, createSolid, settleSweeps } from '../src/solid.js';

const close = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b} (tol ${tol})`);
const synth = theta => [50, 100, 200, 300, 500, 800].map(T => [T, molarC(T, theta)]);

test('hand-computed reference values at kT = 1 and 0.05', () => {
  assert.equal(THREE_R, 24.94);
  close(meanEnergy(1), 0.5819767, 1e-6);
  close(heatCapacity(1), 0.9206735, 1e-6);
  close(levelProb(0, 1), 0.6321206, 1e-6);
  close(heatCapacity(0.05), 8.245e-7, 1e-9);
});

test('t <= 0 gives zero, except the ground level probability which is 1', () => {
  assert.equal(heatCapacity(0), 0); assert.equal(meanEnergy(0), 0); assert.equal(levelProb(0, 0), 1);
  assert.equal(heatCapacity(-1), 0); assert.equal(meanEnergy(-1), 0);
  assert.equal(levelProb(3, 0), 0); assert.equal(levelProb(0, -2), 1);
});

test('classical limit: C -> k, and <E> runs parallel to kT, half a unit below', () => {
  close(heatCapacity(1000), 1, 1e-6);
  close(meanEnergy(1000), 1000 - 0.5, 1e-3);
});

test('molarC: 3R times heatCapacity(T/theta); finite at tiny T/theta; zero at T = 0', () => {
  close(molarC(300, 300), 22.9616, 1e-3);
  assert.ok(Number.isFinite(molarC(15, 2000))); assert.equal(molarC(0, 500), 0);
});

test('level probabilities sum to 1 over n = 0..200 at t = 0.05, 1, 4', () => {
  for (const t of [0.05, 1, 4]) {
    let s = 0;
    for (let n = 0; n <= 200; n++) s += levelProb(n, t);
    close(s, 1, 1e-9);
  }
});

test('heatCapacity equals the centred difference of meanEnergy at t = 0.3, 1, 3', () => {
  const h = 1e-4;
  for (const t of [0.3, 1, 3]) close(heatCapacity(t), (meanEnergy(t + h) - meanEnergy(t - h)) / (2 * h), 1e-5);
});

test('no overflow or NaN for very large theta/T', () => {
  for (const t of [1e-3, 1e-6, 1e-12]) {
    assert.ok(Number.isFinite(heatCapacity(t)) && Number.isFinite(meanEnergy(t)) && Number.isFinite(levelProb(5, t)));
  }
});

test('rmsMiss and bestMiss vanish for data generated at theta 700', () => {
  const pts = synth(700);
  assert.ok(rmsMiss(pts, 700) < 1e-9);
  assert.ok(bestMiss(pts, 40, 2000, 5) < 1e-9);
  assert.ok(rmsMiss(pts, 400) > 0.5);
});

test('isGoodFit: true at 700, false at 400', () => {
  const pts = synth(700);
  assert.equal(isGoodFit(pts, 700, 40, 2000, 5), true);
  assert.equal(isGoodFit(pts, 400, 40, 2000, 5), false);
});

test('worstPoint returns the index of the largest |measured - model|', () => {
  const pts = synth(700);
  pts[3] = [pts[3][0], pts[3][1] + 2];
  const w = worstPoint(pts, 700);
  assert.equal(w.index, 3);
  assert.equal(w.T, 300);
  close(w.measured, pts[3][1], 1e-12);
  close(w.model, molarC(300, 700), 1e-12);
});

test('worstPoint of an empty list is null (no throw); a single point is its own worst point', () => {
  assert.equal(worstPoint([], 300), null);
  assert.equal(worstPoint([], 0), null);
  const w = worstPoint([[100, 5]], 300);
  assert.equal(w.index, 0);
  assert.equal(w.T, 100);
});

test('fitRatio on exact geometric counts recovers r = 0.5 and kT = 1/ln 2', () => {
  assert.equal(FIT_LEVELS, 16);
  const counts = [];
  for (let n = 0; n < 16; n++) counts[n] = Math.round(1e6 * 0.5 ** (n + 1));
  const f = fitRatio(counts, 50, 30);
  assert.ok(f.ready);
  close(f.r, 0.5, 1e-3); close(f.kT, 1.4427, 1e-2);
});

test('fitRatio is not ready: one level, rising slope, too few sweeps', () => {
  assert.deepEqual(fitRatio([400], 50, 30), { ready: false });
  assert.deepEqual(fitRatio([10, 20, 40], 50, 30), { ready: false });
  assert.deepEqual(fitRatio([200, 100, 50], 29, 30), { ready: false });
  assert.equal(fitRatio([200, 100, 50], 30, 30).ready, true);
});

test('fitRatio ignores empty levels and levels at or above FIT_LEVELS', () => {
  const counts = [800, 400, 0, 100, 50];
  assert.ok(fitRatio(counts, 50, 30).ready);
  const big = []; for (let n = 0; n < 20; n++) big[n] = n < 16 ? 1000 * 0.5 ** n : 1e9;
  close(fitRatio(big, 50, 30).r, 0.5, 1e-3);
});

test('the sampled solid reproduces the exact kT at eight energies (within 2 %)', () => {
  for (const [u, exact] of [[0.05, 0.3285], [0.1, 0.4170], [0.25, 0.6213], [0.5, 0.9102], [1, 1.4427], [2, 2.4663], [3, 3.4761], [4, 4.4814]]) {
    const s = createSolid(createRng(12345)); s.setTotal(Math.round(u * 400)); s.step(400 * (settleSweeps(u) + 300));      // the burn-in of this u, then 300 sampled sweeps
    const snap = s.snapshot(); const f = fitRatio(snap.counts, snap.accSweeps, snap.need);
    assert.ok(f.ready); assert.ok(Math.abs(f.kT / exact - 1) < 0.02, `${u}: ${f.kT}`);
  }
});
