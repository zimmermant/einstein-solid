import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng, createSolid, SOLID_N, SETTLE_BASE, settleSweeps } from '../src/solid.js';
import { fitRatio } from '../src/einstein.js';

const sum = a => a.reduce((s, v) => s + v, 0);

test('constants', () => {
  assert.equal(SOLID_N, 400); assert.equal(SETTLE_BASE, 30);
});

test('rng is deterministic, in [0, 1), and differs by seed', () => {
  const a = createRng(7), b = createRng(7), c = createRng(8);
  const xs = [], ys = [], zs = [];
  for (let i = 0; i < 100; i++) { xs.push(a()); ys.push(b()); zs.push(c()); }
  assert.deepEqual(xs, ys); assert.notDeepEqual(xs, zs);
  assert.ok(xs.every(x => x >= 0 && x < 1));
});

test('same seed, same calls -> identical snapshot; different seed -> different occ', () => {
  const run = seed => { const s = createSolid(createRng(seed)); s.setTotal(300); s.step(400 * 40); return s.snapshot(); };
  assert.deepEqual(run(1), run(1));
  assert.notDeepEqual(Array.from(run(1).occ), Array.from(run(2).occ));
});

test('total is conserved by step(); occ never negative', () => {
  const s = createSolid(createRng(3)); s.setTotal(123);
  for (let i = 0; i < 20; i++) {
    s.step(137);
    const { occ, total } = s.snapshot();
    assert.equal(total, 123); assert.equal(sum(occ), 123); assert.ok(occ.every(v => v >= 0));
  }
});

test('snapshot occ is a copy', () => {
  const s = createSolid(createRng(3)); s.setTotal(50);
  const snap = s.snapshot(); snap.occ[0] = 999;
  assert.notEqual(s.snapshot().occ[0], 999);
  assert.ok(snap.occ instanceof Int32Array); assert.equal(snap.occ.length, 400);
});

test('burn-in: no sampling until sweep 31', () => {
  const s = createSolid(createRng(4)); s.setTotal(400);
  assert.equal(s.snapshot().sweeps, 0); assert.equal(s.snapshot().accSweeps, 0);
  s.step(400 * 30);
  assert.equal(s.snapshot().sweeps, 30); assert.equal(s.snapshot().accSweeps, 0);
  assert.equal(sum(s.snapshot().counts), 0);
  s.step(400);
  assert.equal(s.snapshot().sweeps, 31); assert.equal(s.snapshot().accSweeps, 1);
});

test('burn-in counts partial sweeps across calls', () => {
  const s = createSolid(createRng(4)); s.setTotal(400);
  s.step(400 * 30 + 399);
  assert.equal(s.snapshot().accSweeps, 0);
  s.step(1);
  assert.equal(s.snapshot().accSweeps, 1);
});

test('step(400*5) in one call adds five DIFFERENT histograms', () => {
  const s = createSolid(createRng(5)); s.setTotal(400); s.step(400 * 30);
  s.step(400 * 5);
  const snap = s.snapshot();
  assert.equal(snap.accSweeps, 5); assert.equal(sum(snap.counts), 5 * 400);
  const t = createSolid(createRng(5)); t.setTotal(400); t.step(400 * 35 - 400);
  const before = t.snapshot().counts.slice();
  t.step(400);
  const last = t.snapshot().counts.map((c, n) => c - (before[n] || 0));
  assert.notDeepEqual(snap.counts, last.map(c => 5 * c));
});

test('counts have no cap on level', () => {
  const s = createSolid(createRng(6)); s.setTotal(4000); s.step(400 * (settleSweeps(10) + 5));      // u = 10: past its burn-in
  assert.ok(s.snapshot().counts.length > 30);
});

test('setTotal clears sweeps, accSweeps, counts; can add and remove', () => {
  const s = createSolid(createRng(7)); s.setTotal(100); s.step(400 * 35);
  s.setTotal(40);
  let snap = s.snapshot();
  assert.equal(snap.total, 40); assert.equal(sum(snap.occ), 40);
  assert.equal(snap.sweeps, 0); assert.equal(snap.accSweeps, 0); assert.deepEqual(snap.counts, []);
  s.setTotal(900); assert.equal(sum(s.snapshot().occ), 900);
});

test('equalize(): max(occ) - min(occ) <= 1, total kept, stats cleared', () => {
  for (const q of [0, 20, 400, 1000, 1234]) {
    const s = createSolid(createRng(8)); s.setTotal(q); s.step(400 * 35); s.equalize();
    const { occ, total, sweeps, accSweeps, counts } = s.snapshot();
    assert.ok(Math.max(...occ) - Math.min(...occ) <= 1, `q=${q}`);
    assert.equal(sum(occ), q); assert.equal(total, q);
    assert.equal(sweeps, 0); assert.equal(accSweeps, 0); assert.deepEqual(counts, []);
  }
});

test('equalize puts remainders on distinct oscillators', () => {
  const s = createSolid(createRng(9)); s.setTotal(1000); s.equalize();
  const occ = s.snapshot().occ;
  assert.equal(occ.filter(v => v === 3).length, 200); assert.equal(occ.filter(v => v === 2).length, 200);
});

test('rejected moves count: with total 0 a sweep still completes', () => {
  const s = createSolid(createRng(10)); s.setTotal(0); s.step(400 * 31);
  assert.equal(s.snapshot().accSweeps, 1); assert.equal(s.snapshot().counts[0], 400);
});

test('source guard: solid.js has no exp, log, pow, temperature or Boltzmann factor', () => {
  const src = readFileSync(new URL('../src/solid.js', import.meta.url), 'utf8');
  assert.ok(!/Math\.(exp|log|pow)|kT|boltzmann/i.test(src));
});

// ---- settling time scales with the energy per atom (instructor decision, 2026-12-04) ----------------------------------------
test('settleSweeps(u) = round(30 max(1, (1 + u)^2 / 4)): 30 up to u = 1, 68 at 2, 120 at 3, 188 at 4', () => {
  assert.deepEqual([0.05, 0.5, 1, 2, 3, 4].map(settleSweeps), [30, 30, 30, 68, 120, 188]);
  assert.equal(settleSweeps(1), 30, 'the floor: (1 + 1)^2 / 4 is exactly 1');
  assert.equal(settleSweeps(1.5), 47, '30 x 6.25 / 4 = 46.9: the square grows only past u = 1');
  assert.equal(settleSweeps(0), 30);
});

test('the snapshot carries burn and need, fixed when the measurement (re)starts from the total then: setTotal and equalize', () => {
  const s = createSolid(createRng(1));
  assert.deepEqual([s.snapshot().burn, s.snapshot().need], [30, 30]);
  for (const [q, want] of [[20, 30], [400, 30], [800, 68], [1200, 120], [1600, 188]]) {
    s.setTotal(q);
    assert.deepEqual([s.snapshot().burn, s.snapshot().need], [want, want], `total ${q}`);
    s.step(400 * 5);
    s.equalize();
    assert.deepEqual([s.snapshot().burn, s.snapshot().need], [want, want], `equalize at ${q}`);
  }
});

test('burn-in at u = 4 lasts 188 sweeps: the first sampled sweep is sweep 189 (and 31 at u = 1 as before)', () => {
  const s = createSolid(createRng(4)); s.setTotal(1600);
  s.step(400 * 188);
  assert.equal(s.snapshot().accSweeps, 0);
  s.step(400);
  assert.equal(s.snapshot().sweeps, 189); assert.equal(s.snapshot().accSweeps, 1);
});

// The kT the sampled histogram gives at the first moment the fit is ready, at u = 4, averaged over seeds, against the long-run value of the SAME simulation (a long
// run, burn-in 400 sweeps, 2000 sampled). Before the change (30 + 30 sweeps) this came out about 7 % high. The closed form (kT = 1/ln(1 + 1/u) = 4.4814) is only
// the cross-check in the assertion's message: it never appears in solid.js.
// MARGIN: measured 1.44 % above the long-run value (40 seeds, 1..40, 188 + 188 sweeps), against the 2 % bound. The bound is thin on purpose: the
// old 30 + 30 sweeps gave about 7 %, so 2 % still fails them clearly. The seeds are fixed, so the value is deterministic and cannot flake. Do not loosen it: a looser bound would let a settling that is too short pass.
test('at u = 4 the kT at first-ready, averaged over 40 seeds, is within 2 % of the long-run value', () => {
  const longRun = (() => {
    const s = createSolid(createRng(99)); s.setTotal(1600); s.equalize();
    s.step(400 * (400 + 2000));
    const snap = s.snapshot();
    return fitRatio(snap.counts, snap.accSweeps, 0).kT;
  })();
  assert.ok(Math.abs(longRun / (1 / Math.log(1 + 1 / 4)) - 1) < 0.02, `the reference ${longRun} is near the closed form`);
  let sum = 0, n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = createSolid(createRng(seed)); s.setTotal(1600); s.equalize();
    s.step(400 * (188 + 188));
    const snap = s.snapshot();
    assert.equal(snap.accSweeps, snap.need);
    const f = fitRatio(snap.counts, snap.accSweeps, snap.need);
    assert.ok(f.ready);
    sum += f.kT; n++;
  }
  const mean = sum / n;
  assert.ok(Math.abs(mean / longRun - 1) < 0.02, `mean first-ready kT ${mean} against the long-run ${longRun}: ${(100 * (mean / longRun - 1)).toFixed(1)} %`);
});
