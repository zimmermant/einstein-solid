import { clear, text } from './svg.js';
import { createPlot } from './plot.js';
import { THREE_R, molarC, heatCapacity } from './einstein.js';
import { MATERIALS } from './data.js';
import { fmtFixed } from './format.js';
import { unitText } from './fields.js';
import { derive, MOLAR_DP, MOLAR_UNIT, PAIR_GAP_TEXT } from './physics.js';
import { scene2OffShort } from './scene2.js';

// Stage 3's figure: one plot of the molar heat capacity of real solids. viewBox 960 x 600, shown 740 px wide (scale 0.77), so
// every text is 16 units (12.3 px). One view of two, chosen by the `all` choice:
//   all = '0'  the selected material against T in kelvin, from 0 to its own tmax: its data in its own shape and colour, the Einstein
//              curve for its theta, the dashed 3R line, and a ring on the point the curve misses most (derive's `worst`).
//   all = '1'  every material against T/theta (each with its OWN stored theta), from 0 to 2.5: the one universal curve, the dashed 3R
//              line, the selected material's markers larger, and the student's heat capacities (pairs) as squares at (kT, 3R x C).
// The y axis is the same in both views and for every material: 0 to SCENE3_Y_MAX, a little above 3R and above every datum (lead's
// constant-pressure value at 300 K is above 3R), so switching material or view never rescales it.
//
// WHERE EVERY LABEL LIVES (the browser harness measures `text.t` and TOP-LEVEL `.g` as bounding rectangles):
//   the plot is ONE top-level group (frame, grid, curves, markers); the frame is SCENE3_FRAME and every text is outside it:
//   y ticks and the rotated y label left of the frame, x ticks and the x label under it, the legend in rows ABOVE it
//   (rows at y = 20, 44, 68; the frame starts at y = 90). A legend entry is a swatch (its own top-level g.legend) and a text to its right.
//   Entries are placed one by one at fixed x positions, so a label never depends on the length of another.
export const SCENE3_FRAME = { x: 96, y: 90, w: 840, h: 440 };
export const SCENE3_Y_MAX = 28;
export const SCENE3_X_ALL = 2.5;
export const SCENE3_RECORD_LINE = 'record points in stage 1 to see your solid here';
export const SCENE3_NEED_GAP = `need two points ${PAIR_GAP_TEXT} apart in kT`;      // points are recorded but no two are far enough apart in kT to make a heat capacity
export const SCENE3_OFF_LINE = 'your points are off this plot';
const SCENE3_TEXT = 16;
const SCENE3_ROW_Y = [20, 44, 68];
const SCENE3_R_SINGLE = 6;          // marker radius in the single view
const SCENE3_R_OTHER = 5;           // the materials that are not selected, in the all view
const SCENE3_R_SELECTED = 8;        // the selected material, in the all view
const SCENE3_R_RING = 12;
const SCENE3_R_STUDENT = 5;
const SCENE3_Y_TICKS = [0, 5, 10, 15, 20, 25];
const SCENE3_X_TICKS_ALL = [0, 0.5, 1, 1.5, 2, 2.5];

// Round ticks from 0 up to tmax: every 50 K for the metals (tmax 320), every 200 K for diamond (tmax 1300).
export function scene3Ticks(tmax) {
  const step = tmax <= 400 ? 50 : 200;
  const ticks = [];
  for (let v = 0; v <= tmax; v += step) ticks.push(v);
  return ticks;
}

function scene3Material(s) {
  return MATERIALS.find(m => m.key === s.mat) || MATERIALS[0];
}

function scene3Theta(s, m) {
  return s[`th${m.key}`];
}

// The data points of m that the view draws: all of them against T, those with T/theta <= 2.5 against T/theta. The points beyond
// the axis are filtered here (not drawn outside the frame and clipped).
function scene3Kept(s, m) {
  if (s.all !== '1') return m.points;
  const th = scene3Theta(s, m);
  return m.points.filter(([T]) => T / th <= SCENE3_X_ALL);
}

// What the harness's SIM.tracks must say (test/harness.test.js compares the two tables on every state of a grid): the first drawn
// marker of the selected material sits at the x of its first kept point, and is as wide as the view draws it. A state with no kept
// point wants null (the element must be absent).
export const SCENE3_TRACKS = [
  { sel: (s) => `.plot .marker.mat-${s.mat}`, measure: 'cx',
    want: (s) => {
      const m = scene3Material(s), first = scene3Kept(s, m)[0];
      if (!first) return null;
      const f = SCENE3_FRAME;
      return s.all === '1' ? f.x + first[0] / scene3Theta(s, m) / SCENE3_X_ALL * f.w : f.x + first[0] / m.tmax * f.w;
    } },
  { sel: (s) => `.plot .marker.mat-${s.mat}`, measure: 'width',
    want: (s) => (scene3Kept(s, scene3Material(s)).length ? 2 * (s.all === '1' ? SCENE3_R_SELECTED : SCENE3_R_SINGLE) : null) }
];

const scene3Round = (v) => Math.round(v * 1000) / 1000;

function scene3Text(svg, x, y, str, opts = {}) {
  const node = text(svg, scene3Round(x), scene3Round(y), str, { size: SCENE3_TEXT, ...opts });
  node.setAttribute('class', 't');
  return node;
}

function scene3Label(s, m) {
  if (s.all === '1') {
    return `All four materials: molar heat capacity against T/θ, the temperature divided by each material's own Einstein temperature. ` +
      `${m.name} is drawn larger. One universal Einstein curve, the 3R line, and your simulated solid when you have recorded points.`;
  }
  return `${m.name}: molar heat capacity against temperature in kelvin. Measured points, the Einstein curve for the chosen Einstein ` +
    `temperature, the 3R line, and a ring on the point the curve misses most.`;
}

// One legend entry at column x, row r (plot.legend places one item alone).
function scene3Legend(plot, item, x, row) {
  plot.legend([item], x, SCENE3_ROW_Y[row]);
}

const scene3ThreeR = () => `3R = ${unitText(fmtFixed(THREE_R, MOLAR_DP), MOLAR_UNIT)}`;

function scene3Single(svg, s, d, m) {
  const f = SCENE3_FRAME;
  const plot = createPlot(svg, {
    x: f.x, y: f.y, width: f.w, height: f.h, xRange: [0, m.tmax], yRange: [0, SCENE3_Y_MAX],
    xTicks: scene3Ticks(m.tmax), yTicks: SCENE3_Y_TICKS, xLabel: 'Temperature T (K)', yLabel: `Molar heat capacity C (${MOLAR_UNIT})`
  });
  const th = scene3Theta(s, m);
  plot.curve((T) => molarC(T, th), 'quantum');
  plot.line(0, THREE_R, m.tmax, THREE_R, 'classical', true);
  for (const [T, C] of m.points) plot.marker(T, C, m.shape, `mat-${m.key}`, SCENE3_R_SINGLE);
  if (d.worst) plot.marker(d.worst.T, d.worst.measured, 'circle', 'ring', SCENE3_R_RING);
  scene3Legend(plot, { kind: 'marker', shape: m.shape, cls: `mat-${m.key}`, label: `${m.name} data` }, 96, 0);
  scene3Legend(plot, { kind: 'line', cls: 'quantum', label: 'Einstein curve' }, 376, 0);
  scene3Legend(plot, { kind: 'line', cls: 'classical', dashed: true, label: scene3ThreeR() }, 656, 0);
  scene3Legend(plot, { kind: 'marker', shape: 'circle', cls: 'ring', label: 'largest miss' }, 96, 1);
}

function scene3All(svg, s, m, pairs, nPoints) {
  const f = SCENE3_FRAME;
  const plot = createPlot(svg, {
    x: f.x, y: f.y, width: f.w, height: f.h, xRange: [0, SCENE3_X_ALL], yRange: [0, SCENE3_Y_MAX],
    xTicks: SCENE3_X_TICKS_ALL, yTicks: SCENE3_Y_TICKS, xLabel: 'T/θ', yLabel: `Molar heat capacity C (${MOLAR_UNIT})`
  });
  plot.curve((x) => THREE_R * heatCapacity(x), 'quantum');
  plot.line(0, THREE_R, SCENE3_X_ALL, THREE_R, 'classical', true);
  // the other materials first, the selected one on top
  for (const o of [...MATERIALS.filter(x => x !== m), m]) {
    const th = scene3Theta(s, o);
    const r = o === m ? SCENE3_R_SELECTED : SCENE3_R_OTHER;
    for (const [T, C] of scene3Kept(s, o)) plot.marker(T / th, C, o.shape, `mat-${o.key}`, r);
  }
  // only pairs inside the axes are drawn, and only those count for the legend
  const drawn = pairs.filter(p => p.kT >= 0 && p.kT <= SCENE3_X_ALL && THREE_R * p.C >= 0 && THREE_R * p.C <= SCENE3_Y_MAX);
  for (const p of drawn) plot.marker(p.kT, THREE_R * p.C, 'square', 'student', SCENE3_R_STUDENT);
  MATERIALS.forEach((o, i) => scene3Legend(plot, { kind: 'marker', shape: o.shape, cls: `mat-${o.key}`, label: o.name }, 96 + 210 * i, 0));
  scene3Legend(plot, { kind: 'line', cls: 'quantum', label: 'universal curve' }, 96, 1);
  scene3Legend(plot, { kind: 'line', cls: 'classical', dashed: true, label: scene3ThreeR() }, 306, 1);
  if (drawn.length) scene3Legend(plot, { kind: 'marker', shape: 'square', cls: 'student', label: 'your solid (stage 1, × 3R)' }, 556, 1);
  else scene3Text(svg, 96, SCENE3_ROW_Y[2] + 5, pairs.length ? SCENE3_OFF_LINE : nPoints > 0 ? SCENE3_NEED_GAP : SCENE3_RECORD_LINE);
  // some pairs drawn, others off the axes: how many, under the legend entry (row 2, the row the other notes use; row 1 has no room to its right)
  if (drawn.length && drawn.length < pairs.length) scene3Text(svg, 556, SCENE3_ROW_Y[2] + 5, scene2OffShort(pairs.length - drawn.length));
}

// svgEl: stage 3's <svg>. render(s, d, pairs, nPoints): s the state, d = derive(s) (computed when omitted), pairs the student's heat
// capacities [{ kT, C }] from pairCapacities (C in k, so the figure multiplies by 3R); they are drawn only in the all view. nPoints is
// the number of recorded points: with points but no pair the figure says why (SCENE3_NEED_GAP) instead of asking for points. The
// figure is rebuilt each time (it is small), and its aria-label follows the material and the view.
export function createScene3(svgEl) {
  return {
    render(s, d = derive(s), pairs = [], nPoints = 0) {
      const m = scene3Material(s);
      clear(svgEl);
      svgEl.setAttribute('aria-label', scene3Label(s, m));
      if (s.all === '1') scene3All(svgEl, s, m, pairs || [], Number.isFinite(nPoints) ? nPoints : 0);
      else scene3Single(svgEl, s, d, m);
    }
  };
}
