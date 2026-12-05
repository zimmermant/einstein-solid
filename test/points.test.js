import test from 'node:test';
import assert from 'node:assert/strict';
import { PAIR_MIN_GAP, createPoints, pairCapacities } from '../src/points.js';

const close = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b} (tol ${tol})`);
const L = [[0.05, 0.3285], [0.1, 0.4170], [0.25, 0.6213], [0.5, 0.9102], [1, 1.4427]].map(([u, kT]) => ({ u, kT }));

test('PAIR_MIN_GAP is 0.15', () => { assert.equal(PAIR_MIN_GAP, 0.15); });

test('pairCapacities orders by kT, not by u: noisy points whose u and kT disagree still pair along kT', () => {
  const out = pairCapacities([{ u: 1, kT: 1.0 }, { u: 2, kT: 0.5 }, { u: 3, kT: 2.0 }]);
  assert.equal(out.pairs.length, 2);
  assert.ok(Math.abs(out.pairs[0].C - (-2)) < 1e-9 && Math.abs(out.pairs[0].kT - 0.75) < 1e-9, JSON.stringify(out.pairs));
  assert.ok(Math.abs(out.pairs[1].C - 2) < 1e-9 && Math.abs(out.pairs[1].kT - 1.5) < 1e-9);
  assert.deepEqual(out.skipped, []);
});

test('pairCapacities pairs neighbours at least 0.15 apart and reports skipped u', () => {
  const out = pairCapacities(L);
  assert.deepEqual(out.skipped, [0.1]);
  assert.equal(out.pairs.length, 3);
  close(out.pairs[0].kT, 0.4749, 1e-4); close(out.pairs[0].C, 0.6831, 1e-3);
  close(out.pairs[1].kT, 0.76575, 1e-4); close(out.pairs[1].C, 0.8654, 1e-3);
  close(out.pairs[2].kT, 1.17645, 1e-4); close(out.pairs[2].C, 0.9390, 1e-3);
});

test('empty, single and too-close inputs give no pairs', () => {
  assert.deepEqual(pairCapacities([]), { pairs: [], skipped: [] });
  assert.deepEqual(pairCapacities([L[0]]), { pairs: [], skipped: [] });
  assert.deepEqual(pairCapacities([L[0], L[1]]).pairs, []);   // 0.0885 apart: too close
});

test('a trailing point that never reaches the gap is skipped', () => {
  const out = pairCapacities([{ u: 0.1, kT: 0.3 }, { u: 0.2, kT: 0.5 }, { u: 0.25, kT: 0.55 }]);
  assert.equal(out.pairs.length, 1);
  assert.deepEqual(out.skipped, [0.25]);
});

test('points exactly 0.15 apart pair despite floating-point noise', () => {
  const out = pairCapacities([{ u: 0.1, kT: 0.3 }, { u: 0.2, kT: 0.3 + 0.15 }, { u: 0.3, kT: 0.1 + 0.2 + 0.15 + 0.15 }]);
  assert.equal(out.pairs.length, 2);
  assert.deepEqual(out.skipped, []);
  close(out.pairs[0].C, 0.1 / 0.15, 1e-6);
});

test('input order does not matter (sorted by kT)', () => {
  const out = pairCapacities([L[4], L[0], L[3], L[2], L[1]]);
  assert.deepEqual(out.skipped, [0.1]);
  assert.equal(out.pairs.length, 3);
});

test('equal kT never pairs and never divides by zero', () => {
  const out = pairCapacities([{ u: 0.1, kT: 0.5 }, { u: 0.2, kT: 0.5 }]);
  assert.deepEqual(out.pairs, []);
  assert.deepEqual(out.skipped, [0.2]);
  for (const p of pairCapacities([{ u: 0.1, kT: 0.5 }, { u: 0.2, kT: 0.5 }, { u: 0.3, kT: 0.8 }]).pairs) assert.ok(Number.isFinite(p.C));
});

test('store: record replaces at an existing u; remove empties; list is sorted by u', () => {
  const p = createPoints();
  p.record(1, 1.4); p.record(1, 1.5);
  assert.deepEqual(p.list(), [{ u: 1, kT: 1.5 }]);
  p.record(0.5, 0.9);
  assert.deepEqual(p.list().map(e => e.u), [0.5, 1]);
  p.remove(1); p.remove(0.5);
  assert.deepEqual(p.list(), []);
});

test('store: clear empties and notifies once', () => {
  const p = createPoints(); let n = 0;
  p.record(1, 1.4); p.record(2, 2.4);
  p.subscribe(() => n++);
  p.clear();
  assert.deepEqual(p.list(), []);
  assert.equal(n, 1);
});

test('subscribers fire once per change, not when remove() names an absent u', () => {
  const p = createPoints(); let n = 0;
  const off = p.subscribe(() => n++);
  p.record(1, 1.4); assert.equal(n, 1);
  p.record(1, 1.5); assert.equal(n, 2);
  p.remove(7); assert.equal(n, 2);
  p.remove(1); assert.equal(n, 3);
  off(); p.record(2, 2); assert.equal(n, 3);
});

test('list() returns copies that cannot mutate the store', () => {
  const p = createPoints();
  p.record(1, 1.4);
  const a = p.list();
  a[0].kT = 99; a.push({ u: 5, kT: 5 });
  assert.deepEqual(p.list(), [{ u: 1, kT: 1.4 }]);
});

test('record ignores non-finite u or kT without notifying', () => {
  const p = createPoints(); let n = 0;
  p.subscribe(() => n++);
  p.record(NaN, 1); p.record(1, Infinity); p.record(undefined, 1); p.record(1, NaN);
  assert.deepEqual(p.list(), []);
  assert.equal(n, 0);
});

test('each pair carries the two points it was made from, lo (lower kT) and hi, with C the slope between them and kT their midpoint', () => {
  const out = pairCapacities(L);
  assert.deepEqual(out.pairs.map(p => [p.lo, p.hi]), [[L[0], L[2]], [L[2], L[3]], [L[3], L[4]]]);
  for (const p of out.pairs) {
    assert.ok(p.lo.kT < p.hi.kT);
    close(p.kT, (p.lo.kT + p.hi.kT) / 2, 1e-12);
    close(p.C, (p.hi.u - p.lo.u) / (p.hi.kT - p.lo.kT), 1e-12);
  }
  // noisy input in the wrong order: lo is still the lower kT, not the lower u
  const [q] = pairCapacities([{ u: 3, kT: 1.0 }, { u: 2, kT: 0.5 }]).pairs;
  assert.deepEqual([q.lo, q.hi], [{ u: 2, kT: 0.5 }, { u: 3, kT: 1.0 }]);
});

test('a pair\'s lo and hi are its own copies: changing one leaves the next pair\'s (which starts at the same point) and the input list alone', () => {
  const list = [{ u: 1, kT: 1 }, { u: 2, kT: 2 }, { u: 3, kT: 3 }];
  const [a, b] = pairCapacities(list).pairs;
  assert.deepEqual([a.hi, b.lo], [{ u: 2, kT: 2 }, { u: 2, kT: 2 }]);
  a.hi.kT = 99; a.lo.u = 99;
  assert.deepEqual(b.lo, { u: 2, kT: 2 });
  assert.deepEqual(list, [{ u: 1, kT: 1 }, { u: 2, kT: 2 }, { u: 3, kT: 3 }]);
});
