import { el, text } from './svg.js';
import { createPlot } from './plot.js';
import { SHARE_BINS, AXIS_KT_MAX, AXIS_E_MAX } from './physics.js';
import { SOLID_N } from './solid.js';

// Stage 1's figure: 400 atoms share energy units at random, and the page measures a temperature from the histogram they settle to.
// viewBox 960 x 600, shown 740 px wide (scale 0.77), so every text is 16 units (12.3 px).
//   Left   the atoms: a 20 x 20 grid, one square per atom, shaded by the units it holds (a one-hue ramp that also reads in greyscale), and
//          its legend 0 to "8+" below it (a swatch each, the number as text BESIDE it, never on it).
//   Right  top: the histogram of how many atoms hold n units (bars = now, dots = running average, line = the fit once it is ready), linear or log.
//          bottom: energy per atom (0 to 5 epsilon) against kT (0 to 5 epsilon, the same axes as stage 2's energy plot (AXIS_KT_MAX, AXIS_E_MAX in physics.js): the measured kT reaches about 4.6 ε at the top of the slider) with the points you
//          recorded, the classical line u = kT and, once the fit is ready, a HOLLOW SQUARE at the current, not yet recorded (kT, u): hollow = not recorded, filled (green) = recorded; the ring is stage 3's "largest miss". The quantized curve is NOT drawn here: stage 2 reveals it. Nothing in this file knows the closed forms.
//
// WHERE EVERYTHING LIVES (the browser harness measures `text.t` and TOP-LEVEL `.g`, as bounding rectangles; no text over a graphic):
//   x  20 - 359  the grid (ONE top-level group) at y 44 - 383; its caption above it (y 26); the legend caption (y 408), the nine swatches (each its
//                own top-level group, y 418 - 434, 40 units apart) with the numbers right of them (y 431)
//   x 404 - 462  the plots' y axis titles and tick labels; x >= 470 the frames (470 wide); the histogram at y 54 - 244, its legend rows above it
//                (y 14 and 38); the energy plot at y 354 - 544, its legend rows above it (y 314 and 338); its "N of your points off this plot" note, only when a recorded point falls outside, in the legend's second column (x 670, y 343)
// The grid's squares are made once. A frame changes only the `fill` of squares whose level changed, the bars' y and height, the dots' cy and
// the fit line's d; everything else (the points plot, its legend) is redrawn only when render() is called, on an event.
export const SCENE1_GRID_N = 20;
export const SCENE1_BINS = SHARE_BINS;
const SCENE1_TEXT = 16;
const SCENE1_GRID_X = 20;
const SCENE1_GRID_Y = 44;
const SCENE1_CELL = 17;                // pitch; the square is one unit smaller, the gap shows the grid
const SCENE1_LEGEND_Y = 418;
const SCENE1_LEGEND_DX = 40;
const SCENE1_SWATCH = 16;
const SCENE1_HIST = { x: 470, y: 54, w: 470, h: 190 };
const SCENE1_KT = { x: 470, y: 354, w: 470, h: 190 };
const SCENE1_Y_MAX = 100;              // the histogram's linear axis: a fixed 0 to 100 (percent of the atoms), whatever the energy
const SCENE1_LOG_MIN = 0.1;            // the log scale shows percents from here to 100 (the same data range as 0.001 to 1 of the atoms)
const SCENE1_PERCENT = 100;            // the histogram plots percent of the atoms; the data (derive) are fractions
const SCENE1_BAR_SHARE = 0.8;          // bar width as a share of the 1-unit slot
const SCENE1_DOT_R = 4.5;
const SCENE1_FIT_STEP = 0.25;          // the fit line is drawn at every quarter level
const SCENE1_STUDENT_R = 5;
const SCENE1_NOW_R = 6;
const SCENE1_LEGEND_ROWS = { hist: 14, kt: 314 };
const SCENE1_ROW = 24;
const SCENE1_COL2 = 170;
const SCENE1_COL2_KT = 200;

// One hue (blue), light to dark, steps of at least 5 in luminance so it reads in greyscale. Index = min(units held, 8).
export const SCENE1_RAMP = ['#f7fbff', '#deebf7', '#c6dbef', '#9ecae1', '#6baed6', '#4292c6', '#2171b5', '#08519c', '#08306b'];

const SCENE1_COLORS = { barLine: '#2b6cb0', bar: '#90cdf4', dot: '#1a202c', fit: '#c05621', cell: '#cbd5e0' };

// What the harness's SIM.tracks must say (test/harness.test.js compares the two): the hollow square, drawn whenever the fit is ready, stands at the
// height of the state's energy per atom on the energy plot's y axis (190 units for 0 to 5 epsilon, from y = 544). Its kT is on the 0 to 5 axis
// at every energy the slider reaches (the measured kT reaches about 4.6 ε at the top); only a fit with a very noisy ratio could put it past the right edge, and then it is not drawn.
export const SCENE1_TRACKS = [
  { sel: 'rect.now-fit', measure: 'cy', want: (st) => (st.ready ? SCENE1_KT.y + SCENE1_KT.h - st.e / AXIS_E_MAX * SCENE1_KT.h : null) }
];

const scene1Round = (v) => Math.round(v * 100) / 100;

function scene1Text(svg, x, y, str, opts = {}) {
  const node = text(svg, scene1Round(x), scene1Round(y), str, { size: SCENE1_TEXT, ...opts });
  node.setAttribute('class', 't');
  return node;
}

// The one note of the energy plot: how many recorded points fall outside its axes (kT above 5 epsilon: only a very noisy fit does that).
export const scene1OffText = (n) => `${n} of your points off this plot`;

const scene1Finite = (v) => typeof v === 'number' && Number.isFinite(v);

// svgEl: stage 1's <svg>. render(s, d, snapshot) draws everything for state s and share data d (derive with a snapshot); frame(d, snapshot) is the
// cheap per-frame update (grid, bars, dots, fit line). Both write only what changed.
export function createScene1(svgEl) {
  const cells = [];
  const levels = new Int8Array(SCENE1_GRID_N * SCENE1_GRID_N).fill(-1);
  let hist = null;          // { key, nodes, plot, bars, dots, fit, ymax, scale, cache }
  let kt = null;            // the energy plot
  let offNote = null;       // "N of your points off this plot", only while a recorded point falls outside the axes

  // ---- the atoms: made once ----
  scene1Text(svgEl, SCENE1_GRID_X, 26, 'Atoms: each square is one atom', { weight: 600 });
  const grid = el('g', { class: 'g grid' }, svgEl);
  for (let i = 0; i < SCENE1_GRID_N * SCENE1_GRID_N; i++) {
    const row = Math.floor(i / SCENE1_GRID_N), col = i % SCENE1_GRID_N;
    cells.push(el('rect', {
      x: SCENE1_GRID_X + col * SCENE1_CELL, y: SCENE1_GRID_Y + row * SCENE1_CELL, width: SCENE1_CELL - 1, height: SCENE1_CELL - 1,
      fill: SCENE1_RAMP[0], stroke: SCENE1_COLORS.cell, 'stroke-width': 0.5
    }, grid));
  }
  levels.fill(0);
  scene1Text(svgEl, SCENE1_GRID_X, 408, 'Energy units held by one atom', { weight: 600 });
  SCENE1_RAMP.forEach((color, k) => {
    const x = SCENE1_GRID_X + k * SCENE1_LEGEND_DX;
    const sw = el('g', { class: 'g gleg' }, svgEl);
    el('rect', { x, y: SCENE1_LEGEND_Y, width: SCENE1_SWATCH, height: SCENE1_SWATCH, fill: color, stroke: SCENE1_COLORS.cell, 'stroke-width': 1 }, sw);
    scene1Text(svgEl, x + SCENE1_SWATCH + 4, SCENE1_LEGEND_Y + 13, k === 8 ? '8+' : String(k));
  });

  // ---- the histogram: rebuilt when the scale (or the linear maximum) changes, never per frame ----
  function buildHist(scale) {
    const ymax = SCENE1_Y_MAX;
    if (hist) for (const n of hist.nodes) if (n.parentNode) n.parentNode.removeChild(n);
    const before = svgEl.children.length;
    const log = scale === 'log';
    const f = SCENE1_HIST;
    const yTicks = log ? [0.1, 1, 10, 100] : [0, 20, 40, 60, 80, 100];
    const plot = createPlot(svgEl, {
      x: f.x, y: f.y, width: f.w, height: f.h, xRange: [-0.5, SCENE1_BINS - 0.5], yRange: log ? [SCENE1_LOG_MIN, SCENE1_Y_MAX] : [0, ymax], logY: log,
      xTicks: Array.from({ length: SCENE1_BINS }, (_, n) => n), yTicks, xLabel: 'Energy units held by one atom, n', yLabel: 'Percent of atoms'
    });
    const top = SCENE1_LEGEND_ROWS.hist;
    plot.legend([{ kind: 'marker', shape: 'square', cls: 'bar', label: 'now' }], f.x, top);
    plot.legend([{ kind: 'marker', shape: 'circle', cls: 'avg', label: 'running average' }], f.x + SCENE1_COL2, top);
    plot.legend([{ kind: 'line', cls: 'fit', label: 'fitted line, when ready' }], f.x, top + SCENE1_ROW);
    const g = el('g', { class: 'g hist' }, svgEl);
    const slot = f.w / SCENE1_BINS;
    const bars = [], dots = [];
    for (let n = 0; n < SCENE1_BINS; n++) {
      bars.push(el('rect', {
        class: 'hbar', x: scene1Round(plot.X(n) - slot * SCENE1_BAR_SHARE / 2), y: f.y + f.h, width: scene1Round(slot * SCENE1_BAR_SHARE), height: 0,
        fill: SCENE1_COLORS.bar, stroke: SCENE1_COLORS.barLine, 'stroke-width': 1.5
      }, g));
    }
    for (let n = 0; n < SCENE1_BINS; n++) {
      dots.push(el('circle', { class: 'hdot', cx: scene1Round(plot.X(n)), cy: f.y + f.h, r: SCENE1_DOT_R, fill: SCENE1_COLORS.dot, stroke: '#ffffff', 'stroke-width': 1.5, visibility: 'hidden' }, g));
    }
    const fit = el('path', { class: 'hfit', d: '', fill: 'none', stroke: SCENE1_COLORS.fit, 'stroke-width': 3, 'stroke-linejoin': 'round', visibility: 'hidden' }, g);
    hist = {
      key: scale, nodes: Array.from(svgEl.children).slice(before), plot, bars, dots, fit, ymax, scale: log ? 'log' : 'linear',
      cache: { y: Array(SCENE1_BINS).fill(null), h: Array(SCENE1_BINS).fill(null), cy: Array(SCENE1_BINS).fill(null), vis: Array(SCENE1_BINS).fill(null), d: '', fitVis: 'hidden' }
    };
  }

  // The painted height of a share (percent of the atoms): zero for a bar that has nothing to show (a zero share, or on the log scale one below the axis).
  function barHeight(pct) {
    const h = SCENE1_HIST.h;
    if (!(pct > 0)) return 0;
    if (hist.scale === 'log') {
      if (pct <= SCENE1_LOG_MIN) return 0;
      return scene1Round(Math.min(1, Math.log10(pct / SCENE1_LOG_MIN) / Math.log10(SCENE1_Y_MAX / SCENE1_LOG_MIN)) * h);
    }
    return scene1Round(Math.min(1, pct / hist.ymax) * h);
  }

  const dotShown = (pct) => (hist.scale === 'log' ? pct > SCENE1_LOG_MIN && pct <= SCENE1_Y_MAX : pct >= 0 && pct <= hist.ymax);

  function fitPath(fit, acc) {
    if (!fit || !fit.ready || !(acc > 0)) return '';
    let d = '', pen = false;
    for (let n = 0; n <= SCENE1_BINS - 1 + 1e-9; n += SCENE1_FIT_STEP) {
      const pct = SCENE1_PERCENT * fit.n0 * Math.pow(fit.r, n) / (acc * SOLID_N);
      if (!(pct > 0) || !dotShown(pct)) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${scene1Round(hist.plot.X(n))} ${scene1Round(hist.plot.Y(pct))}`;
      pen = true;
    }
    return d;
  }

  function frame(d, snap) {
    for (let i = 0; i < cells.length; i++) {
      const lvl = Math.min(snap.occ[i], 8);
      if (lvl !== levels[i]) { levels[i] = lvl; cells[i].setAttribute('fill', SCENE1_RAMP[lvl]); }
    }
    const c = hist.cache, bottom = SCENE1_HIST.y + SCENE1_HIST.h;
    for (let n = 0; n < SCENE1_BINS; n++) {
      const h = barHeight(SCENE1_PERCENT * d.fractionsNow[n]);
      const y = scene1Round(bottom - h);
      if (c.y[n] !== y) { c.y[n] = y; hist.bars[n].setAttribute('y', y); }
      if (c.h[n] !== h) { c.h[n] = h; hist.bars[n].setAttribute('height', h); }
      const pct = SCENE1_PERCENT * d.fractionsAvg[n];
      const vis = dotShown(pct) ? 'visible' : 'hidden';
      if (c.vis[n] !== vis) { c.vis[n] = vis; hist.dots[n].setAttribute('visibility', vis); }
      if (vis === 'visible') {
        const cy = scene1Round(hist.plot.Y(pct));
        if (c.cy[n] !== cy) { c.cy[n] = cy; hist.dots[n].setAttribute('cy', cy); }
      }
    }
    const path = fitPath(d.fit, snap.accSweeps);
    const fitVis = path === '' ? 'hidden' : 'visible';
    if (path !== '' && c.d !== path) { c.d = path; hist.fit.setAttribute('d', path); }
    if (c.fitVis !== fitVis) { c.fitVis = fitVis; hist.fit.setAttribute('visibility', fitVis); }
  }

  // ---- the energy plot: static frame once, the rest redrawn by render() ----
  function buildKt() {
    const f = SCENE1_KT;
    kt = createPlot(svgEl, {
      x: f.x, y: f.y, width: f.w, height: f.h, xRange: [0, AXIS_KT_MAX], yRange: [0, AXIS_E_MAX],
      xTicks: [0, 1, 2, 3, 4, 5], yTicks: [0, 1, 2, 3, 4, 5], xLabel: 'Temperature kT (ε)', yLabel: 'Energy per atom u (ε)'
    });
  }

  function drawPoints(s, d) {
    kt.clear();
    if (offNote && offNote.parentNode) offNote.parentNode.removeChild(offNote);
    offNote = null;
    kt.line(0, 0, AXIS_E_MAX, AXIS_E_MAX, 'classical', true);       // u = kT, as far as the energy axis goes (the frame clips it)
    let drawn = 0, off = 0;
    for (const p of Array.isArray(d.points) ? d.points : []) {
      if (!p || !scene1Finite(p.u) || !scene1Finite(p.kT)) continue;
      if (kt.marker(p.kT, p.u, 'square', 'student', SCENE1_STUDENT_R)) drawn++;
      else off++;
    }
    let ring = null;
    if (d.fit && d.fit.ready && scene1Finite(s.e)) ring = kt.marker(d.fit.kT, s.e, 'square', 'pending now-fit', SCENE1_NOW_R);
    const top = SCENE1_LEGEND_ROWS.kt, x = SCENE1_KT.x;
    kt.legend([{ kind: 'line', cls: 'classical', dashed: true, label: 'classical, u = kT' }], x, top);
    if (drawn > 0) kt.legend([{ kind: 'marker', shape: 'square', cls: 'student', label: 'your points' }], x + SCENE1_COL2_KT, top);
    if (ring) kt.legend([{ kind: 'marker', shape: 'square', cls: 'pending', label: 'this measurement' }], x, top + SCENE1_ROW);
    if (off > 0) offNote = scene1Text(svgEl, x + SCENE1_COL2_KT, top + SCENE1_ROW + 5, scene1OffText(off));
  }

  buildHist('linear');
  buildKt();

  return {
    render(s, d, snap) {
      const scale = s.scale === 'log' ? 'log' : 'linear';
      if (hist.key !== scale) buildHist(scale);
      frame(d, snap);
      drawPoints(s, d);
    },
    frame
  };
}
