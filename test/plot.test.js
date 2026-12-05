import test from 'node:test';
import assert from 'node:assert/strict';
import { stubElement, installSvgDocument } from './stub-dom.js';
import { createPlot, plotTick, PLOT_TEXT, PLOT_TICK_GAP } from '../src/plot.js';

installSvgDocument();

const FRAME = { x: 100, y: 20, width: 400, height: 200 };
function make(extra = {}) {
  const svg = stubElement('svg');
  const plot = createPlot(svg, {
    ...FRAME, xRange: [0, 10], yRange: [0, 5], xTicks: [0, 5, 10], yTicks: [0, 2.5, 5],
    xLabel: 'x axis', yLabel: 'y axis', ...extra
  });
  return { svg, plot };
}
const cls = (n) => (n.attrs.class || '').split(/\s+/);
const group = (svg) => svg.children.find(n => n.tag === 'g' && cls(n).includes('plot'));
const texts = (svg) => svg.children.filter(n => n.tag === 'text');
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('X and Y map the range ends to the frame edges (Y is flipped)', () => {
  const { plot } = make();
  near(plot.X(0), 100); near(plot.X(10), 500); near(plot.X(5), 300);
  near(plot.Y(0), 220); near(plot.Y(5), 20);
});

test('logY maps decades to evenly spaced Y', () => {
  const { plot } = make({ yRange: [0.001, 1], yTicks: [0.001, 0.01, 0.1, 1], logY: true });
  const ys = [0.001, 0.01, 0.1, 1].map(plot.Y);
  near(ys[0], 220); near(ys[3], 20);
  near(ys[1] - ys[0], ys[2] - ys[1]); near(ys[2] - ys[1], ys[3] - ys[2]);
});

test('exactly one top-level group, class g plot, holds the frame', () => {
  const { svg } = make();
  const groups = svg.children.filter(n => n.tag === 'g');
  assert.equal(groups.length, 1);
  assert.deepEqual(cls(groups[0]).slice(0, 2), ['g', 'plot']);
  const rect = groups[0].children.find(n => n.tag === 'rect');
  assert.equal(rect.attrs.x, '100'); assert.equal(rect.attrs.width, '400');
  assert.equal(rect.attrs.height, '200');
});

test('every text is a direct child of parent, class t, >= 16 units, none inside the group', () => {
  const { svg, plot } = make();
  plot.legend([{ kind: 'line', cls: 'a', label: 'A' }], 100, 300);
  const all = [];
  (function walk(n) { for (const c of n.children) { if (c.tag === 'text') all.push(c); walk(c); } })(svg);
  assert.equal(all.length, texts(svg).length);
  assert.ok(all.length >= 6);
  for (const n of all) {
    assert.ok(cls(n).includes('t'));
    assert.ok(Number(n.attrs['font-size']) >= 16);
  }
  assert.equal(PLOT_TEXT >= 16, true);
  const walkTexts = (n) => n.children.some(c => c.tag === 'text' || walkTexts(c));
  assert.equal(walkTexts(group(svg)), false);
});

test('one text per tick with the expected label; ticks outside the frame text rows', () => {
  const { svg } = make();
  const labels = texts(svg).map(n => n.textContent);
  for (const l of ['0', '5', '10', '2.5', 'x axis', 'y axis']) assert.ok(labels.includes(l), l);
  assert.equal(labels.length, 3 + 3 + 2);
  const bottom = FRAME.y + FRAME.height;
  const xt = texts(svg).filter(n => n.attrs['text-anchor'] === 'middle' && ['0', '5', '10'].includes(n.textContent));
  assert.equal(xt.length, 3);
  for (const n of xt) {
    const x = Number(n.attrs.x);
    assert.ok(x >= FRAME.x && x <= FRAME.x + FRAME.width);
    assert.ok(Number(n.attrs.y) - PLOT_TEXT >= bottom + PLOT_TICK_GAP - 1e-9 - 4);
  }
  const yt = texts(svg).filter(n => n.attrs['text-anchor'] === 'end');
  assert.equal(yt.length, 3);
  for (const n of yt) assert.ok(Number(n.attrs.x) < FRAME.x);
  const yl = texts(svg).find(n => n.textContent === 'y axis');
  assert.match(yl.attrs.transform, /^rotate\(-90 /);
  assert.ok(Number(yl.attrs.x) < Math.min(...yt.map(n => Number(n.attrs.x))));
  const xl = texts(svg).find(n => n.textContent === 'x axis');
  assert.ok(Number(xl.attrs.y) > Math.max(...xt.map(n => Number(n.attrs.y))));
});

test('curve breaks at NaN and at out-of-range samples, never writes NaN or Infinity', () => {
  const { svg, plot } = make();
  const p = plot.curve(x => (x < 1 ? 99 : (x > 4 && x < 5 ? NaN : (x > 8 ? Infinity : 2))), 'c1', true);
  const d = p.attrs.d;
  assert.ok(d.split('M').length - 1 > 1, d);
  assert.ok(!/NaN|Infinity/.test(d));
  assert.equal(p.attrs['stroke-dasharray'] !== undefined, true);
  assert.ok(group(svg).children.includes(p));
  for (const [px, py] of [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]])) {
    assert.ok(px >= 100 && px <= 500 && py >= 20 && py <= 220, d);
  }
  assert.equal(plot.curve(x => 2, 'c2').attrs['stroke-dasharray'], undefined);
});

test('logY curve treats values <= 0 as out of range', () => {
  const { plot } = make({ yRange: [0.001, 1], yTicks: [0.001, 1], logY: true });
  const p = plot.curve(x => (x < 5 ? 0 : 0.1), 'c');
  assert.ok(!/NaN|Infinity/.test(p.attrs.d));
  assert.equal(p.attrs.d.split('M').length - 1, 1);
});

test('markers: every shape is a distinct element or path; out of range or non-finite gives null', () => {
  const { svg, plot } = make();
  const sig = ['circle', 'square', 'triangle', 'diamond', 'cross'].map(s => {
    const m = plot.marker(5, 2, s, 'm', 5);
    assert.ok(group(svg).children.includes(m));
    return m.tag + ':' + (m.attrs.d || '');
  });
  assert.equal(new Set(sig).size, 5);
  assert.equal(plot.marker(11, 2, 'circle', 'm', 5), null);
  assert.equal(plot.marker(5, 6, 'circle', 'm', 5), null);
  assert.equal(plot.marker(NaN, 2, 'circle', 'm', 5), null);
  assert.equal(plot.marker(5, Infinity, 'circle', 'm', 5), null);
});

test('line takes data coordinates and is kept inside the frame', () => {
  const { svg, plot } = make();
  const l = plot.line(0, 0, 10, 5, 'l', true);
  assert.equal(l.attrs.x1, '100'); assert.equal(l.attrs.y1, '220');
  assert.equal(l.attrs.x2, '500'); assert.equal(l.attrs.y2, '20');
  assert.ok(group(svg).children.includes(l));
  const c = plot.line(-10, 0, 10, 0, 'l');
  assert.equal(c.attrs.x1, '100');
  assert.equal(plot.line(0, 9, 10, 9, 'l'), null);
  assert.equal(plot.line(NaN, 0, 1, 1, 'l'), null);
});

test('legend: swatches in top-level g.legend groups, texts outside them, >= 6 right of swatch', () => {
  const { svg, plot } = make();
  const items = [
    { kind: 'line', cls: 'a', dashed: true, label: 'one' },
    { kind: 'marker', cls: 'b', shape: 'square', label: 'two' }
  ];
  plot.legend(items, 120, 300);
  const legs = svg.children.filter(n => n.tag === 'g' && cls(n).includes('legend'));
  assert.equal(legs.length, 2);
  for (const g of legs) assert.ok(cls(g).includes('g'));
  const lt = texts(svg).filter(n => ['one', 'two'].includes(n.textContent));
  assert.equal(lt.length, 2);
  assert.ok(Number(lt[0].attrs.x) - 120 >= 28 + 6);
  assert.ok(Number(lt[1].attrs.x) > Number(lt[0].attrs.x));            // one row, left to right
  assert.equal(lt[0].attrs.y, lt[1].attrs.y);
  plot.clear();
  plot.legend(items, 120, 300, true);
  const st = texts(svg).filter(n => ['one', 'two'].includes(n.textContent));
  assert.ok(Number(st[1].attrs.y) > Number(st[0].attrs.y));            // stacked
  assert.equal(st[0].attrs.x, st[1].attrs.x);
});

test('clear removes curves, lines, markers and legends but keeps frame, grid, ticks and axis labels', () => {
  const { svg, plot } = make();
  const baseG = group(svg).children.length, baseSvg = svg.children.length;
  plot.curve(x => 1, 'c'); plot.line(0, 1, 5, 1, 'l'); plot.marker(1, 1, 'circle', 'm');
  plot.legend([{ kind: 'line', cls: 'a', label: 'L' }], 0, 300);
  assert.ok(group(svg).children.length > baseG);
  plot.clear();
  assert.equal(group(svg).children.length, baseG);
  assert.equal(svg.children.length, baseSvg);
  assert.ok(texts(svg).some(n => n.textContent === 'x axis'));
  assert.ok(!texts(svg).some(n => n.textContent === 'L'));
  plot.clear();   // idempotent
  assert.equal(svg.children.length, baseSvg);
});

test('plotTick: 3 significant digits, no trailing zeros, true minus, never negative zero', () => {
  assert.equal(plotTick(0), '0');
  assert.equal(plotTick(-0), '0');
  assert.equal(plotTick(0.001), '0.001');
  assert.equal(plotTick(1.5), '1.5');
  assert.equal(plotTick(1300), '1300');
  assert.equal(plotTick(-2), '\u22122');
  assert.equal(plotTick(1.23456), '1.23');
  assert.equal(plotTick(NaN), '');
});

test('clear works on nodes that only have parentNode (the real DOM has no .parent)', () => {
  const { svg, plot } = make();
  const baseG = group(svg).children.length, baseSvg = svg.children.length;
  plot.curve(x => 1, 'c'); plot.line(0, 1, 5, 1, 'l'); plot.marker(1, 1, 'circle', 'm');
  plot.legend([{ kind: 'line', cls: 'a', label: 'L' }], 0, 300);
  const poison = (n) => { delete n.parent; for (const c of n.children) poison(c); };
  poison(svg);
  plot.clear();
  assert.equal(group(svg).children.length, baseG);
  assert.equal(svg.children.length, baseSvg);
});
