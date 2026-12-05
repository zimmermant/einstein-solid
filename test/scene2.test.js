import test from 'node:test';
import assert from 'node:assert/strict';
import { stubElement, installSvgDocument } from './stub-dom.js';
import { createScene2, sceneLadderY, SCENE_TRACKS, scene2OffShort, scene2OffLong, scene2OffLongCap } from '../src/scene2.js';
import { derive, percentText } from '../src/physics.js';
import { levelProb } from '../src/einstein.js';
import { nb } from './nb.js';

installSvgDocument();

function draw(s, student) {
  const svg = stubElement('svg');
  createScene2(svg).render(s, derive(s), student);
  return svg;
}
const texts = (svg) => svg.children.filter(n => n.tag === 'text');
const cls = (n) => (n.attrs.class || '').split(/\s+/);
const find = (svg, tag, c) => svg.children.flatMap(n => (n.tag === 'g' ? n.children : [n])).filter(n => n.tag === tag && cls(n).includes(c));
const plotGroups = (svg) => svg.children.filter(n => n.tag === 'g' && cls(n).includes('plot'));

test('the ladder has nine level labels n = 0 to n = 8, one percentage per level equal to levelProb(n, kT)', () => {
  for (const t of [0.05, 0.5, 1, 2.5, 4]) {
    const svg = draw({ t });
    const labels = texts(svg).map(n => n.textContent).filter(x => /^n = \d$/.test(x));
    assert.deepEqual(labels, Array.from({ length: 9 }, (_, n) => `n = ${n}`));
    for (let n = 0; n < 9; n++) {
      const label = texts(svg).find(x => x.textContent === `n = ${n}`);
      const pct = texts(svg).find(x => x.attrs.x === '300' && Number(x.attrs.y) === Number(label.attrs.y));
      assert.ok(pct, `no percentage beside level ${n}`);
      assert.equal(pct.textContent, percentText(levelProb(n, t)), `level ${n} at kT = ${t}`);
    }
  }
});

test('hand-derived percentages at kT = 1 ε: 63.2, 23.3, 8.6 ... and "< 0.1 %" for level 8', () => {
  const svg = draw({ t: 1 });
  const pcts = texts(svg).filter(x => x.attrs.x === '300' && x.textContent.includes('%')).map(x => x.textContent);
  assert.deepEqual(pcts, [nb('63.2~%'), nb('23.3~%'), nb('8.6~%'), nb('3.1~%'), nb('1.2~%'), nb('0.4~%'), nb('0.2~%'), nb('0.1~%'), nb('< 0.1~%')]);
});

test('the kT marker sits at the ladder height of energy min(kT, 8) and moves with kT', () => {
  for (const t of [0.05, 1, 2.5, 4]) {
    const [m] = find(draw({ t }), 'line', 'ktmark');
    assert.ok(m, 'the marker exists');
    assert.ok(cls(m).includes('g'), 'it is a top-level graphic');
    assert.ok(Math.abs(Number(m.attrs.y1) - sceneLadderY(Math.min(t, 8))) < 1e-6, `kT = ${t}`);
    assert.equal(m.attrs.y1, m.attrs.y2);
    assert.ok(m.attrs['stroke-dasharray'], 'dashed');
  }
  assert.ok(sceneLadderY(1) > sceneLadderY(2), 'higher energy is higher on the page');
  assert.equal(sceneLadderY(0), 548);
  assert.equal(sceneLadderY(8), 76);
});

test('the kT label follows the marker, in an x gutter no level label or percentage uses', () => {
  const svg = draw({ t: 3 });
  const kt = texts(svg).filter(x => x.textContent === 'kT');
  assert.equal(kt.length, 1);
  assert.equal(Number(kt[0].attrs.y), sceneLadderY(3) + 5);
  const others = texts(svg).filter(x => /^n = |%/.test(x.textContent));
  assert.ok(others.length === 18 && others.every(x => x.attrs.x !== kt[0].attrs.x));
});

test('every ladder rung, bar and the marker are in top-level g elements; every text has class t and size 16', () => {
  const svg = draw({ t: 1 });
  const ladder = svg.children.find(n => n.tag === 'g' && cls(n).includes('ladder'));
  assert.equal(ladder.children.filter(n => n.tag === 'line').length, 9);
  assert.equal(ladder.children.filter(n => n.tag === 'rect').length, 9);
  for (const n of svg.children) if (n.tag === 'line' || n.tag === 'rect') assert.ok(cls(n).includes('g'), `a loose ${n.tag} outside any g`);
  for (const n of texts(svg)) {
    assert.ok(cls(n).includes('t'));
    assert.ok(Number(n.attrs['font-size']) >= 16);
  }
  const widths = ladder.children.filter(n => n.tag === 'rect').map(n => Number(n.attrs.width));
  assert.ok(widths[0] > widths[1] && widths[1] > widths[2], 'bars shrink up the ladder');
  assert.ok(Math.abs(widths[0] - 0.63212 * 170) < 0.01);
});

test('two plots: each has the quantized curve, a dashed classical line and a current marker at (kT, value)', () => {
  const svg = draw({ t: 1 });
  const [p1, p2] = plotGroups(svg);
  assert.equal(plotGroups(svg).length, 2);
  for (const p of [p1, p2]) {
    assert.ok(p.children.some(n => n.tag === 'path' && cls(n).includes('quantum')));
    assert.ok(p.children.some(n => n.tag === 'line' && cls(n).includes('classical') && n.attrs['stroke-dasharray']));
    assert.equal(p.children.filter(n => n.tag === 'circle' && cls(n).includes('now')).length, 1);
  }
  const dot = (p, c) => p.children.find(n => n.tag === 'circle' && cls(n).includes(c));
  assert.equal(Number(dot(p1, 'now-e').attrs.cx), 470 + 470 / 4);          // kT = 1 on an axis 0 to 4 across 470 units
  assert.equal(Number(dot(p2, 'now-c').attrs.cx), 470 + 470 / 4);
  assert.ok(Number(dot(p1, 'now-e').attrs.cy) > 54 && Number(dot(p1, 'now-e').attrs.cy) < 244);
  const labels = texts(svg).map(n => n.textContent);
  for (const l of ['Temperature kT (ε)', 'Average energy ⟨E⟩ (ε)', 'Heat capacity C (k)']) assert.ok(labels.includes(l), l);
});

test('no student points: no squares anywhere, and no "your points" legend', () => {
  for (const student of [undefined, null, {}, { points: [], pairs: [] }]) {
    const svg = draw({ t: 1 }, student);
    for (const p of plotGroups(svg)) assert.equal(p.children.filter(n => n.tag === 'rect' && cls(n).includes('student')).length, 0);
    assert.ok(!texts(svg).some(n => /your points|from your points/.test(n.textContent)));
  }
});

test('student points are squares at (kT, u) on the average-energy plot, pairs squares at (kT, C) on the heat-capacity plot', () => {
  const student = { points: [{ u: 0.5, kT: 0.8 }, { u: 2, kT: 2.2 }], pairs: [{ kT: 1.5, C: 0.7 }] };
  const svg = draw({ t: 1 }, student);
  const [p1, p2] = plotGroups(svg);
  const sq = (p) => p.children.filter(n => n.tag === 'rect' && cls(n).includes('student'));
  assert.equal(sq(p1).length, 2);
  assert.equal(sq(p2).length, 1);
  const centre = (n) => [Number(n.attrs.x) + Number(n.attrs.width) / 2, Number(n.attrs.y) + Number(n.attrs.height) / 2];
  const [cx, cy] = centre(sq(p1)[0]);
  assert.ok(Math.abs(cx - (470 + 0.8 * 470 / 4)) < 0.01);
  assert.ok(Math.abs(cy - (54 + 190 - 0.5 / 4 * 190)) < 0.01, 'u = 0.5 on an axis 0 to 4 across 190 units');
  const [qx, qy] = centre(sq(p2)[0]);
  assert.ok(Math.abs(qx - (470 + 1.5 * 470 / 4)) < 0.01);
  assert.ok(Math.abs(qy - (354 + 190 - 0.7 / 1.1 * 190)) < 0.01);
  const labels = texts(svg).map(n => n.textContent);
  assert.ok(labels.includes('your points') && labels.includes('from your points'));
});

test('render replaces the figure: no stale elements after a second render', () => {
  const svg = stubElement('svg');
  const sc = createScene2(svg);
  sc.render({ t: 1 });
  const n = svg.children.length;
  sc.render({ t: 2 });
  assert.equal(svg.children.length, n);
  sc.render({ t: 2 }, undefined, { points: [{ u: 1, kT: 1 }], pairs: [] });
  sc.render({ t: 2 });
  assert.equal(svg.children.length, n);
});

test('SCENE_TRACKS: the plot markers follow kT along the axis, the ladder marker up the energy scale', () => {
  assert.equal(SCENE_TRACKS.length, 3);
  const [e, c, k] = SCENE_TRACKS;
  assert.deepEqual([e.sel, e.measure, e.key, e.origin, e.pxPerUnit], ['circle.now-e', 'cx', 't', 470, 117.5]);
  assert.deepEqual([c.sel, c.measure, c.key, c.origin, c.pxPerUnit], ['circle.now-c', 'cx', 't', 470, 117.5]);
  assert.deepEqual([k.sel, k.measure, k.key, k.origin, k.pxPerUnit], ['line.ktmark', 'cy', 't', 548, -59]);
});

test('the student argument is validated: malformed or missing is none; nothing but finite numbers reaches the figure', () => {
  const junk = [42, 'x', [], { points: 'a', pairs: 5 }, { points: [null, {}, { u: 1 }, { u: NaN, kT: 1 }, { u: 1, kT: Infinity }], pairs: [null, { kT: 1 }, { kT: NaN, C: 1 }, { kT: 1, C: NaN }] }];
  for (const student of junk) {
    const svg = draw({ t: 1 }, student);
    const all = [];
    const walk = (n) => { all.push(n); n.children.forEach(walk); };
    walk(svg);
    for (const n of all) for (const [k, v] of Object.entries(n.attrs)) assert.ok(!/NaN|Infinity|undefined/.test(v), `${n.tag} ${k}="${v}" with ${JSON.stringify(student)}`);
    for (const p of plotGroups(svg)) assert.equal(p.children.filter(n => n.tag === 'rect' && cls(n).includes('student')).length, 0);
    assert.ok(!texts(svg).some(n => /your points/.test(n.textContent)), 'no legend entry for nothing');
  }
});

test('the "your points" legend entries appear only for squares that are drawn (a point beyond kT = 4 is not drawn, and is no legend entry)', () => {
  const off = draw({ t: 1 }, { points: [{ u: 4, kT: 4.4 }], pairs: [{ kT: 1, C: 5 }] });
  assert.ok(!texts(off).some(n => n.textContent === 'your points' || n.textContent === 'from your points'));
  const on = draw({ t: 1 }, { points: [{ u: 4, kT: 4.4 }, { u: 1, kT: 1.4 }], pairs: [] });
  assert.ok(texts(on).some(n => n.textContent === 'your points'));
  assert.ok(!texts(on).some(n => n.textContent === 'from your points'));
});

test('student squares outside a plot\'s axes are not silent: each plot says how many it left out, only when it left some out, beside its legend', () => {
  const none = draw({ t: 1 }, { points: [{ u: 1, kT: 1.4 }], pairs: [{ kT: 1, C: 0.5 }] });
  assert.ok(!texts(none).some(n => /off this plot/.test(n.textContent)), 'nothing dropped, no note');
  // some drawn, some dropped: the short note beside the "your points" entry of each plot
  const some = draw({ t: 1 }, { points: [{ u: 1, kT: 1.4 }, { u: 4, kT: 4.4 }, { u: 3, kT: 6 }], pairs: [{ kT: 1, C: 0.5 }, { kT: 5, C: 0.9 }, { kT: 1, C: 7 }, { kT: 9, C: 1 }] });
  const notes = texts(some).filter(n => /off this plot/.test(n.textContent));
  assert.deepEqual(notes.map(n => n.textContent), [scene2OffShort(2), scene2OffShort(3)], 'energy plot first, capacity plot second');
  assert.deepEqual(notes.map(n => Number(n.attrs.x)), [812, 812]);
  assert.ok(Number(notes[0].attrs.y) > 14 && Number(notes[0].attrs.y) < 54, 'beside the energy plot\'s second legend row');
  assert.ok(Number(notes[1].attrs.y) > 314 && Number(notes[1].attrs.y) < 354, 'beside the capacity plot\'s second legend row');
  assert.ok(texts(some).some(n => n.textContent === 'your points') && texts(some).some(n => n.textContent === 'from your points'));
  // nothing drawn at all: no legend entry, the whole sentence stands in its place
  const all = draw({ t: 1 }, { points: [{ u: 4, kT: 4.4 }], pairs: [{ kT: 1, C: 5 }, { kT: 2, C: 5 }] });
  const long = texts(all).filter(n => /off this plot/.test(n.textContent)).map(n => n.textContent);
  assert.deepEqual(long, [scene2OffLong(1), scene2OffLongCap(2)]);
  assert.equal(scene2OffLong(1), nb('1 of your points off this plot (kT above 4~ε)'));
  assert.equal(scene2OffLongCap(2), '2 of your points off this plot');
  assert.equal(scene2OffShort(7), '7 off this plot');
  for (const n of texts(all).filter(t => /off this plot/.test(t.textContent))) assert.ok(Number(n.attrs.x) >= 600 && Number(n.attrs.x) + n.textContent.length * 7.6 <= 945, `"${n.textContent}" fits to the right edge`);
});

test('stage 2 validates the student argument: anything that is not finite numbers is treated as absent, never drawn, never counted as dropped', () => {
  const bad = draw({ t: 1 }, { points: [{ u: NaN, kT: 1 }, { u: 1, kT: Infinity }, null, {}, { u: 1 }, 'x', { u: '1', kT: '1' }], pairs: [{ kT: NaN, C: 1 }, { kT: 1 }, null, { kT: 1, C: Infinity }] });
  assert.equal(find(bad, 'rect', 'student').length + plotGroups(bad).flatMap(g => g.children).filter(n => cls(n).includes('student')).length, 0);
  assert.ok(!texts(bad).some(n => /off this plot|your points/.test(n.textContent)), 'invalid entries are not points at all');
  for (const junk of [undefined, null, 5, 'x', [], { points: 3, pairs: 'y' }]) {
    const svg = draw({ t: 1 }, junk);
    assert.ok(!texts(svg).some(n => /off this plot|your points/.test(n.textContent)));
  }
});

// ---- final review: the capacity plot says why it shows no heat capacity ----------------------------------------------------
import { SCENE2_NEED_GAP, SCENE2_NEED_TWO } from '../src/scene2.js';
import { PAIR_MIN_GAP } from '../src/points.js';

test('capacity plot, no pair: 0 or 1 recorded points ask for 2 in stage 1; 2 or more points with no pair say they need PAIR_MIN_GAP in kT (from PAIR_MIN_GAP)', () => {
  assert.equal(SCENE2_NEED_TWO, 'record 2 points in stage 1');
  assert.equal(SCENE2_NEED_GAP, nb(`need two points ${PAIR_MIN_GAP.toFixed(2)}~ε apart in kT`));
  const say = (student) => texts(draw({ t: 1 }, student)).map(n => n.textContent).filter(x => x === SCENE2_NEED_TWO || x === SCENE2_NEED_GAP);
  assert.deepEqual(say(undefined), [SCENE2_NEED_TWO]);
  assert.deepEqual(say({ points: [], pairs: [] }), [SCENE2_NEED_TWO]);
  assert.deepEqual(say({ points: [{ u: 1, kT: 1.4 }], pairs: [] }), [SCENE2_NEED_TWO]);
  assert.deepEqual(say({ points: [{ u: 1, kT: 1.4 }, { u: 1.05, kT: 1.45 }], pairs: [] }), [SCENE2_NEED_GAP]);
  assert.deepEqual(say({ points: [{ u: 1, kT: 1.4 }, { u: 1.05, kT: 1.45 }, { u: 3, kT: 1.46 }], pairs: [] }), [SCENE2_NEED_GAP]);
  // with a pair (drawn or off the plot) there is something else to say, or nothing
  assert.deepEqual(say({ points: [{ u: 1, kT: 1.4 }, { u: 2, kT: 2 }], pairs: [{ kT: 1.7, C: 0.5 }] }), []);
  assert.deepEqual(say({ points: [{ u: 1, kT: 1.4 }, { u: 4, kT: 4.4 }], pairs: [{ kT: 5, C: 0.5 }] }), []);
});

test('the capacity plot\'s reason sits beside its legend (in the row of the "from your points" entry), right of the "current kT" entry, inside the figure', () => {
  for (const student of [undefined, { points: [{ u: 1, kT: 1.4 }, { u: 1.05, kT: 1.45 }], pairs: [] }]) {
    const n = texts(draw({ t: 1 }, student)).find(x => x.textContent === SCENE2_NEED_TWO || x.textContent === SCENE2_NEED_GAP);
    assert.equal(Number(n.attrs.x), 600);
    assert.ok(Number(n.attrs.y) > 314 && Number(n.attrs.y) < 354, 'in the capacity plot\'s second legend row');
    assert.ok(Number(n.attrs.x) + n.textContent.length * 9.5 <= 955, `"${n.textContent}" ends inside the 960 units`);
  }
});

test('the energy plot never says it (only the capacity plot has pairs)', () => {
  for (const student of [undefined, { points: [{ u: 1, kT: 1.4 }], pairs: [] }]) {
    const hits = texts(draw({ t: 1 }, student)).filter(x => x.textContent === SCENE2_NEED_TWO || x.textContent === SCENE2_NEED_GAP);
    assert.equal(hits.length, 1);
    assert.ok(Number(hits[0].attrs.y) > 314);
  }
});
