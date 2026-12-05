import { el, clear, text, COLORS } from './svg.js';
import { createPlot } from './plot.js';
import { meanEnergy, heatCapacity } from './einstein.js';
import { derive, LADDER_LEVELS, percentText, PAIR_GAP_TEXT, AXIS_KT_MAX, AXIS_E_MAX } from './physics.js';

// Stage 2's figure: one oscillator. viewBox 960 x 600, shown 740 px wide (scale 0.77), so every text is 16 units
// (12.3 px). Left: the energy ladder n = 0 .. 8 with a bar and a percentage per level and a dashed kT marker on the same
// energy scale. Right: two plots, the average energy and the heat capacity against kT, each with the quantized curve,
// the classical line and a marker at the current kT, plus the student's recorded points as squares when given.
//
// WHERE EVERY LABEL LIVES (the browser harness measures only `text.t` and TOP-LEVEL `.g`, as bounding rectangles):
//   x   0 -  84  the level labels "n = j", right-aligned at x = 78, left of the ladder
//   x  88 - 264  the ladder: ONE top-level group (rungs and bars) and the kT marker (a top-level dashed line), both only
//                inside this span, so no text can touch them whatever kT is
//   x 270 - 290  the "kT" label, in a gutter of its own: it follows the marker's height, and no other text uses these x
//   x 300 - 362  the percentages, left-aligned at x = 300, right of the ladder
//   x 396 - 412  the plots' rotated y-axis labels; x 412 - 464 their tick labels; x >= 470 the plot frames
//   Every other text (headings, the note under the ladder, legends, ticks) has a place no other text or graphic uses.
// Positions are plain numbers; the student's points come through render's third argument (validated by sceneStudent).
const SCENE2_TEXT = 16;
const SCENE2_LADDER_Y0 = 548;       // y of level n = 0; one epsilon of energy is SCENE2_LADDER_STEP units higher
const SCENE2_LADDER_STEP = 59;      // level n = 8 is then at y = 76
const SCENE2_LADDER_X0 = 88;
const SCENE2_LADDER_X1 = 264;
const SCENE2_BAR_MAX = 170;         // bar length for a chance of 1
const SCENE2_BAR_H = 16;
const SCENE2_LABEL_X = 78;
const SCENE2_KT_X = 270;
const SCENE2_PCT_X = 300;
const SCENE2_PLOT_LEFT = 470;
const SCENE2_PLOT_W = 470;
const SCENE2_PLOT_H = 190;
const SCENE2_PLOT1_TOP = 54;
const SCENE2_PLOT2_TOP = 354;
const SCENE2_LEGEND_DX = 170;       // second legend column
const SCENE2_LEGEND_ROW = 24;
const SCENE2_STUDENT_R = 5;
const SCENE2_NOW_R = 6;
const SCENE2_NOTE_X = 812;          // the off-plot note, right of the legend entry ("your points" ends near x 780, "slope of each pair" near x 805), or at the second column when that entry is absent
const SCENE2_CHORD_LEGEND_X = 790;  // the chord's legend entry, under the energy plot on the x-axis label's line, right of that label (that label ends near x 775; this entry ends near x 940)
const SCENE2_CHORD_LEGEND_Y = SCENE2_PLOT1_TOP + SCENE2_PLOT_H + 41;   // mid-line of the x label's text (baseline 290)
const SCENE2_CHORD_MID_R = 3.5;

// The off-plot notes: a student point outside a plot's axes is not drawn, so the plot says how many. Short, because the legend rows leave
// about 130 units at the right: with a "your points" entry the note is "N off this plot" beside it, without one the whole sentence stands alone (from x 600, in the row's free space).
export const scene2OffShort = (n) => `${n} off this plot`;
export const scene2OffLong = (n) => `${n} of your points off this plot (kT above ${AXIS_KT_MAX}\u00a0ε)`;
// The capacity plot with no heat capacity at all (no pair): why. Two recorded points are needed, at least PAIR_MIN_GAP apart in kT.
export const SCENE2_NEED_GAP = `need two points ${PAIR_GAP_TEXT} apart in kT`;
export const SCENE2_NEED_TWO = 'record 2 points in stage 1';
export const scene2OffLongCap = (n) => `${n} of your points off this plot`;      // the energy plot's sentence without the kT detail

// y of an energy on the ladder (in epsilon). The kT marker sits at min(kT, 8).
export function sceneLadderY(e) {
  return SCENE2_LADDER_Y0 - e * SCENE2_LADDER_STEP;
}

// What the harness's SIM.tracks must say (test/harness.test.js compares the two tables on every state of the grid): the
// element matching `sel` is painted with its `measure` at origin + pxPerUnit x the input `key`. The current-kT marker on
// each plot follows kT along the axis; the ladder's marker follows kT up the energy scale.
export const SCENE_TRACKS = [
  { sel: 'circle.now-e', key: 't', measure: 'cx', origin: SCENE2_PLOT_LEFT, pxPerUnit: SCENE2_PLOT_W / AXIS_KT_MAX },
  { sel: 'circle.now-c', key: 't', measure: 'cx', origin: SCENE2_PLOT_LEFT, pxPerUnit: SCENE2_PLOT_W / AXIS_KT_MAX },
  { sel: 'line.ktmark', key: 't', measure: 'cy', origin: SCENE2_LADDER_Y0, pxPerUnit: -SCENE2_LADDER_STEP }
];

const sceneRound = (v) => Math.round(v * 1000) / 1000;

// A figure text: the kit's halo text with class t, which is what the harness measures.
function sceneText(svg, x, y, str, opts = {}) {
  const node = text(svg, sceneRound(x), sceneRound(y), str, { size: SCENE2_TEXT, ...opts });
  node.setAttribute('class', 't');
  return node;
}

function sceneLadder(svg, d, t) {
  const g = el('g', { class: 'g ladder' }, svg);
  for (let n = 0; n < LADDER_LEVELS; n++) {
    const y = sceneRound(sceneLadderY(n));
    el('line', { class: 'rung', x1: SCENE2_LADDER_X0, y1: y, x2: SCENE2_LADDER_X1, y2: y, stroke: COLORS.rung, 'stroke-width': 1.5 }, g);
    el('rect', {
      class: `bar bar${n}`, x: SCENE2_LADDER_X0, y: sceneRound(y - SCENE2_BAR_H / 2), width: sceneRound(d.levels[n] * SCENE2_BAR_MAX),
      height: SCENE2_BAR_H, fill: COLORS.bar, stroke: COLORS.quantum, 'stroke-width': 1.5
    }, g);
  }
  // The dashed kT marker on the same energy scale, a top-level line of its own so the harness tracks it.
  const ky = sceneRound(sceneLadderY(Math.min(t, 8)));
  el('line', {
    class: 'g ktmark', x1: SCENE2_LADDER_X0, y1: ky, x2: SCENE2_LADDER_X1, y2: ky,
    stroke: COLORS.now, 'stroke-width': 3, 'stroke-dasharray': '8 5'
  }, svg);
  sceneText(svg, SCENE2_KT_X, ky + 5, 'kT', { fill: COLORS.now, weight: 700 });
  for (let n = 0; n < LADDER_LEVELS; n++) {
    const y = sceneLadderY(n);
    sceneText(svg, SCENE2_LABEL_X, y + 5, `n = ${n}`, { anchor: 'end' });
    sceneText(svg, SCENE2_PCT_X, y + 5, percentText(d.levels[n]));
  }
}

// The note beside the second legend row: n points were left out, drawn how many were drawn.
function sceneOffNote(svg, y0, n, drawn, long) {
  if (n <= 0) return;
  const y = y0 + SCENE2_LEGEND_ROW + 5;
  if (drawn > 0) sceneText(svg, SCENE2_NOTE_X, y, scene2OffShort(n));
  else sceneText(svg, SCENE2_PLOT_LEFT + SCENE2_LEGEND_DX - 40, y, long(n));
}

// One legend entry at (x, y); the plot's legend() lays out a whole row by a rough character width, so each entry is placed alone.
function sceneLegend(plot, item, col, row, y0) {
  plot.legend([item], SCENE2_PLOT_LEFT + col * SCENE2_LEGEND_DX, y0 + row * SCENE2_LEGEND_ROW);
}

// The student argument is untrusted: anything that is not { points: [{ u, kT }], pairs: [{ kT, C, lo?, hi? }] } of finite numbers is treated as none, so
// no NaN or Infinity can reach the figure.
const sceneFinite = (v) => typeof v === 'number' && Number.isFinite(v);
// A pair's two points are optional: both must be { u, kT } of finite numbers, else the pair draws its square but no chord.
const sceneEnd = (e) => !!e && typeof e === 'object' && sceneFinite(e.u) && sceneFinite(e.kT);
function sceneStudent(student) {
  const list = (a, ok) => (Array.isArray(a) ? a.filter(p => p && typeof p === 'object' && ok(p)).map(p => ({ ...p })) : []);
  const src = student && typeof student === 'object' ? student : {};
  return {
    points: list(src.points, p => sceneFinite(p.u) && sceneFinite(p.kT)),
    pairs: list(src.pairs, p => sceneFinite(p.kT) && sceneFinite(p.C)).map(p => (sceneEnd(p.lo) && sceneEnd(p.hi) ? p : { ...p, lo: null, hi: null }))
  };
}

function sceneEnergyPlot(svg, s, d, points, pairs) {
  const plot = createPlot(svg, {
    x: SCENE2_PLOT_LEFT, y: SCENE2_PLOT1_TOP, width: SCENE2_PLOT_W, height: SCENE2_PLOT_H, xRange: [0, AXIS_KT_MAX], yRange: [0, AXIS_E_MAX],
    xTicks: [0, 1, 2, 3, 4, 5], yTicks: [0, 1, 2, 3, 4, 5], xLabel: 'Temperature kT (ε)', yLabel: 'Average energy ⟨E⟩ (ε)'
  });
  plot.curve(meanEnergy, 'quantum');
  plot.line(0, 0, AXIS_E_MAX, AXIS_E_MAX, 'classical', true);
  // Each pair's chord (the two recorded points the capacity square below is the slope between), under the squares, with an
  // open mark at its midpoint: that mark is directly above the pair's square on the shared kT axis.
  let chords = 0;
  for (const p of pairs) {
    if (!p.lo || !p.hi) continue;
    if (plot.line(p.lo.kT, p.lo.u, p.hi.kT, p.hi.u, 'chord')) chords++;
  }
  for (const p of pairs) if (p.lo && p.hi) plot.marker((p.lo.kT + p.hi.kT) / 2, (p.lo.u + p.hi.u) / 2, 'circle', 'chord-mid', SCENE2_CHORD_MID_R);
  let drawn = 0;
  for (const p of points) if (plot.marker(p.kT, p.u, 'square', 'student', SCENE2_STUDENT_R)) drawn++;
  plot.marker(s.t, d.meanE, 'circle', 'now now-e', SCENE2_NOW_R);
  const top = 14;
  sceneLegend(plot, { kind: 'line', cls: 'quantum', label: 'quantized curve' }, 0, 0, top);
  sceneLegend(plot, { kind: 'line', cls: 'classical', dashed: true, label: 'classical, ⟨E⟩ = kT' }, 1, 0, top);
  sceneLegend(plot, { kind: 'marker', shape: 'circle', cls: 'now', label: 'current kT' }, 0, 1, top);
  if (drawn > 0) sceneLegend(plot, { kind: 'marker', shape: 'square', cls: 'student', label: 'your points' }, 1, 1, top);
  if (chords > 0) plot.legend([{ kind: 'line', cls: 'chord', label: 'pair used below' }], SCENE2_CHORD_LEGEND_X, SCENE2_CHORD_LEGEND_Y);
  sceneOffNote(svg, top, points.length - drawn, drawn, scene2OffLong);
}

function sceneCapacityPlot(svg, s, d, pairs, nPoints) {
  const plot = createPlot(svg, {
    x: SCENE2_PLOT_LEFT, y: SCENE2_PLOT2_TOP, width: SCENE2_PLOT_W, height: SCENE2_PLOT_H, xRange: [0, AXIS_KT_MAX], yRange: [0, 1.1],
    xTicks: [0, 1, 2, 3, 4, 5], yTicks: [0, 0.5, 1], xLabel: 'Temperature kT (ε)', yLabel: 'Heat capacity C (k)'
  });
  plot.curve(heatCapacity, 'quantum');
  plot.line(0, 1, AXIS_KT_MAX, 1, 'classical', true);
  let drawn = 0;
  for (const p of pairs) if (plot.marker(p.kT, p.C, 'square', 'student', SCENE2_STUDENT_R)) drawn++;
  plot.marker(s.t, d.C, 'circle', 'now now-c', SCENE2_NOW_R);
  const top = SCENE2_PLOT2_TOP - 40;
  sceneLegend(plot, { kind: 'line', cls: 'quantum', label: 'quantized curve' }, 0, 0, top);
  sceneLegend(plot, { kind: 'line', cls: 'classical', dashed: true, label: 'classical, C = k' }, 1, 0, top);
  sceneLegend(plot, { kind: 'marker', shape: 'circle', cls: 'now', label: 'current kT' }, 0, 1, top);
  if (drawn > 0) sceneLegend(plot, { kind: 'marker', shape: 'square', cls: 'student', label: 'slope of each pair' }, 1, 1, top);
  sceneOffNote(svg, top, pairs.length - drawn, drawn, scene2OffLongCap);
  // no pair at all: say why, where the "slope of each pair" entry would be (the same place the whole-sentence off note uses)
  if (pairs.length === 0) sceneText(svg, SCENE2_PLOT_LEFT + SCENE2_LEGEND_DX - 40, top + SCENE2_LEGEND_ROW + 5, nPoints >= 2 ? SCENE2_NEED_GAP : SCENE2_NEED_TWO);
}

// svgEl: the stage's <svg>. render(s, d, student): s the state, d = derive(s) (computed when omitted), student the optional
// { points: [{ u, kT }], pairs: [{ kT, C, lo, hi }] }: squares on the average-energy plot at (kT, u) and on the heat-capacity plot at
// (kT, C), and for a pair with finite lo and hi ({ u, kT }) a chord lo to hi with a mark at its midpoint on the energy plot; none are drawn when it is absent or empty. The figure is rebuilt each time (it is small).
export function createScene2(svgEl) {
  return {
    render(s, d = derive(s), student = null) {
      const { points, pairs } = sceneStudent(student);
      clear(svgEl);
      sceneText(svgEl, 6, 26, 'Energy ladder and chance of each level', { weight: 600 });
      sceneText(svgEl, SCENE2_PCT_X, 52, 'Chance', { weight: 600 });
      sceneLadder(svgEl, d, s.t);
      sceneText(svgEl, 6, 584, 'Each step up the ladder is one unit, ε');
      sceneEnergyPlot(svgEl, s, d, points, pairs);
      sceneCapacityPlot(svgEl, s, d, pairs, points.length);
    }
  };
}
