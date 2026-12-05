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
  assert.equal(Number(dot(p1, 'now-e').attrs.cx), 470 + 470 / 5);          // kT = 1 on an axis 0 to 5 across 470 units
  assert.equal(Number(dot(p2, 'now-c').attrs.cx), 470 + 470 / 5);
  assert.ok(Number(dot(p1, 'now-e').attrs.cy) > 54 && Number(dot(p1, 'now-e').attrs.cy) < 244);
  const labels = texts(svg).map(n => n.textContent);
  for (const l of ['Temperature kT (ε)', 'Average energy ⟨E⟩ (ε)', 'Heat capacity C (k)']) assert.ok(labels.includes(l), l);
});

test('no student points: no squares anywhere, and no "your points" legend', () => {
  for (const student of [undefined, null, {}, { points: [], pairs: [] }]) {
    const svg = draw({ t: 1 }, student);
    for (const p of plotGroups(svg)) assert.equal(p.children.filter(n => n.tag === 'rect' && cls(n).includes('student')).length, 0);
    assert.ok(!texts(svg).some(n => /your points|slope of each pair/.test(n.textContent)));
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
  assert.ok(Math.abs(cx - (470 + 0.8 * 470 / 5)) < 0.01);
  assert.ok(Math.abs(cy - (54 + 190 - 0.5 / 5 * 190)) < 0.01, 'u = 0.5 on an axis 0 to 5 across 190 units');
  const [qx, qy] = centre(sq(p2)[0]);
  assert.ok(Math.abs(qx - (470 + 1.5 * 470 / 5)) < 0.01);
  assert.ok(Math.abs(qy - (354 + 190 - 0.7 / 1.1 * 190)) < 0.01);
  const labels = texts(svg).map(n => n.textContent);
  assert.ok(labels.includes('your points') && labels.includes('slope of each pair'));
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
  assert.deepEqual([e.sel, e.measure, e.key, e.origin, e.pxPerUnit], ['circle.now-e', 'cx', 't', 470, 94]);
  assert.deepEqual([c.sel, c.measure, c.key, c.origin, c.pxPerUnit], ['circle.now-c', 'cx', 't', 470, 94]);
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

test('the "your points" legend entries appear only for squares that are drawn (a point beyond kT = 5 is not drawn, and is no legend entry)', () => {
  const off = draw({ t: 1 }, { points: [{ u: 4, kT: 5.4 }], pairs: [{ kT: 1, C: 5 }] });
  assert.ok(!texts(off).some(n => n.textContent === 'your points' || n.textContent === 'slope of each pair'));
  const on = draw({ t: 1 }, { points: [{ u: 4, kT: 4.4 }, { u: 1, kT: 1.4 }], pairs: [] });
  assert.ok(texts(on).some(n => n.textContent === 'your points'));
  assert.ok(!texts(on).some(n => n.textContent === 'slope of each pair'));
});

test('student squares outside a plot\'s axes are not silent: each plot says how many it left out, only when it left some out, beside its legend', () => {
  const none = draw({ t: 1 }, { points: [{ u: 1, kT: 1.4 }], pairs: [{ kT: 1, C: 0.5 }] });
  assert.ok(!texts(none).some(n => /off this plot/.test(n.textContent)), 'nothing dropped, no note');
  // some drawn, some dropped: the short note beside the "your points" entry of each plot
  const some = draw({ t: 1 }, { points: [{ u: 1, kT: 1.4 }, { u: 4, kT: 5.4 }, { u: 3, kT: 6 }], pairs: [{ kT: 1, C: 0.5 }, { kT: 5.5, C: 0.9 }, { kT: 1, C: 7 }, { kT: 9, C: 1 }] });
  const notes = texts(some).filter(n => /off this plot/.test(n.textContent));
  assert.deepEqual(notes.map(n => n.textContent), [scene2OffShort(2), scene2OffShort(3)], 'energy plot first, capacity plot second');
  assert.deepEqual(notes.map(n => Number(n.attrs.x)), [812, 812]);
  assert.ok(Number(notes[0].attrs.y) > 14 && Number(notes[0].attrs.y) < 54, 'beside the energy plot\'s second legend row');
  assert.ok(Number(notes[1].attrs.y) > 314 && Number(notes[1].attrs.y) < 354, 'beside the capacity plot\'s second legend row');
  assert.ok(texts(some).some(n => n.textContent === 'your points') && texts(some).some(n => n.textContent === 'slope of each pair'));
  // nothing drawn at all: no legend entry, the whole sentence stands in its place
  const all = draw({ t: 1 }, { points: [{ u: 4, kT: 5.4 }], pairs: [{ kT: 1, C: 5 }, { kT: 2, C: 5 }] });
  const long = texts(all).filter(n => /off this plot/.test(n.textContent)).map(n => n.textContent);
  assert.deepEqual(long, [scene2OffLong(1), scene2OffLongCap(2)]);
  assert.equal(scene2OffLong(1), nb('1 of your points off this plot (kT above 5~ε)'));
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
  assert.deepEqual(say({ points: [{ u: 1, kT: 1.4 }, { u: 4, kT: 5.4 }], pairs: [{ kT: 5.5, C: 0.5 }] }), []);
});

test('the capacity plot\'s reason sits beside its legend (in the row of the "slope of each pair" entry), right of the "current kT" entry, inside the figure', () => {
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

// ---- one set of axes on stages 1 and 2 (2026-12-05) ----------------------------------------------------------------------------
import { createScene1 } from '../src/scene1.js';
import { AXIS_KT_MAX, AXIS_E_MAX, derive as deriveShare } from '../src/physics.js';
import { settled, SHARE_SEED, SHARE_SWEEPS } from './share.js';
import { DEFAULTS } from '../src/state.js';

test('the shared axis constants: kT 0 to 5 epsilon and energy 0 to 5 epsilon', () => {
  assert.equal(AXIS_KT_MAX, 5);
  assert.equal(AXIS_E_MAX, 5);
});

test('stage 2: both plots run kT 0 to 5 (ticks 0 to 5), the energy plot energy 0 to 5, the capacity plot 0 to 1.1; a point at kT 4.5 is ON both plots, one at kT 5.5 is off', () => {
  const svg = draw({ t: 1 }, { points: [{ u: 4.5, kT: 4.5 }], pairs: [{ kT: 4.5, C: 0.9 }] });
  const [p1, p2] = plotGroups(svg);
  const sq = (p) => p.children.filter(n => n.tag === 'rect' && cls(n).includes('student'));
  assert.equal(sq(p1).length, 1);
  assert.equal(sq(p2).length, 1);
  assert.ok(!texts(svg).some(n => /off this plot/.test(n.textContent)), 'on the plot: no note');
  const [a] = sq(p1);
  assert.ok(Math.abs(Number(a.attrs.x) + 5 - (470 + 4.5 / 5 * 470)) < 0.01, 'x');
  assert.ok(Math.abs(Number(a.attrs.y) + 5 - (54 + 190 - 4.5 / 5 * 190)) < 0.01, 'y on 0 to 5');
  for (const p of [p1, p2]) {
    const line = p.children.find(n => cls(n).includes('classical'));
    assert.ok(Math.abs(Number(line.attrs.x2) - 940) < 0.02, 'the classical line runs to kT = 5');
  }
  const ticks = texts(svg).map(n => n.textContent).filter(t => /^[0-5]$/.test(t));
  assert.equal(ticks.filter(t => t === '5').length, 3, 'a 5 on both x axes and on the energy y axis');
  const off = draw({ t: 1 }, { points: [{ u: 1, kT: 1.4 }, { u: 2, kT: 5.5 }], pairs: [{ kT: 1, C: 0.5 }, { kT: 5.5, C: 0.5 }] });
  assert.equal(texts(off).filter(n => /off this plot/.test(n.textContent)).length, 2);
});

test('stages 1 and 2 draw the same kT and energy axes: one (kT, u) point lands at the same place in both frames, with the same tick labels', () => {
  const svg1 = stubElement('svg');
  const sc1 = createScene1(svg1);
  const snap = settled(SHARE_SEED, SHARE_SWEEPS, 1);
  const s1 = { ...DEFAULTS, stage: '1', e: 1 };
  sc1.render(s1, deriveShare(s1, { snapshot: snap, points: [{ u: 3.2, kT: 4.4 }] }), snap);
  const svg2 = draw({ t: 1 }, { points: [{ u: 3.2, kT: 4.4 }], pairs: [] });
  const plot1 = svg1.children.filter(n => n.tag === 'g' && cls(n).includes('plot'))[1];
  const plot2 = plotGroups(svg2)[0];
  const frac = (p) => {
    const f = p.children.find(n => cls(n).includes('plot-frame'));
    const r = p.children.find(n => n.tag === 'rect' && cls(n).includes('student'));
    return [(Number(r.attrs.x) + 5 - Number(f.attrs.x)) / Number(f.attrs.width), 1 - (Number(r.attrs.y) + 5 - Number(f.attrs.y)) / Number(f.attrs.height)];
  };
  const [a, b] = [frac(plot1), frac(plot2)];
  assert.ok(Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(a[1] - b[1]) < 1e-3, `${a} vs ${b}`);
  const tickTexts = (svg) => svg.children.filter(n => n.tag === 'text' && /^[0-5]$/.test(n.textContent) && Number(n.attrs.y) > 0).length;
  assert.ok(tickTexts(svg1) >= 12 && tickTexts(svg2) >= 12);
});

// ---- the chord: the picture says which two points each heat-capacity square comes from (2026-12-05) ----------------------------------
import { pairCapacities } from '../src/points.js';

const P2 = [{ u: 0.5, kT: 0.8 }, { u: 2, kT: 2.2 }, { u: 3, kT: 3.4 }];
const withPairs = (points) => ({ points, pairs: pairCapacities(points).pairs });
const sqOf = (p) => p.children.filter(n => n.tag === 'rect' && cls(n).includes('student'));
const centreX = (n) => Number(n.attrs.x) + Number(n.attrs.width) / 2;
const centreY = (n) => Number(n.attrs.y) + Number(n.attrs.height) / 2;
const chordsOf = (p) => p.children.filter(n => n.tag === 'line' && cls(n).includes('chord'));
const midsOf = (p) => p.children.filter(n => n.tag === 'circle' && cls(n).includes('chord-mid'));

test('the energy plot draws one chord (a straight segment lo to hi) and one midpoint mark per pair, inside its own plot group', () => {
  const svg = draw({ t: 1 }, withPairs(P2));
  const [p1, p2] = plotGroups(svg);
  assert.equal(chordsOf(p1).length, 2);
  assert.equal(midsOf(p1).length, 2);
  assert.equal(chordsOf(p2).length + midsOf(p2).length, 0, 'nothing on the capacity plot');
  assert.equal(svg.children.filter(n => n.tag === 'line' && cls(n).includes('chord')).length, 0, 'none outside the plot group');
  const [c] = chordsOf(p1);
  assert.ok(Math.abs(Number(c.attrs.x1) - (470 + 0.8 * 94)) < 0.01 && Math.abs(Number(c.attrs.y1) - (244 - 0.5 / 5 * 190)) < 0.01, 'starts at the lower point');
  assert.ok(Math.abs(Number(c.attrs.x2) - (470 + 2.2 * 94)) < 0.01 && Math.abs(Number(c.attrs.y2) - (244 - 2 / 5 * 190)) < 0.01, 'ends at the upper point');
  const [m] = midsOf(p1);
  assert.ok(Math.abs(Number(m.attrs.cx) - (470 + 1.5 * 94)) < 0.01 && Math.abs(Number(m.attrs.cy) - (244 - 1.25 / 5 * 190)) < 0.01, 'at the middle of the chord');
});

test('each chord is drawn under the recorded squares, and its midpoint mark sits directly above its heat-capacity square (same x on the shared kT axis)', () => {
  const svg = draw({ t: 1 }, withPairs(P2));
  const [p1, p2] = plotGroups(svg);
  const order = p1.children;
  const lastChord = Math.max(...chordsOf(p1).map(n => order.indexOf(n)));
  const firstSquare = Math.min(...sqOf(p1).map(n => order.indexOf(n)));
  assert.ok(lastChord < firstSquare, 'chords first, squares on top');
  const mids = midsOf(p1).map(n => Number(n.attrs.cx)).sort((a, b) => a - b);
  const caps = sqOf(p2).map(centreX).sort((a, b) => a - b);
  assert.equal(mids.length, 2);
  assert.equal(caps.length, 2);
  for (let i = 0; i < 2; i++) assert.ok(Math.abs(mids[i] - caps[i]) < 0.01, `pair ${i}: ${mids[i]} vs ${caps[i]}`);
});

test('no chord with zero or one point, or when the points are too close in kT to pair', () => {
  for (const points of [[], [P2[0]], [{ u: 1, kT: 1.4 }, { u: 1.05, kT: 1.45 }]]) {
    const svg = draw({ t: 1 }, withPairs(points));
    for (const p of plotGroups(svg)) assert.equal(chordsOf(p).length + midsOf(p).length, 0, JSON.stringify(points));
    assert.ok(!texts(svg).some(n => n.textContent === 'pair used below'));
  }
});

test('a chord that leaves the axes is clipped to the frame; a midpoint beyond them is not drawn; a chord wholly outside is not drawn (and no NaN)', () => {
  const pair = (lo, hi) => ({ kT: (lo.kT + hi.kT) / 2, C: (hi.u - lo.u) / (hi.kT - lo.kT), lo, hi });
  const half = pair({ u: 4, kT: 4 }, { u: 4.5, kT: 5.6 });          // midpoint kT 4.8 inside, upper point beyond kT 5
  const mid = pair({ u: 4, kT: 4.9 }, { u: 4.5, kT: 6.5 });         // midpoint kT 5.7 beyond the axis
  const out = pair({ u: 7, kT: 5.5 }, { u: 8, kT: 6.5 });           // everything beyond
  const above = pair({ u: 3, kT: 1 }, { u: 6.4, kT: 2 });           // upper point above u = 5, midpoint u = 4.7 on the plot
  const svg = draw({ t: 1 }, { points: [], pairs: [half, mid, out, above] });
  const [p1] = plotGroups(svg);
  assert.equal(chordsOf(p1).length, 3, 'half, mid and above reach into the frame; out does not');
  for (const c of chordsOf(p1)) {
    for (const k of ['x1', 'x2']) assert.ok(Number(c.attrs[k]) >= 470 - 0.01 && Number(c.attrs[k]) <= 940 + 0.01, `${k} ${c.attrs[k]}`);
    for (const k of ['y1', 'y2']) assert.ok(Number(c.attrs[k]) >= 54 - 0.01 && Number(c.attrs[k]) <= 244 + 0.01, `${k} ${c.attrs[k]}`);
  }
  assert.equal(midsOf(p1).length, 2, 'half and above have their midpoint on the plot; mid and out do not');
  const all = [];
  const walk = (n) => { all.push(n); n.children.forEach(walk); };
  walk(svg);
  for (const n of all) for (const [k, v] of Object.entries(n.attrs)) assert.ok(!/NaN|Infinity|undefined/.test(v), `${n.tag} ${k}="${v}"`);
});

test('bad student input: pairs without lo and hi, or with NaN or non-numbers in them, still draw their squares but no chord and no midpoint mark, and no NaN appears', () => {
  const bad = [
    { kT: 1.5, C: 0.7 },
    { kT: 1.5, C: 0.7, lo: { u: 1, kT: 1 } },
    { kT: 1.5, C: 0.7, hi: { u: 1, kT: 2 } },
    { kT: 1.5, C: 0.7, lo: { u: NaN, kT: 1 }, hi: { u: 2, kT: 2 } },
    { kT: 1.5, C: 0.7, lo: { u: 1, kT: 1 }, hi: { u: 2, kT: Infinity } },
    { kT: 1.5, C: 0.7, lo: { u: '0', kT: 1 }, hi: { u: '1', kT: 2 } },    // strings would concatenate into a midpoint of 0.5
    { kT: 1.5, C: 0.7, lo: null, hi: 5 },
    { kT: 1.5, C: 0.7, lo: [], hi: 'x' }
  ];
  const svg = draw({ t: 1 }, { points: [], pairs: bad });
  const [p1, p2] = plotGroups(svg);
  assert.equal(sqOf(p2).length, bad.length, 'every pair is still a square on the capacity plot');
  assert.equal(chordsOf(p1).length + midsOf(p1).length, 0);
  assert.ok(!texts(svg).some(n => n.textContent === 'pair used below'));
  const all = [];
  const walk = (n) => { all.push(n); n.children.forEach(walk); };
  walk(svg);
  for (const n of all) for (const [k, v] of Object.entries(n.attrs)) assert.ok(!/NaN|Infinity|undefined/.test(v), `${n.tag} ${k}="${v}"`);
  // a good pair among the bad ones is still drawn
  const mixed = draw({ t: 1 }, { points: [], pairs: [bad[0], { kT: 1.5, C: 0.7, lo: { u: 1, kT: 1 }, hi: { u: 2, kT: 2 } }] });
  assert.equal(chordsOf(plotGroups(mixed)[0]).length, 1);
});

test('legends: the capacity squares are "slope of each pair"; the chord entry "pair used below" appears under the energy plot only while a chord is drawn', () => {
  const on = draw({ t: 1 }, withPairs(P2));
  const labels = texts(on).map(n => n.textContent);
  assert.ok(labels.includes('slope of each pair'));
  assert.ok(!labels.includes('from your points'));
  assert.equal(labels.filter(x => x === 'pair used below').length, 1);
  const chordLabel = texts(on).find(n => n.textContent === 'pair used below');
  assert.ok(Number(chordLabel.attrs.y) > 244 && Number(chordLabel.attrs.y) < 314, 'below the energy plot, above the capacity legend');
  assert.ok(Number(chordLabel.attrs.x) === 790 + 28 + 8 && Number(chordLabel.attrs.x) + 'pair used below'.length * 7.8 <= 960);
  const swatch = on.children.filter(n => n.tag === 'g' && cls(n).includes('legend')).find(g => g.children.some(c => cls(c).includes('chord')));
  assert.ok(swatch, 'a chord swatch in the legend');
  // points with no pair: your points, but no chord entry and no capacity entry
  const none = texts(draw({ t: 1 }, withPairs([P2[0]]))).map(n => n.textContent);
  assert.ok(none.includes('your points') && !none.includes('pair used below') && !none.includes('slope of each pair'));
  // pairs from outside the axes only: nothing drawn, no chord entry
  const offPair = { kT: 6, C: 0.5, lo: { u: 1, kT: 5.5 }, hi: { u: 2, kT: 6.5 } };
  const off = texts(draw({ t: 1 }, { points: [], pairs: [offPair] })).map(n => n.textContent);
  assert.ok(!off.includes('pair used below'));
});

test('the capacity legend\'s new wording leaves the off-plot note where it was: the entry ends before x 812 (by a 7.4-unit-per-character estimate), both on the same row', () => {
  const svg = draw({ t: 1 }, { points: [{ u: 1, kT: 1.4 }, { u: 3, kT: 6 }, { u: 2, kT: 2 }], pairs: [{ kT: 1, C: 0.5 }, { kT: 9, C: 1 }] });
  const label = texts(svg).find(n => n.textContent === 'slope of each pair');
  const note = texts(svg).filter(n => /off this plot/.test(n.textContent)).find(n => Number(n.attrs.y) > 314);
  assert.equal(Number(label.attrs.x), 640 + 28 + 8);
  assert.equal(label.attrs.y, note.attrs.y, 'same row');
  assert.ok(Number(label.attrs.x) + 'slope of each pair'.length * 7.4 <= Number(note.attrs.x), 'ends before the note starts');
});
