import test from 'node:test';
import assert from 'node:assert/strict';
import { MATERIALS } from '../src/data.js';

const KEYS = ['d', 'a', 'c', 'p'];
const SHAPES = ['circle', 'triangle', 'diamond', 'cross'];

test('there are at least two materials and diamond is one of them', () => {
  assert.ok(MATERIALS.length >= 2);
  assert.ok(MATERIALS.some(m => m.key === 'd'));
});

test('keys and shapes are unique and from the allowed sets', () => {
  const keys = MATERIALS.map(m => m.key);
  const shapes = MATERIALS.map(m => m.shape);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(new Set(shapes).size, shapes.length);
  for (const k of keys) assert.ok(KEYS.includes(k), k);
  for (const s of shapes) assert.ok(SHAPES.includes(s), s);
});

for (const m of MATERIALS) {
  test(`${m.name}: cited, ordered and physically plausible`, () => {
    assert.ok(m.source.length > 20, 'source');
    assert.equal(m.url, undefined, 'no URL in the page bundle: build.js forbids external URLs');
    assert.equal(typeof m.pressure, 'boolean');
    assert.ok(m.points.length >= 6);
    let last = 0;
    for (const [T, C] of m.points) {
      assert.ok(T > last, `T increasing at ${T}`);
      assert.ok(C > 0 && C < 30, `C in range at ${T}: ${C}`);
      last = T;
    }
    assert.ok(m.tmax >= last, 'tmax covers the data');
  });
}

// Spot checks against the printed tables, so a slipped conversion factor is caught.
function at(key, T) {
  return MATERIALS.find(m => m.key === key).points.find(p => p[0] === T)[1];
}
const close = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('conversions reproduce hand-worked values', () => {
  close(at('d', 331.3), 1.838 * 4.184, 1e-9);          // Einstein's own worked row, cal -> J
  close(at('a', 300), 0.902 * 26.982, 1e-9);           // J/(g K) x g/mol
  close(at('c', 100), 0.254 * 63.546, 1e-9);
  close(at('p', 20), 0.0531 * 207.2, 1e-9);
});
