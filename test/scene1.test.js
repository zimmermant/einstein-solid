import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stubElement } from './stub-dom.js';
import * as scene1Module from '../src/scene1.js';
import { createScene1, SCENE1_RAMP, SCENE1_TRACKS, scene1OffText } from '../src/scene1.js';
import { derive } from '../src/physics.js';
import { DEFAULTS } from '../src/state.js';
import { settled, SHARE_SEED, SHARE_SWEEPS } from './share.js';
import { nb } from './nb.js';

// A page whose elements are counted: every element made, and every attribute written on an element made after this call.
function countingPage() {
  const c = { created: 0, sets: 0 };
  globalThis.document = {
    createElementNS: (ns, name) => {
      c.created++;
      const e = stubElement(name);
      const set = e.setAttribute;
      e.setAttribute = function (k, v) { c.sets++; return set.call(this, k, v); };
      return e;
    }
  };
  return c;
}
const cls = (n) => (n.attrs.class || '').split(/\s+/);
const state = (u, over = {}) => ({ ...DEFAULTS, stage: '1', e: u, ...over });
const drawn = (u, { sweeps = SHARE_SWEEPS, points = [], over = {} } = {}) => {
  const counts = countingPage();
  const svg = stubElement('svg');
  const scene = createScene1(svg);
  const snap = settled(SHARE_SEED, sweeps, u);
  const s = state(u, over);
  const d = derive(s, { snapshot: snap, points });
  scene.render(s, d, snap);
  return { svg, scene, snap, s, d, counts };
};
const groups = (svg, c) => svg.children.filter(n => n.tag === 'g' && cls(n).includes(c));
const grid = (svg) => groups(svg, 'grid')[0];
const hist = (svg) => groups(svg, 'hist')[0];
// the histogram's plot is rebuilt (and so moves to the end of the figure) when the scale changes: order them by height on the page
const plots = (svg) => groups(svg, 'plot').sort((a, b) => Number(frameOf(a).attrs.y) - Number(frameOf(b).attrs.y));
const frameOf = (p) => p.children.find(n => cls(n).includes('plot-frame'));
const bars = (svg) => hist(svg).children.filter(n => n.tag === 'rect');
const dots = (svg) => hist(svg).children.filter(n => n.tag === 'circle');
const fitLine = (svg) => hist(svg).children.find(n => n.tag === 'path');
const texts = (svg) => svg.children.filter(n => n.tag === 'text').map(n => n.textContent);

test('the grid: one group of 400 rects, one per atom, painted by min(units held, 8) in the ramp, created once and never again', () => {
  const { svg, scene, snap, s, d, counts } = drawn(1);
  const rects = grid(svg).children;
  assert.equal(rects.length, 400);
  assert.equal(SCENE1_RAMP.length, 9);
  rects.forEach((r, i) => assert.equal(r.attrs.fill, SCENE1_RAMP[Math.min(snap.occ[i], 8)], `atom ${i}`));
  const before = counts.created;
  scene.render(s, d, snap);
  scene.render(s, d, snap);
  assert.deepEqual(grid(svg).children, rects, 'the same 400 rect objects after later renders');
  assert.ok(grid(svg).children.every((r, i) => r === rects[i]));
  // a different snapshot: only fills change, no rect is made
  const snap2 = settled(SHARE_SEED + 1, SHARE_SWEEPS, 1);
  const made = counts.created;
  scene.frame(derive(s, { snapshot: snap2, points: [] }), snap2);
  assert.equal(counts.created, made, 'frame() makes no element');
  rects.forEach((r, i) => assert.equal(r.attrs.fill, SCENE1_RAMP[Math.min(snap2.occ[i], 8)]));
  assert.ok(before >= 400);
});

test('the ramp is one hue, light to dark, and grey-scale monotone (so it also reads in greyscale)', () => {
  const lum = (h) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const l = SCENE1_RAMP.map(lum);
  for (let i = 1; i < l.length; i++) assert.ok(l[i] < l[i - 1] - 5, `step ${i} is not darker: ${l[i - 1]} -> ${l[i]}`);
  assert.ok(SCENE1_RAMP.every(h => /^#[0-9a-f]{6}$/.test(h)));
});

test('frame() with nothing changed writes no attribute and makes no element', () => {
  const { scene, snap, s, d, counts } = drawn(2);
  const sets = counts.sets, made = counts.created;
  scene.frame(d, snap);
  scene.frame(derive(s, { snapshot: snap, points: [] }), snap);
  assert.equal(counts.sets, sets, 'no attribute written');
  assert.equal(counts.created, made);
});

test('the legend: nine swatches, each its own top-level group, with the numbers 0 to 7 and "8+" as text beside them, never on them', () => {
  const { svg } = drawn(1);
  const sw = groups(svg, 'gleg');
  assert.equal(sw.length, 9);
  sw.forEach((g, i) => assert.equal(g.children[0].attrs.fill, SCENE1_RAMP[i]));
  const labels = svg.children.filter(n => n.tag === 'text' && cls(n).includes('t')).filter(n => ['0', '1', '2', '3', '4', '5', '6', '7', '8+'].includes(n.textContent) && Number(n.attrs.y) > 400 && Number(n.attrs.y) < 450 && Number(n.attrs.x) < 390);
  assert.deepEqual(labels.map(n => n.textContent), ['0', '1', '2', '3', '4', '5', '6', '7', '8+']);
  labels.forEach((t, i) => {
    const r = sw[i].children[0];
    assert.ok(Number(t.attrs.x) >= Number(r.attrs.x) + Number(r.attrs.width), `label ${t.textContent} starts right of its swatch`);
    if (i < 8) assert.ok(Number(t.attrs.x) + 12 <= Number(sw[i + 1].children[0].attrs.x), `label ${t.textContent} ends before the next swatch`);
  });
});

test('every figure text is class t at 16 units, and every drawn element is a top-level group with class g', () => {
  const { svg } = drawn(1, { points: [{ u: 1, kT: 1.4 }] });
  for (const n of svg.children) {
    if (n.tag === 'text') { assert.ok(cls(n).includes('t')); assert.equal(n.attrs['font-size'], '16'); }
    else assert.ok(cls(n).includes('g'), `a <${n.tag}> at the top level without class g`);
  }
});

test('the histogram: 13 bars (now) and 13 dots (running average) at n = 0..12, heights follow the fractions on the linear scale', () => {
  const { svg, d, s } = drawn(1);
  assert.equal(bars(svg).length, 13);
  assert.equal(dots(svg).length, 13);
  const f = frameOf(plots(svg)[0]), h = Number(f.attrs.height), top = Number(f.attrs.y), ymax = 1;
  bars(svg).forEach((b, n) => {
    assert.ok(Math.abs(Number(b.attrs.height) / h - Math.min(d.fractionsNow[n] / ymax, 1)) < 0.006, `bar ${n}`);
    assert.ok(Math.abs(Number(b.attrs.y) + Number(b.attrs.height) - (top + h)) < 0.02, `bar ${n} stands on the axis`);
  });
  dots(svg).forEach((c, n) => assert.ok(Math.abs((top + h - Number(c.attrs.cy)) / h - d.fractionsAvg[n] / ymax) < 0.006, `dot ${n}`));
  assert.ok(d.fractionsNow[0] > 0.3 && d.fractionsAvg[0] > 0.3, 'at u = 1 about half the atoms hold nothing');
});

test('the linear axis maximum is a fixed 100 percent at every energy (no closed form in the presentation); bars never leave the frame', () => {
  assert.equal(scene1Module.scene1YMax, undefined, 'the energy-dependent maximum is gone');
  for (const u of [0.05, 0.5, 1, 2, 4]) {
    const { svg } = drawn(u);
    const f = frameOf(plots(svg)[0]);
    for (const b of bars(svg)) assert.ok(Number(b.attrs.y) >= Number(f.attrs.y) - 0.01 && Number(b.attrs.height) <= Number(f.attrs.height) + 0.01, `u = ${u}`);
    const ticks = svg.children.filter(n => n.tag === 'text' && Number(n.attrs.x) === 462 && Number(n.attrs.y) < 250).map(n => n.textContent);
    assert.deepEqual(ticks, ['0', '20', '40', '60', '80', '100'], `u = ${u}: the axis reads 0 to 100 percent`);
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const src = readFileSync(join(here, '..', 'src', 'scene1.js'), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/1 \/ \(1 \+|1\.2 \/|1 \+ u/.test(src), 'no 1/(1+u) anywhere in the stage 1 figure code');
});

test('the log scale: a bar of zero fraction has no height, a dot of zero is hidden, and what is drawn is on a log axis from 0.1 to 100 percent (ticks 0.1, 1, 10, 100)', () => {
  const { svg, d } = drawn(0.05, { over: { scale: 'log' } });
  const zero = d.fractionsNow.findIndex(v => v === 0);
  assert.ok(zero > 0, 'at u = 0.05 the high levels are empty');
  assert.equal(Number(bars(svg)[zero].attrs.height), 0);
  assert.ok(dots(svg).some(c => c.attrs.visibility === 'hidden'), 'an unseen level has no dot');
  assert.equal(bars(svg).filter(b => Number(b.attrs.height) > 0).length, d.fractionsNow.filter(v => v >= 0.001).length, 'the same data range as before: 0.1 percent up');
  const f = frameOf(plots(svg)[0]), h = Number(f.attrs.height);
  const n0 = bars(svg)[0];
  assert.ok(Math.abs(Number(n0.attrs.height) / h - (Math.log10(d.fractionsNow[0]) + 3) / 3) < 0.006);
  const ticks = svg.children.filter(n => n.tag === 'text' && Number(n.attrs.x) === 462 && Number(n.attrs.y) < 250).map(n => n.textContent);
  assert.deepEqual(ticks, ['0.1', '1', '10', '100'], 'log ticks in percent');
  assert.ok(!texts(svg).some(t => t === '0.001' || t === '0.01'), 'no fraction ticks');
});

test('the fit line shows only when the fit is ready, and in the log view it is straight (one ratio per step)', () => {
  const ready = drawn(1, { over: { scale: 'log' } });
  assert.equal(ready.d.fit.ready, true);
  assert.equal(fitLine(ready.svg).attrs.visibility, 'visible');
  const pts = fitLine(ready.svg).attrs.d.match(/-?\d+(\.\d+)?/g).map(Number);
  const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1);
  const slope = (ys[1] - ys[0]) / (xs[1] - xs[0]);
  for (let i = 2; i < xs.length; i++) assert.ok(Math.abs((ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1]) - slope) < 0.05, `segment ${i}`);
  const early = drawn(1, { sweeps: 10 });
  assert.equal(early.d.fit.ready, false);
  assert.equal(fitLine(early.svg).attrs.visibility, 'hidden');
});

test('changing the scale rebuilds the histogram axes once; the grid, bars and dots keep their identity; frame() does not rebuild', () => {
  const { svg, scene, snap } = drawn(1);
  const rects = grid(svg).children;
  const s2 = state(1, { scale: 'log' });
  scene.render(s2, derive(s2, { snapshot: snap, points: [] }), snap);
  assert.deepEqual(grid(svg).children, rects);
  assert.equal(bars(svg).length, 13);
  assert.equal(groups(svg, 'hist').length, 1);
  assert.equal(plots(svg).length, 2, 'two plots, not three');
  assert.ok(texts(svg).includes('0.1'));
  const s3 = state(1);
  scene.render(s3, derive(s3, { snapshot: snap, points: [] }), snap);
  assert.ok(!texts(svg).includes('0.1'));
  assert.equal(texts(svg).filter(t => t === 'Percent of atoms').length, 1, 'no axis title left behind by the earlier scale');
});

test('the energy-against-kT plot: the classical line, your points as squares at (kT, u), a hollow marker at (kT, u) when the fit is ready; NO quantized curve', () => {
  const pts = [{ u: 0.5, kT: 0.8 }, { u: 2, kT: 2.2 }];
  const { svg, d, s } = drawn(1, { points: pts });
  const p = plots(svg)[1], f = frameOf(p);
  const fx = Number(f.attrs.x), fy = Number(f.attrs.y), fw = Number(f.attrs.width), fh = Number(f.attrs.height);
  const sq = p.children.filter(n => n.tag === 'rect' && cls(n).includes('student'));
  assert.equal(sq.length, 2);
  sq.forEach((r, i) => {
    assert.ok(Math.abs(Number(r.attrs.x) + Number(r.attrs.width) / 2 - (fx + pts[i].kT / 5 * fw)) < 0.02, 'x is kT');
    assert.ok(Math.abs(Number(r.attrs.y) + Number(r.attrs.height) / 2 - (fy + fh - pts[i].u / 5 * fh)) < 0.02, 'y is u');
  });
  const ring = p.children.filter(n => n.tag === 'rect' && cls(n).includes('now-fit'));
  assert.equal(ring.length, 1, 'the measurement not yet recorded is ONE square');
  const mid = (n) => [Number(n.attrs.x) + Number(n.attrs.width) / 2, Number(n.attrs.y) + Number(n.attrs.height) / 2];
  assert.ok(Math.abs(mid(ring[0])[0] - (fx + d.fit.kT / 5 * fw)) < 0.02);
  assert.ok(Math.abs(mid(ring[0])[1] - (fy + fh - s.e / 5 * fh)) < 0.02);
  assert.ok(cls(ring[0]).includes('pending'), 'hollow: the not-yet-recorded style');
  assert.ok(!cls(ring[0]).includes('ring') && !cls(ring[0]).includes('student'), 'neither the stage 3 ring nor a recorded (filled) point');
  const lines = p.children.filter(n => cls(n).includes('classical'));
  assert.equal(lines.length, 1);
  assert.ok(lines[0].attrs['stroke-dasharray']);
  for (const n of svg.children.concat(...plots(svg).map(g => g.children))) assert.ok(!cls(n).includes('quantum'), 'the quantized curve is not drawn in stage 1');
  assert.ok(!svg.children.some(n => n.tag === 'path' && n.attrs.d && /C\d/.test(n.attrs.d)));
});

test('the hollow marker is absent when the fit is not ready, the legend says "your points" only when a square is drawn', () => {
  const none = drawn(1, { sweeps: 10 });
  assert.equal(plots(none.svg)[1].children.filter(n => cls(n).includes('now-fit')).length, 0);
  assert.ok(!texts(none.svg).includes('your points'));
  const some = drawn(1, { points: [{ u: 1, kT: 1.4 }] });
  assert.ok(texts(some.svg).includes('your points'));
  const off = drawn(1, { points: [{ u: 4, kT: 5.6 }] });
  assert.ok(!texts(off.svg).includes('your points'), 'a point off the plot is not a legend entry');
  assert.ok(!texts(off.svg).some(t => /Off the plot at right/i.test(t)), 'the old note is gone');
});

test('no NaN or Infinity ever reaches the figure, whatever the points are', () => {
  const bad = [{ u: NaN, kT: 1 }, { u: 1, kT: Infinity }, { u: -Infinity, kT: NaN }, null, {}, { u: 1 }];
  const { svg, scene, snap, s, d } = drawn(1);
  scene.render(s, { ...d, points: bad }, snap);     // the store never holds these, but the figure must not trust its caller
  const all = [];
  const walk = (n) => { all.push(n); n.children.forEach(walk); };
  walk(svg);
  for (const n of all) for (const [k, v] of Object.entries(n.attrs)) assert.ok(!/NaN|Infinity|undefined/.test(v), `${n.tag} ${k}="${v}"`);
  for (const t of texts(svg)) assert.ok(!/NaN|Infinity|undefined/.test(t), t);
});

test('the axis labels name their units: kT in ε on the x axis, u in ε on the y axis, and the histogram counts atoms', () => {
  const { svg } = drawn(1);
  const all = JSON.stringify(svg.children.filter(n => n.tag === 'g').flatMap(function walk(n) { return [n, ...n.children.flatMap(walk)]; }).map(n => n.textContent || '')) + svg.children.map(n => n.textContent || '').join('|');
  assert.ok(all.includes('Temperature kT (ε)'), 'x axis of the energy plot');
  assert.ok(all.includes('Energy per atom u (ε)'), 'y axis of the energy plot');
});

test('stage 1 has no theory in it: scene1.js does not touch the closed forms, and solid.js still has no exp or log', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const scene = readFileSync(join(here, '..', 'src', 'scene1.js'), 'utf8');
  assert.ok(!/meanEnergy|heatCapacity|levelProb|molarC/.test(scene.replace(/\/\/.*$/gm, '')), 'no closed form in the stage 1 figure');
  assert.ok(!/Math\.(exp|expm1)/.test(scene), 'and no exponential: the line is the fitted r to the power n');
  for (const f of ['scene1.js', 'controls1.js', 'solid.js', 'runner.js']) {      // not even in a comment: no closed-form result (the temperature at u = 4) in a stage 1 file
    const src = readFileSync(join(here, '..', 'src', f), 'utf8');
    assert.ok(!/kT is about|4\.48|about 4\.5\b/.test(src), `${f} quotes a closed-form temperature`);
  }
  assert.ok(!/Math\.(exp|log|pow)|kT|boltzmann/i.test(readFileSync(join(here, '..', 'src', 'solid.js'), 'utf8')));
});

test('SCENE1_TRACKS: the hollow marker stands at the height of the state\'s energy per atom whenever the fit is ready, at u = 4 too (the measured kT is on the 0 to 5 axis)', () => {
  const t = SCENE1_TRACKS.find(x => x.sel === 'rect.now-fit');
  assert.equal(t.measure, 'cy');
  for (const u of [0.05, 1, 3, 4]) {
    const { svg, d } = drawn(u);
    assert.equal(d.fit.ready, true);
    const ring = plots(svg)[1].children.find(n => cls(n).includes('now-fit'));
    assert.ok(ring, `u = ${u}: drawn (kT = ${d.fit.kT})`);
    assert.ok(Math.abs(Number(ring.attrs.y) + Number(ring.attrs.height) / 2 - t.want({ e: u, ready: true })) < 0.02, `u = ${u}`);
  }
  const hot = drawn(4);
  assert.ok(hot.d.fit.kT > 4 && hot.d.fit.kT < 5, `kT = ${hot.d.fit.kT}`);
  assert.ok(!texts(hot.svg).some(x => /off (the|this) plot/i.test(x)), 'nothing to say: the marker is on the plot');
  assert.equal(t.want({ e: 4, ready: true }), 544 - 4 / 5 * 190, 'energy axis 0 to 5');
  assert.equal(t.want({ e: 1, ready: false }), null);
});

test('the kT axis and the energy axis both run 0 to 5 epsilon (as on stage 2): ticks, the classical line corner to corner, squares at kT / 5 and u / 5', () => {
  const { svg } = drawn(1);
  const labels = texts(svg).filter(t => /^[0-5]$/.test(t));
  assert.ok(['0', '1', '2', '3', '4', '5'].every(t => labels.includes(t)), `ticks ${labels}`);
  assert.ok(svg.children.some(n => n.tag === 'text' && n.textContent === '5' && Number(n.attrs.x) === 462 && Number(n.attrs.y) > 354 && Number(n.attrs.y) < 549), 'a y tick 5 on the energy plot');
  const p = plots(svg)[1], f = frameOf(p);
  const line = p.children.find(n => cls(n).includes('classical'));
  const fh = Number(f.attrs.height), fw = Number(f.attrs.width);
  assert.ok(Math.abs(Number(line.attrs.y1) - (Number(f.attrs.y) + fh)) < 0.02, 'starts at the origin');
  assert.ok(Math.abs(Number(line.attrs.y2) - Number(f.attrs.y)) < 0.02, 'reaches the top of the 0 to 5 energy axis');
  assert.ok(Math.abs(Number(line.attrs.x2) - (Number(f.attrs.x) + fw)) < 0.02, 'at kT = 5, the right edge: the same corner');
});

test('a recorded point outside the axes is counted in ONE note beside the plot\'s legend ("N of your points off this plot"), and only then; a point inside makes no note', () => {
  assert.equal(scene1OffText(2), '2 of your points off this plot');
  const one = drawn(1, { points: [{ u: 1, kT: 1.4 }] });
  assert.ok(!texts(one.svg).some(t => /off this plot/.test(t)));
  const two = drawn(1, { points: [{ u: 1, kT: 1.4 }, { u: 4, kT: 5.2 }, { u: 3, kT: 7 }] });
  const notes = two.svg.children.filter(n => n.tag === 'text' && /off this plot/.test(n.textContent));
  assert.equal(notes.length, 1);
  assert.equal(notes[0].textContent, '2 of your points off this plot');
  assert.equal(Number(notes[0].attrs.x), 670, 'in the legend\'s second column');
  assert.ok(Number(notes[0].attrs.y) > 314 && Number(notes[0].attrs.y) < 354, 'between the legend rows and the frame');
  assert.ok(texts(two.svg).includes('your points'), 'the point inside is still a legend entry');
  const again = [];
  for (let i = 0; i < 5; i++) { two.scene.render(two.s, two.d, two.snap); again.push(two.svg.children.filter(n => n.tag === 'text' && /off this plot/.test(n.textContent)).length); }
  assert.deepEqual(again, [1, 1, 1, 1, 1], 're-rendering never stacks notes');
});

test('the figure carries no per-render growth: ten renders leave the same number of top-level elements', () => {
  const { svg, scene, snap, s, d } = drawn(1, { points: [{ u: 1, kT: 1.4 }] });
  const n = svg.children.length;
  for (let i = 0; i < 10; i++) scene.render(s, d, snap);
  assert.equal(svg.children.length, n);
});

test('the histogram axis says "Percent of atoms" on both scales, never "Fraction"', () => {
  for (const scale of ['linear', 'log']) {
    const { svg } = drawn(1, { over: { scale } });
    assert.equal(texts(svg).filter(t => t === 'Percent of atoms').length, 1, scale);
    assert.ok(!texts(svg).some(t => /fraction/i.test(t)), scale);
  }
});

test('the fitted line stands at the fitted share in percent: at n = 0 it is n0 / (sweeps x 400) of the atoms, on the linear and the log axis', () => {
  for (const scale of ['linear', 'log']) {
    const { svg, d, snap } = drawn(1, { over: { scale } });
    assert.equal(d.fit.ready, true);
    const f = frameOf(plots(svg)[0]), top = Number(f.attrs.y), h = Number(f.attrs.height);
    const pct = 100 * d.fit.n0 / (snap.accSweeps * 400);
    const want = scale === 'log' ? top + h - Math.log10(pct / 0.1) / 3 * h : top + h - pct / 100 * h;
    const y0 = Number(fitLine(svg).attrs.d.match(/^M[-\d.]+ ([-\d.]+)/)[1]);
    assert.ok(Math.abs(y0 - want) < 0.05, `${scale}: ${y0} vs ${want}`);
  }
});

test('stage 1 draws the current measurement as a HOLLOW SQUARE in the size family of "your points" (filled = recorded, hollow = not yet), never as the stage 3 ring; the legend swatch matches', () => {
  const { svg } = drawn(1, { points: [{ u: 1, kT: 1.4 }] });
  const p = plots(svg)[1];
  const now = p.children.find(n => cls(n).includes('now-fit'));
  const rec = p.children.find(n => cls(n).includes('student'));
  assert.equal(now.tag, 'rect');
  assert.equal(rec.tag, 'rect');
  assert.ok(Number(now.attrs.width) >= Number(rec.attrs.width) && Number(now.attrs.width) <= Number(rec.attrs.width) + 4, 'a little larger than a recorded square, so a recorded one under it still shows');
  const all = [];
  const walk = (n) => { all.push(n); n.children.forEach(walk); };
  walk(svg);
  assert.ok(!all.some(n => cls(n).includes('ring')), 'no ring anywhere in stage 1: the ring means "largest miss" on stage 3');
  const sw = all.filter(n => cls(n).includes('pending') && n !== now);
  assert.equal(sw.length, 1, 'one legend swatch');
  assert.equal(sw[0].tag, 'rect', 'a square swatch');
  assert.ok(texts(svg).includes('this measurement'), 'the legend text is unchanged');
});

test('stylesheet: .pending markers are hollow (fill none, so they differ from the filled recorded squares without colour) and drawn in the recorded squares\' green', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'styles.css'), 'utf8');
  const rule = /\.plot \.marker\.pending, \.legend \.marker\.pending \{([^}]*)\}/.exec(css);
  assert.ok(rule, 'a rule for .marker.pending in the plot and in the legend');
  assert.match(rule[1], /fill: none;/);
  const student = /\.plot \.marker\.student, \.legend \.marker\.student \{[^}]*fill: (#[0-9a-f]{6});/.exec(css)[1];
  assert.match(rule[1], new RegExp(`stroke: ${student};`), 'same colour as the recorded squares');
  assert.match(rule[1], /stroke-width: [3-9]/, 'a thick outline');
});
