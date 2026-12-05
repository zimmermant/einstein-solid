import test from 'node:test';
import assert from 'node:assert/strict';
import { stubElement, installSvgDocument } from './stub-dom.js';
import { createScene3, SCENE3_FRAME, SCENE3_Y_MAX, SCENE3_X_ALL, SCENE3_RECORD_LINE, SCENE3_OFF_LINE, SCENE3_NEED_GAP, scene3Ticks } from '../src/scene3.js';
import { derive } from '../src/physics.js';
import { DEFAULTS } from '../src/state.js';
import { MATERIALS } from '../src/data.js';
import { molarC, heatCapacity, THREE_R } from '../src/einstein.js';
import { nb } from './nb.js';
import { calcLines3 } from '../src/panel.js';
import { PAIR_MIN_GAP } from '../src/points.js';
import { scene2OffShort } from '../src/scene2.js';

installSvgDocument();

// State of stage 3: every input at its default, then `over`.
const st = (over = {}) => ({ ...DEFAULTS, stage: '3', ...over });
const YOURS = 'your solid (stage 1, × 3R)';       // the all view's legend entry for the student's solid: where it comes from and the factor that put it on this axis
function draw(s, pairs, svg = stubElement('svg'), nPoints) {
  createScene3(svg).render(s, derive(s), pairs, nPoints);
  return svg;
}
const texts = (svg) => svg.children.filter(n => n.tag === 'text');
const labels = (svg) => texts(svg).map(n => n.textContent);
const cls = (n) => (n.attrs.class || '').split(/\s+/);
const plot = (svg) => svg.children.find(n => n.tag === 'g' && cls(n).includes('plot'));
const inPlot = (svg, tag, c) => plot(svg).children.filter(n => n.tag === tag && cls(n).includes(c));
const markers = (svg, c) => plot(svg).children.filter(n => cls(n).includes('marker') && cls(n).includes(c));
const F = SCENE3_FRAME;
test('with no worst point (an empty data list) no ring is drawn and the calculation has no lines', () => {
  const s = st({ mat: 'c' });
  const d = { ...derive(s), worst: null };
  const svg = stubElement('svg');
  createScene3(svg).render(s, d, []);
  assert.equal(markers(svg, 'ring').length, 0, 'no ring');
  assert.equal(markers(draw(s, []), 'ring').length, 1, 'with data the ring is there');
  assert.deepEqual(calcLines3(s, d), []);
});
const px = (x, xmax) => F.x + x / xmax * F.w;
const py = (y) => F.y + F.h - y / SCENE3_Y_MAX * F.h;
const mat = (k) => MATERIALS.find(m => m.key === k);
// Size of a marker node of any shape, from its geometry.
function radius(n) {
  const r = (v) => Math.round(v * 10) / 10;       // the path's corners are rounded to 0.01 each
  if (n.tag === 'circle') return r(Number(n.attrs.r));
  if (n.tag === 'rect') return r(Number(n.attrs.width) / 2);
  const xs = n.attrs.d.match(/-?\d+(?:\.\d+)?/g).map(Number).filter((_, i) => i % 2 === 0);
  return r((Math.max(...xs) - Math.min(...xs)) / 2);
}
function centre(n) {
  if (n.tag === 'circle') return [Number(n.attrs.cx), Number(n.attrs.cy)];
  if (n.tag === 'rect') return [Number(n.attrs.x) + Number(n.attrs.width) / 2, Number(n.attrs.y) + Number(n.attrs.height) / 2];
  const v = n.attrs.d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const xs = v.filter((_, i) => i % 2 === 0), ys = v.filter((_, i) => i % 2 === 1);
  return [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
}

test('single view: one marker per data point of the material, in its own class, at (T, C) on axes 0 to tmax and 0 to the fixed top', () => {
  for (const m of MATERIALS) {
    const svg = draw(st({ mat: m.key }));
    const ms = markers(svg, `mat-${m.key}`);
    assert.equal(ms.length, m.points.length, m.name);
    m.points.forEach(([T, C], i) => {
      const [cx, cy] = centre(ms[i]);
      assert.ok(Math.abs(cx - px(T, m.tmax)) < 0.02 && Math.abs(cy - py(C)) < 0.02, `${m.name} point ${i}: ${cx},${cy} vs ${px(T, m.tmax)},${py(C)}`);
    });
    for (const o of MATERIALS.filter(x => x !== m)) assert.equal(markers(svg, `mat-${o.key}`).length, 0, `${o.name} is not drawn beside ${m.name}`);
  }
});

test('single view: each material is drawn in its own shape', () => {
  const tag = { circle: 'circle', square: 'rect', triangle: 'path', diamond: 'path', cross: 'path' };
  for (const m of MATERIALS) {
    const ms = markers(draw(st({ mat: m.key })), `mat-${m.key}`);
    assert.ok(ms.every(n => n.tag === tag[m.shape]), m.name);
  }
  assert.equal(new Set(MATERIALS.map(m => m.shape)).size, MATERIALS.length, 'four different shapes');
  const d = markers(draw(st({ mat: 'd' })), 'mat-d')[0];
  assert.equal(d.attrs.d.match(/L/g).length, 3, 'a diamond has four corners');
});

test('the y range is the same for every material, a little above 3R, so switching materials never rescales it', () => {
  assert.ok(SCENE3_Y_MAX > THREE_R && SCENE3_Y_MAX <= THREE_R * 1.15);
  assert.ok(SCENE3_Y_MAX > Math.max(...MATERIALS.flatMap(m => m.points.map(p => p[1]))), 'every datum fits (lead rises above 3R)');
  let ref = null;
  for (const m of MATERIALS) {
    for (const all of ['0', '1']) {
      const svg = draw(st({ mat: m.key, all }));
      const ticks = texts(svg).filter(n => n.attrs['text-anchor'] === 'end').map(n => [n.textContent, n.attrs.y]);
      const line = inPlot(svg, 'line', 'classical')[0];
      assert.ok(line, 'the dashed 3R line');
      assert.ok(Math.abs(Number(line.attrs.y1) - py(THREE_R)) < 0.02, `${m.name} ${all}: 3R at its place`);
      ref ||= JSON.stringify(ticks);
      assert.equal(JSON.stringify(ticks), ref, `${m.name} all=${all}: y ticks`);
    }
  }
  assert.ok(ref.includes('"25"'));
});

test('single view: the x axis runs 0 to the material\'s tmax in K, labelled in K, with its own ticks', () => {
  for (const m of MATERIALS) {
    const svg = draw(st({ mat: m.key }));
    const xt = texts(svg).filter(n => n.attrs['text-anchor'] === 'middle' && Number(n.attrs.y) > F.y + F.h);
    assert.ok(labels(svg).includes('Temperature T (K)'));
    const ticks = scene3Ticks(m.tmax);
    assert.ok(ticks[0] === 0 && ticks.at(-1) <= m.tmax && ticks.length >= 5, m.name);
    for (const t of ticks) assert.ok(xt.some(n => Math.abs(Number(n.attrs.x) - px(t, m.tmax)) < 0.02), `${m.name}: tick ${t}`);
    const curve = inPlot(svg, 'path', 'quantum')[0];
    assert.ok(curve && curve.attrs.d.startsWith(`M${F.x} `), 'the curve starts at T = 0');
  }
});

test('single view: the curve is the Einstein curve of the stored theta', () => {
  for (const [k, th] of [['c', 225], ['c', 40], ['d', 1295]]) {
    const m = mat(k);
    const svg = draw(st({ mat: k, [`th${k}`]: th }));
    const d = inPlot(svg, 'path', 'quantum')[0].attrs.d;
    const pts = [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(r => [Number(r[1]), Number(r[2])]);
    assert.ok(pts.length >= 150);
    for (const [x, y] of pts.filter((_, i) => i % 20 === 0)) {
      const T = (x - F.x) / F.w * m.tmax;
      assert.ok(Math.abs(y - py(molarC(T, th))) < 0.02, `${m.name} θ=${th} at ${T} K`);
    }
  }
});

test('single view: a ring sits on the worst point (T, measured), and only there', () => {
  for (const [k, th] of [['d', 500], ['a', 280], ['c', 40], ['p', 2000]]) {
    const s = st({ mat: k, [`th${k}`]: th });
    const d = derive(s);
    const svg = draw(s);
    const rings = markers(svg, 'ring');
    assert.equal(rings.length, 1, `${k}`);
    const [cx, cy] = centre(rings[0]);
    assert.ok(Math.abs(cx - px(d.worst.T, mat(k).tmax)) < 0.02 && Math.abs(cy - py(d.worst.measured)) < 0.02, `${k}: ring at ${cx},${cy}`);
    assert.ok(radius(rings[0]) > radius(markers(svg, `mat-${k}`)[0]), 'the ring is bigger than the marker it circles');
  }
});

test('single view legend: the material\'s data, the curve, the ring, and the dashed 3R line labelled outside the plot', () => {
  for (const m of MATERIALS) {
    const svg = draw(st({ mat: m.key }));
    const l = labels(svg);
    for (const want of [`${m.name} data`, 'Einstein curve', 'largest miss', nb('3R = 24.94~J/(mol·K)')]) assert.ok(l.includes(want), `${m.name}: legend "${want}" in ${l.join(' | ')}`);
    assert.ok(!l.includes(SCENE3_RECORD_LINE) && !l.includes(YOURS), 'the stage 1 line belongs to the all view');
    for (const t of texts(svg).filter(n => /^3R/.test(n.textContent))) assert.ok(Number(t.attrs.y) < F.y, 'the 3R label is above the plot frame');
  }
});

test('all view: every material against T/θ with its own θ, axis 0 to 2.5, labelled "T/θ", the universal curve, no ring', () => {
  const s = st({ all: '1', mat: 'c', thd: 1295, tha: 280, thc: 225, thp: 65 });
  const svg = draw(s);
  assert.ok(labels(svg).includes('T/θ'));
  assert.ok(!labels(svg).includes('Temperature T (K)'));
  assert.equal(SCENE3_X_ALL, 2.5);
  assert.equal(markers(svg, 'ring').length, 0, 'no ring in this view');
  for (const m of MATERIALS) {
    const th = s[`th${m.key}`];
    const kept = m.points.filter(([T]) => T / th <= SCENE3_X_ALL);
    const ms = markers(svg, `mat-${m.key}`);
    assert.equal(ms.length, kept.length, m.name);
    kept.forEach(([T, C], i) => {
      const [cx, cy] = centre(ms[i]);
      assert.ok(Math.abs(cx - px(T / th, SCENE3_X_ALL)) < 0.02 && Math.abs(cy - py(C)) < 0.02, `${m.name} point ${i}`);
    });
  }
  const curve = inPlot(svg, 'path', 'quantum');
  assert.equal(curve.length, 1, 'one universal curve');
  const pts = [...curve[0].attrs.d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(r => [Number(r[1]), Number(r[2])]);
  for (const [x, y] of pts.filter((_, i) => i % 20 === 0)) assert.ok(Math.abs(y - py(THREE_R * heatCapacity((x - F.x) / F.w * SCENE3_X_ALL))) < 0.02);
});

test('all view: each material uses its OWN stored theta (change one theta, only that material\'s markers move)', () => {
  const a = draw(st({ all: '1', mat: 'c', thd: 1000 }));
  const b = draw(st({ all: '1', mat: 'c', thd: 1295 }));
  const xs = (svg, k) => markers(svg, `mat-${k}`).map(n => centre(n)[0].toFixed(2)).join();
  assert.notEqual(xs(a, 'd'), xs(b, 'd'));
  for (const k of ['a', 'c', 'p']) assert.equal(xs(a, k), xs(b, k), k);
});

test('all view: data beyond T/θ = 2.5 are filtered out, not drawn outside the frame', () => {
  const s = st({ all: '1', mat: 'd', thd: 500 });          // diamond: 1258 K / 500 K = 2.516 > 2.5, 1079.7 K / 500 K = 2.16
  const ms = markers(draw(s), 'mat-d');
  const m = mat('d');
  assert.equal(m.points.filter(([T]) => T / 500 > 2.5).length, 1);
  assert.equal(ms.length, m.points.length - 1);
  for (const n of ms) assert.ok(centre(n)[0] <= F.x + F.w + 1e-9);
  const cold = draw(st({ all: '1', mat: 'p', thp: 40 }));    // lead at theta 40: 300 K / 40 K = 7.5: most points are beyond 2.5
  assert.equal(markers(cold, 'mat-p').length, mat('p').points.filter(([T]) => T / 40 <= 2.5).length);
  assert.ok(markers(cold, 'mat-p').length < mat('p').points.length);
});

test('all view: the selected material\'s markers are drawn larger than the others\'', () => {
  for (const sel of MATERIALS.map(m => m.key)) {
    const svg = draw(st({ all: '1', mat: sel }));
    const r = (k) => new Set(markers(svg, `mat-${k}`).map(radius));
    for (const m of MATERIALS) assert.equal(r(m.key).size, 1, `${m.name}: one size`);
    const big = [...r(sel)][0];
    for (const m of MATERIALS.filter(x => x.key !== sel)) assert.ok(big > [...r(m.key)][0], `${sel} larger than ${m.key}`);
  }
});

test('all view legend: the four materials, the universal curve and the 3R line; the student line when no pairs are given', () => {
  for (const pairs of [undefined, null, []]) {
    const svg = draw(st({ all: '1' }), pairs);
    const l = labels(svg);
    for (const m of MATERIALS) assert.ok(l.includes(m.name), m.name);
    assert.ok(l.includes('universal curve'));
    assert.ok(l.includes(nb('3R = 24.94~J/(mol·K)')));
    assert.equal(SCENE3_RECORD_LINE, 'record points in stage 1 to see your solid here');
    assert.equal(l.filter(x => x === SCENE3_RECORD_LINE).length, 1, 'exactly this line');
    assert.ok(!l.includes(YOURS));
    assert.equal(markers(svg, 'student').length, 0);
  }
});

test('all view with pairs: a square at (kT, 3R × C) for each pair, legend "your solid", and no record line', () => {
  const pairs = [{ kT: 0.4, C: 0.5 }, { kT: 1.2, C: 0.9 }, { kT: 2.4, C: 0.98 }, { kT: 3.5, C: 1 }];
  const svg = draw(st({ all: '1' }), pairs);
  const sq = markers(svg, 'student');
  assert.equal(sq.length, 3, 'the pair at kT = 3.5 is beyond 2.5 and is filtered');
  assert.ok(sq.every(n => n.tag === 'rect'));
  pairs.slice(0, 3).forEach((p, i) => {
    const [cx, cy] = centre(sq[i]);
    assert.ok(Math.abs(cx - px(p.kT, SCENE3_X_ALL)) < 0.02, `pair ${i} x`);
    assert.ok(Math.abs(cy - py(THREE_R * p.C)) < 0.02, `pair ${i} y: 3R x C, not C`);
  });
  const l = labels(svg);
  assert.ok(l.includes(YOURS));
  assert.ok(!l.includes(SCENE3_RECORD_LINE));
});

test('student pairs appear only in the all view', () => {
  const pairs = [{ kT: 1, C: 0.9 }];
  const one = draw(st({ all: '0' }), pairs);
  assert.equal(markers(one, 'student').length, 0);
  assert.ok(!labels(one).includes(YOURS) && !labels(one).includes(SCENE3_RECORD_LINE));
  assert.equal(markers(draw(st({ all: '1' }), pairs), 'student').length, 1);
});

test('aria-label changes with the material and with what is plotted, and names both', () => {
  const seen = new Set();
  for (const m of MATERIALS) {
    for (const all of ['0', '1']) {
      const a = draw(st({ mat: m.key, all })).attrs['aria-label'];
      assert.ok(typeof a === 'string' && a.length > 40, a);
      assert.ok(a.includes(m.name), `${m.name}: ${a}`);
      assert.ok(all === '1' ? /T\/θ/.test(a) : /kelvin/.test(a), a);
      seen.add(a);
    }
  }
  assert.equal(seen.size, 2 * MATERIALS.length);
  assert.ok(!/not built yet/.test([...seen].join()));
});

test('every figure text is class t at 16 units; every drawn thing outside the plot is a top-level g; texts stay out of the frame', () => {
  for (const all of ['0', '1']) for (const pairs of [[], [{ kT: 1, C: 0.9 }]]) {
    const svg = draw(st({ all, mat: 'a' }), pairs);
    for (const n of texts(svg)) {
      assert.ok(cls(n).includes('t'));
      assert.ok(Number(n.attrs['font-size']) >= 16);
    }
    for (const n of svg.children) if (n.tag !== 'text') assert.ok(cls(n).includes('g'), `a loose ${n.tag}`);
    assert.equal(svg.children.filter(n => n.tag === 'g' && cls(n).includes('plot')).length, 1, 'ONE plot group');
    for (const n of texts(svg)) {
      const x = Number(n.attrs.x), y = Number(n.attrs.y);
      const inside = x > F.x && x < F.x + F.w && y > F.y && y < F.y + F.h;
      assert.ok(!inside, `text "${n.textContent}" at ${x},${y} starts inside the plot frame`);
    }
  }
});

test('legend and tick texts: no two start at the same place', () => {
  for (const all of ['0', '1']) {
    const svg = draw(st({ all }), all === '1' ? [{ kT: 1, C: 1 }] : []);
    const at = texts(svg).map(n => `${n.attrs.x},${n.attrs.y}`);
    assert.equal(new Set(at).size, at.length);
  }
});

test('render replaces the figure: no stale elements after a second render, through every view', () => {
  const svg = stubElement('svg');
  const sc = createScene3(svg);
  const s = st();
  sc.render(s, derive(s), []);
  const n = svg.children.length;
  sc.render(st({ all: '1' }), derive(st({ all: '1' })), [{ kT: 1, C: 1 }]);
  sc.render(s, derive(s), []);
  assert.equal(svg.children.length, n);
});

test('render computes d itself when it is not given', () => {
  const svg = stubElement('svg');
  createScene3(svg).render(st({ mat: 'c' }));
  assert.ok(markers(svg, 'ring').length === 1);
});

test('scene3Ticks: a few round ticks from 0 up to tmax', () => {
  assert.deepEqual(scene3Ticks(320), [0, 50, 100, 150, 200, 250, 300]);
  assert.deepEqual(scene3Ticks(1300), [0, 200, 400, 600, 800, 1000, 1200]);
});

test('pairs that exist but all fall outside the plot: no square, no "your solid", the legend says they are off the plot; one inside restores "your solid"', () => {
  const off = draw(st({ all: '1' }), [{ kT: 3.5, C: 1 }, { kT: 4, C: 1 }]);
  assert.equal(markers(off, 'student').length, 0);
  assert.ok(labels(off).includes(SCENE3_OFF_LINE) && SCENE3_OFF_LINE === 'your points are off this plot');
  assert.ok(!labels(off).includes(YOURS) && !labels(off).includes(SCENE3_RECORD_LINE));
  const some = draw(st({ all: '1' }), [{ kT: 3.5, C: 1 }, { kT: 1, C: 0.9 }]);
  assert.equal(markers(some, 'student').length, 1);
  assert.ok(labels(some).includes(YOURS) && !labels(some).includes(SCENE3_OFF_LINE));
});

// ---- final review: the all view says why there is no solid, and how many pairs are off the axes -------------------------------
test('all view, no pair drawn: 0 points asks for points in stage 1; points but no pair says they must be PAIR_MIN_GAP apart in kT (from PAIR_MIN_GAP)', () => {
  assert.equal(SCENE3_NEED_GAP, nb(`need two points ${PAIR_MIN_GAP.toFixed(2)}~ε apart in kT`));
  const none = labels(draw(st({ all: '1' }), [], undefined, 0));
  assert.ok(none.includes(SCENE3_RECORD_LINE) && !none.includes(SCENE3_NEED_GAP));
  const missing = labels(draw(st({ all: '1' }), []));      // the old two-argument call: 0 points
  assert.ok(missing.includes(SCENE3_RECORD_LINE));
  for (const n of [1, 2, 5]) {
    const l = labels(draw(st({ all: '1' }), [], undefined, n));
    assert.ok(l.includes(SCENE3_NEED_GAP) && !l.includes(SCENE3_RECORD_LINE) && !l.includes(YOURS), `${n} points`);
  }
  // pairs that exist keep their own wording whatever the count says
  assert.ok(labels(draw(st({ all: '1' }), [{ kT: 3.5, C: 1 }], undefined, 2)).includes(SCENE3_OFF_LINE));
  // the single view never says either
  const single = labels(draw(st({ all: '0' }), [], undefined, 3));
  assert.ok(!single.includes(SCENE3_NEED_GAP) && !single.includes(SCENE3_RECORD_LINE));
});

test('all view, some pairs drawn and some off the axes: "N off this plot" beside the legend entry (the same words as stage 2); none off, no note', () => {
  const pairs = [{ kT: 1, C: 0.9 }, { kT: 3.5, C: 1 }, { kT: 4, C: 1 }, { kT: 1, C: 2 }];
  const l = labels(draw(st({ all: '1' }), pairs, undefined, 5));
  assert.ok(l.includes(YOURS));
  assert.deepEqual(l.filter(x => /off this plot/.test(x)), [scene2OffShort(3)]);
  assert.equal(scene2OffShort(3), '3 off this plot');
  const svg = draw(st({ all: '1' }), pairs, undefined, 5);
  const note = texts(svg).find(n => /off this plot/.test(n.textContent));
  assert.ok(Number(note.attrs.x) >= 96 && Number(note.attrs.x) + note.textContent.length * 9.5 <= 945, 'inside the figure');
  assert.ok(!labels(draw(st({ all: '1' }), [{ kT: 1, C: 0.9 }], undefined, 2)).some(x => /off this plot/.test(x)), 'nothing off: no note');
  assert.ok(!labels(draw(st({ all: '1' }), [{ kT: 3.5, C: 1 }], undefined, 2)).some(x => x !== SCENE3_OFF_LINE && /off this plot/.test(x)), 'all off: the sentence "your points are off this plot" stands instead');
});
