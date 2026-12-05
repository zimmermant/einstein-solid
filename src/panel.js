import { fieldByKey, fieldShow, unitText } from './fields.js';
import { fmt, fmtFixed, unfmt, MINUS } from './format.js';
import { derive, percentText, MEAN_DP, CAP_DP, MOLAR_DP, MOLAR_UNIT } from './physics.js';
import { meanEnergy, heatCapacity, molarC } from './einstein.js';

// The worked calculation. Stage 3 (real solids) is calcLines3 below. Stage 2 (one oscillator): for each result a SYMBOLIC line (letters only; the one pure number
// is the 1 in the denominators), then a NUMBERS line that substitutes the PRINTED kT. Every number comes from fmtFixed /
// fieldShow and every other piece is a fixed string or a field's symbol, so no URL text can reach this HTML. Every number
// that has a unit carries it, also inside a formula, and sits in parentheses.
export function panelPar(text, unit) {
  return `(${unitText(text, unit)})`;
}

// The printed numbers are rounded, so a printed product can miss the printed result. The relation sign is "="
// only when the arithmetic on the PRINTED factors gives the printed result exactly, and "≈" otherwise. With an
// exponential in the formula "≈" is the norm: the results are printed with MEAN_DP and CAP_DP decimals (the precision script
// in the lab notebook shows the printed result is never off by more than half its last digit).
// fromPrinted: a number computed from the printed factors; printed: the printed result text.
export function panelRel(fromPrinted, printed) {
  return Math.abs(fromPrinted - unfmt(printed)) < 1e-9 ? '=' : '≈';
}

// A result that is strictly positive but would print as all zeros ("0.000", which a student reads as exactly zero) prints as its
// smallest step instead, 0.001, with the sign "<" ("⟨E⟩ < 0.001 ε"; written &lt; in the calculation's HTML). Below kT of about 0.15 ε the average energy and the heat capacity
// of one oscillator do this. text is what follows the sign; tiny says the sign must be "<".
export function printedResult(v, dp) {
  if (v > 0 && fmtFixed(v, dp) === fmtFixed(0, dp)) return { text: fmtFixed(10 ** -dp, dp), tiny: true };
  return { text: fmtFixed(v, dp), tiny: false };
}

// s = { t, ... } -> [{ key, html }]. Pure. `d` is derive(s); computed here when it is not given.
export function calcLines(s, d = derive(s)) {
  const ft = fieldByKey('t');
  const ts = fieldShow(ft, s.t);
  const printed = unfmt(ts);                                       // the kT a reader sees, as a number
  const kT = panelPar(ts, ft.unit);
  const ratio = `ε/${kT}`;
  const me = printedResult(d.meanE, MEAN_DP), ce = printedResult(d.C, CAP_DP);
  const ms = me.text, cs = ce.text;
  const eq = `e^(${ratio})`;
  return [
    { key: 'sym-e', html: `<span class="c-quantum"><b>Average energy</b></span> of one oscillator: ⟨E⟩ = ε / (e^(ε/${ft.symbol}) − 1)` },
    { key: 'num-e', html: `⟨E⟩ = ε / (${eq} − 1) ${me.tiny ? '&lt;' : panelRel(meanEnergy(printed), ms)} <b>${unitText(ms, 'ε')}</b>` },
    { key: 'sym-c', html: `<span class="c-quantum"><b>Heat capacity</b></span> of one oscillator: C = k (ε/${ft.symbol})² e^(ε/${ft.symbol}) / (e^(ε/${ft.symbol}) − 1)²` },
    { key: 'num-c', html: `C = k (${ratio})² ${eq} / (${eq} − 1)² ${ce.tiny ? '&lt;' : panelRel(heatCapacity(printed), cs)} <b>${unitText(cs, 'k')}</b>` }
  ];
}

// The one line under the figure: the chance of the lowest level, then the average energy and the heat capacity, each with the
// classical value beside it. Plain text (no markup). The classical average energy is kT and the classical heat capacity is k.
export function readoutText(s, d = derive(s)) {
  const ft = fieldByKey('t');
  const me = printedResult(d.meanE, MEAN_DP), ce = printedResult(d.C, CAP_DP);
  const rr = printedResult(Math.exp(-1 / unfmt(fieldShow(ft, s.t))), RATIO_DP);     // r = e^(−ε/kT), the ratio of stage 1: a pure number, printed to RATIO_DP decimals; a value that would print as 0.000 says "< 0.001", never "= 0.000"
  return `Lowest level: ${percentText(d.ground)}. ` +
    `Average energy ⟨E⟩ ${me.tiny ? '<' : '='} ${unitText(me.text, 'ε')} (classical ${unitText(fieldShow(ft, s.t), 'ε')}). ` +
    `Heat capacity C ${ce.tiny ? '<' : '='} ${unitText(ce.text, 'k')} (classical ${unitText('1', 'k')}). ` +
    `Each level up: chance × r = e^(${MINUS}ε/kT) ${rr.tiny ? '<' : panelRel(Math.exp(-1 / unfmt(fieldShow(ft, s.t))), rr.text)} ${rr.text}, the same fall-off you measured in stage 1`;
}

// Stage 3: the model heat capacity at the data point the curve misses most (d.worst, the ringed point), for the selected material
// and its theta. A SYMBOLIC line, then a NUMBERS line that substitutes the printed theta and the printed T (data T have at most
// one decimal, so the printed T is the T), then the measured value at that T. The sign is "=" only when the arithmetic on the
// printed numbers gives the printed result (panelRel); with an exponential it is "≈". 3R stays a symbol in the numbers line, as k
// does in stage 2; its value, 24.94 J/(mol·K), is printed beside the dashed line in the figure.
// A state with no material gives no lines. s = { mat, th<key>, ... }; `d` is derive(s).
export function calcLines3(s, d = derive(s)) {
  if (!d.worst) return [];
  const th = fieldShow(fieldByKey(`th${s.mat}`), d.theta);
  const ts = fmt(d.worst.T, 1);
  const K = 'K';
  const ratio = `${panelPar(th, K)}/${panelPar(ts, K)}`;
  const eq = `e^(${ratio})`;
  const cs = fmtFixed(d.worst.model, MOLAR_DP);
  return [
    { key: 'bridge-c3', html: `Einstein temperature θ = ε/k for the solid. One mole = 3 N<sub>A</sub> oscillators, so C = 3R × (stage 2's C/k), and T/θ = kT/ε` },
    { key: 'sym-c3', html: `<span class="c-quantum"><b>Model heat capacity</b></span> of a solid: C = 3R (θ/T)² e^(θ/T) / (e^(θ/T) − 1)²` },
    { key: 'num-c3', html: `At ${unitText(ts, K)}: C = 3R (${ratio})² ${eq} / (${eq} − 1)² ${panelRel(molarC(unfmt(ts), unfmt(th)), cs)} <b>${unitText(cs, MOLAR_UNIT)}</b>` },
    { key: 'meas-c3', html: `measured: ${unitText(fmtFixed(d.worst.measured, MOLAR_DP), MOLAR_UNIT)} at ${unitText(ts, K)}` }
  ];
}

// The lines of the fit readout under stage 3's figure: the typical miss (rms, with the words "closest this model gets" when the fit is as close as
// the slider can make it: never colour alone), the one fixed limit of the model (always shown), where the data come from, and, for constant-pressure
// data, one line saying so.
// d is derive(s) with a material.
export const FIT_NOTE = 'Einstein curve falls too fast at low T';
export function fitReadoutLines(d) {
  return [
    `Typical miss (rms): ${unitText(fmtFixed(d.miss, MOLAR_DP), MOLAR_UNIT)}${d.good ? ', closest this model gets' : ''}`,
    FIT_NOTE,
    d.source,
    ...(d.pressure ? ['Measured at constant pressure'] : [])
  ];
}

export function fitReadoutText(d) {
  return fitReadoutLines(d).join('\n');
}

// The fit readout element (its lines break where the text has a line feed: CSS white-space pre-line). It carries the class `good`
// while the fit is good, and is written only when its text changed (a screen reader hears no repeat).
export function createFitReadout(el) {
  let last = null;
  return {
    render(d) {
      if (!d.worst) return;
      el.classList.toggle('good', Boolean(d.good));
      const text = fitReadoutText(d);
      if (text === last) return;
      last = text;
      el.textContent = text;
    }
  };
}

// ---- stage 1: how the temperature is measured --------------------------------------------------------------------------------
// The fit gives r, the ratio of the share of atoms on a level to the share on the level below; the page turns it into kT = −ε / ln r. r is a
// pure number (a ratio of two fractions): the unit lint has one named exemption for it. Printed to RATIO_DP decimals, kT to KT1_DP.
export const RATIO_DP = 3;
export const RATIO_DP_HIGH = 4;       // a ratio near 1 (a hot solid) is printed to 4 decimals: kT = -1/ln r is steep there
export const RATIO_HIGH_FROM = 0.6;   // above this r: the worst printed-versus-computed gap of kT at 3 decimals is 0.0082 at r = 0.6 and grows past one last digit
export const ratioText = (r) => fmtFixed(r, r > RATIO_HIGH_FROM ? RATIO_DP_HIGH : RATIO_DP);
export const KT1_DP = 2;
export const MEASURE_WAIT = 'waiting for the histogram to settle';
export const MEASURE_SETTLING = 'Settling: waiting for a steady histogram';

// The calculation lines of stage 1 from the share data d (derive with a snapshot): two symbolic lines, then the numbers at the fitted values
// or, while the fit is not ready, the words that say so. The sign is "=" only if the printed r gives the printed kT exactly (panelRel).
export function calcLines1(s, d) {
  if (!d || !d.fit) return [];
  const lines = [
    { key: 'sym-r', html: `<span class="c-quantum"><b>Ratio</b></span> of neighbouring levels: r = (share of atoms one level up) / (share on this level)` },
    { key: 'sym-kt', html: `<span class="c-quantum"><b>Define temperature</b></span> by r = e^(${MINUS}ε/kT), so kT = ${MINUS}ε / ln r` }
  ];
  if (!d.fit.ready) return [...lines, { key: 'num-kt', html: MEASURE_WAIT }];
  const rs = ratioText(d.fit.r), ks = fmtFixed(d.fit.kT, KT1_DP);
  return [...lines, { key: 'num-kt', html: `kT = ${MINUS}ε / ln(${rs}) ${panelRel(-1 / Math.log(unfmt(rs)), ks)} <b>${unitText(ks, 'ε')}</b>` }];
}

// The line under stage 1's figure. Not a live region (the hidden status element says "Settling", "Ready to record", "Point recorded"). Written only when the displayed fit or `recorded` changes.
export function measureText(d, recorded = false) {
  if (!d.fit || !d.fit.ready) return MEASURE_SETTLING;
  const base = `Each step up multiplies by r = ${ratioText(d.fit.r)}. Define kT by r = e^(${MINUS}ε/kT): kT = ${unitText(fmtFixed(d.fit.kT, KT1_DP), 'ε')}`;
  return recorded ? `${base}. Point recorded.` : base;
}

// Writes the calculation for `stage` into el, and only when the text changed (a screen reader hears no repeat).
// Stage 1 needs the share data in d (a snapshot of the solid): without it, or for stage 3 with no material in the state, it leaves el empty.
export function createPanel(el) {
  let last = null;
  return {
    render(stage, s, d) {
      const lines = stage === 1 ? calcLines1(s, d) : stage === 2 ? calcLines(s, d) : stage === 3 ? calcLines3(s, d) : [];
      const html = lines.map(l => `<div class="cl ${l.key}">${l.html}</div>`).join('');
      if (html === last) return;
      last = html;
      el.innerHTML = html;
    }
  };
}
