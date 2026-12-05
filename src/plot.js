import { el, text } from './svg.js';

// SVG plot helper. createPlot(parent, opts) draws into the page's top-level svg. The browser harness measures only
// TOP-LEVEL elements, so the plot is ONE top-level group (class `g plot`: frame, grid, curves, lines, markers) and
// every text is a direct child of `parent`, outside that group and outside the frame rectangle. opts.x/y/width/height
// describe the FRAME in viewBox units; the caller leaves PLOT_MARGIN_LEFT / PLOT_MARGIN_BOTTOM for the labels.
export const PLOT_TEXT = 16;                 // font size of every plot text (the harness floor)
export const PLOT_TICK_GAP = 8;              // frame edge to the near edge of a tick label
export const PLOT_LABEL_GAP = 6;             // tick labels to the axis label
export const PLOT_Y_TICK_WIDTH = 52;         // room reserved for the widest y tick label
export const PLOT_MARGIN_BOTTOM = PLOT_TICK_GAP + PLOT_TEXT + PLOT_LABEL_GAP + PLOT_TEXT + 4;   // frame bottom to the x label's descenders
export const PLOT_MARGIN_LEFT = PLOT_TICK_GAP + PLOT_Y_TICK_WIDTH + PLOT_LABEL_GAP + PLOT_TEXT + 2;   // frame left to the y label's ascenders
export const PLOT_SWATCH = 28;               // legend swatch width
export const PLOT_LEGEND_GAP = 8;            // legend swatch to its label
export const PLOT_LEGEND_ROW = 24;           // legend row height when stacked
const PLOT_SAMPLES = 200;
const PLOT_CHAR_W = 9.5;                     // rough width of one legend character, to space a row

// At most 3 significant digits, no trailing zeros, true minus sign, never negative zero.
export function plotTick(v) {
  const n = Number(Number(v).toPrecision(3));
  if (!Number.isFinite(n)) return '';
  if (n === 0) return '0';
  return String(n).replace(/^-/, '\u2212');
}

const plotRound = (v) => Math.round(v * 100) / 100;

function plotText(parent, x, y, str, opts) {
  const node = text(parent, x, y, str, { size: PLOT_TEXT, ...opts });
  node.setAttribute('class', 't');
  return node;
}

// One marker shape centred at (cx, cy), in viewBox units.
function plotShape(parent, cx, cy, shape, cls, r) {
  const c = `marker ${cls || ''}`.trim();
  const p = (d) => el('path', { class: c, d }, parent);
  switch (shape) {
    case 'square':
      return el('rect', { class: c, x: plotRound(cx - r), y: plotRound(cy - r), width: 2 * r, height: 2 * r }, parent);
    case 'triangle':
      return p(`M${plotRound(cx)} ${plotRound(cy - r)} L${plotRound(cx + r)} ${plotRound(cy + r)} L${plotRound(cx - r)} ${plotRound(cy + r)} Z`);
    case 'diamond':
      return p(`M${plotRound(cx)} ${plotRound(cy - r)} L${plotRound(cx + r)} ${plotRound(cy)} L${plotRound(cx)} ${plotRound(cy + r)} L${plotRound(cx - r)} ${plotRound(cy)} Z`);
    case 'cross':
      return p(`M${plotRound(cx - r)} ${plotRound(cy - r)} L${plotRound(cx + r)} ${plotRound(cy + r)} M${plotRound(cx - r)} ${plotRound(cy + r)} L${plotRound(cx + r)} ${plotRound(cy - r)}`);
    default:
      return el('circle', { class: c, cx: plotRound(cx), cy: plotRound(cy), r }, parent);
  }
}

export function createPlot(parent, opts) {
  const { x: fx, y: fy, width: fw, height: fh, xRange, yRange, logY = false } = opts;
  const left = fx, right = fx + fw, top = fy, bottom = fy + fh;
  const g = el('g', { class: 'g plot' }, parent);
  const dynGraphics = [];     // in the plot group
  const dynLegend = [];       // in parent: legend groups and legend texts

  const yv = (v) => (logY ? Math.log10(v) : v);
  const X = (v) => left + (v - xRange[0]) / (xRange[1] - xRange[0]) * fw;
  const Y = (v) => bottom - (yv(v) - yv(yRange[0])) / (yv(yRange[1]) - yv(yRange[0])) * fh;
  const inX = (v) => Number.isFinite(v) && v >= xRange[0] && v <= xRange[1];
  const inY = (v) => Number.isFinite(v) && (!logY || v > 0) && v >= yRange[0] && v <= yRange[1];

  el('rect', { class: 'plot-frame', x: left, y: top, width: fw, height: fh }, g);
  const xTicks = (opts.xTicks || []).filter(inX);
  const yTicks = (opts.yTicks || []).filter(inY);
  for (const v of xTicks) el('line', { class: 'plot-grid', x1: plotRound(X(v)), y1: top, x2: plotRound(X(v)), y2: bottom }, g);
  for (const v of yTicks) el('line', { class: 'plot-grid', x1: left, y1: plotRound(Y(v)), x2: right, y2: plotRound(Y(v)) }, g);

  const tickY = bottom + PLOT_TICK_GAP + PLOT_TEXT;
  for (const v of xTicks) plotText(parent, plotRound(X(v)), tickY, plotTick(v), { anchor: 'middle' });
  for (const v of yTicks) plotText(parent, left - PLOT_TICK_GAP, plotRound(Y(v) + 5), plotTick(v), { anchor: 'end' });
  if (opts.xLabel) plotText(parent, plotRound((left + right) / 2), tickY + PLOT_LABEL_GAP + PLOT_TEXT, opts.xLabel, { anchor: 'middle' });
  if (opts.yLabel) {
    const lx = left - PLOT_TICK_GAP - PLOT_Y_TICK_WIDTH - PLOT_LABEL_GAP;
    const ly = plotRound((top + bottom) / 2);
    plotText(parent, lx, ly, opts.yLabel, { anchor: 'middle' }).setAttribute('transform', `rotate(-90 ${lx} ${ly})`);
  }

  const dash = (attrs, dashed) => (dashed ? { ...attrs, 'stroke-dasharray': '7 5' } : attrs);

  function curve(fn, cls, dashed) {
    let d = '';
    let pen = false;
    for (let i = 0; i < PLOT_SAMPLES; i++) {
      const xv = xRange[0] + (xRange[1] - xRange[0]) * i / (PLOT_SAMPLES - 1);
      const yvv = fn(xv);
      if (typeof yvv !== 'number' || !inY(yvv)) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${plotRound(X(xv))} ${plotRound(Y(yvv))}`;
      pen = true;
    }
    if (!d) return null;
    const node = el('path', dash({ class: `curve ${cls || ''}`.trim(), d, fill: 'none' }, dashed), g);
    dynGraphics.push(node);
    return node;
  }

  function marker(xv, yvv, shape, cls, r = 5) {
    if (!inX(xv) || !inY(yvv)) return null;
    const node = plotShape(g, X(xv), Y(yvv), shape, cls, r);
    dynGraphics.push(node);
    return node;
  }

  // Straight segment between two DATA points, clipped to the frame (Liang-Barsky in viewBox space).
  function line(x1, y1, x2, y2, cls, dashed) {
    if (![x1, y1, x2, y2].every(Number.isFinite) || (logY && (y1 <= 0 || y2 <= 0))) return null;
    const ax = X(x1), ay = Y(y1), dx = X(x2) - ax, dy = Y(y2) - ay;
    let t0 = 0, t1 = 1;
    for (const [pp, qq] of [[-dx, ax - left], [dx, right - ax], [-dy, ay - top], [dy, bottom - ay]]) {
      if (pp === 0) { if (qq < 0) return null; continue; }
      const t = qq / pp;
      if (pp < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
      else { if (t < t0) return null; if (t < t1) t1 = t; }
    }
    const node = el('line', dash({
      class: `curve ${cls || ''}`.trim(),
      x1: plotRound(ax + t0 * dx), y1: plotRound(ay + t0 * dy), x2: plotRound(ax + t1 * dx), y2: plotRound(ay + t1 * dy)
    }, dashed), g);
    dynGraphics.push(node);
    return node;
  }

  // items: { kind: 'line' | 'marker', cls, dashed, shape, label }. (x, y) is the left end of the first swatch's
  // mid-line. One row left to right, or stacked. Each swatch is its own top-level g.legend; labels are texts of parent.
  function legend(items, lx, ly, stacked = false) {
    let cx = lx, cy = ly;
    for (const it of items) {
      const sw = el('g', { class: 'g legend' }, parent);
      if (it.kind === 'marker') plotShape(sw, cx + PLOT_SWATCH / 2, cy, it.shape, it.cls, 5);
      else el('line', dash({ class: `curve ${it.cls || ''}`.trim(), x1: cx, y1: cy, x2: cx + PLOT_SWATCH, y2: cy }, it.dashed), sw);
      const label = plotText(parent, cx + PLOT_SWATCH + PLOT_LEGEND_GAP, cy + 5, it.label || '');
      dynLegend.push(sw, label);
      if (stacked) cy += PLOT_LEGEND_ROW;
      else cx += PLOT_SWATCH + PLOT_LEGEND_GAP + String(it.label || '').length * PLOT_CHAR_W + 24;
    }
  }

  function clear() {
    for (const n of dynGraphics) if (n.parentNode) n.parentNode.removeChild(n);
    for (const n of dynLegend) if (n.parentNode) n.parentNode.removeChild(n);
    dynGraphics.length = 0;
    dynLegend.length = 0;
  }

  return { X, Y, curve, marker, line, legend, clear };
}
