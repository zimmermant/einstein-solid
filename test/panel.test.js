import test from 'node:test';
import assert from 'node:assert/strict';
import { calcLines, calcLines3, createPanel, createFitReadout, fitReadoutLines, fitReadoutText, FIT_NOTE, panelPar, panelRel, printedResult, readoutText } from '../src/panel.js';
import { DEFAULTS } from '../src/state.js';
import { derive } from '../src/physics.js';
import { MATERIALS } from '../src/data.js';
import { nb } from './nb.js';

const html = (s) => Object.fromEntries(calcLines(s).map(l => [l.key, l.html]));

test('panelPar puts the number and its unit in parentheses, joined by a no-break space', () => {
  assert.equal(panelPar('0.20', 'ε'), nb('(0.20~ε)'));
  assert.equal(panelPar('−0.30', 'ε'), nb('(−0.30~ε)'));
});

// Hand-derived (see test/physics.test.js): kT = 1: <E> 0.58198 -> 0.582, C 0.92067 -> 0.921.
test('the numbers lines substitute the printed kT: kT = 1 ε', () => {
  const h = html({ t: 1 });
  assert.equal(h['num-e'], nb('⟨E⟩ = ε / (e^(ε/(1.00~ε)) − 1) ≈ <b>0.582~ε</b>'));
  assert.equal(h['num-c'], nb('C = k (ε/(1.00~ε))² e^(ε/(1.00~ε)) / (e^(ε/(1.00~ε)) − 1)² ≈ <b>0.921~k</b>'));
});

test('kT = 4 ε (hot) and kT = 0.05 ε (cold): 3.521 ε and 0.995 k; 0.000 ε and 0.000 k, never "="', () => {
  const hot = html({ t: 4 });
  assert.equal(hot['num-e'], nb('⟨E⟩ = ε / (e^(ε/(4.00~ε)) − 1) ≈ <b>3.521~ε</b>'));
  assert.ok(hot['num-c'].endsWith(nb('≈ <b>0.995~k</b>')));
  const cold = html({ t: 0.05 });
  assert.equal(cold['num-e'], nb('⟨E⟩ = ε / (e^(ε/(0.05~ε)) − 1) &lt; <b>0.001~ε</b>'));
  assert.ok(cold['num-c'].endsWith(nb('&lt; <b>0.001~k</b>')));
  assert.ok(!/0\.000/.test(cold['num-e'] + cold['num-c']), 'a strictly positive value never prints as zero');
});

test('a value that rounds to 0.000 prints "< 0.001" with its unit, in the calculation and the readout; the first value that does not round to zero prints as itself', () => {
  assert.equal(readoutText({ t: 0.05 }), nb('Lowest level: 100.0~%. Average energy ⟨E⟩ < 0.001~ε (classical 0.05~ε). Heat capacity C < 0.001~k (classical 1~k). Each level up: chance × r = e^(−ε/kT) < 0.001, the same fall-off you measured in stage 1'));
  // the edge: meanE crosses 0.0005 near kT = 0.1315, C near kT = 0.077 (both strictly positive everywhere)
  const edge = (v, dp) => printedResult(v, dp);
  assert.deepEqual(edge(0.0004, 3), { text: '0.001', tiny: true });
  assert.deepEqual(edge(0.0005, 3), { text: '0.001', tiny: false }, '0.0005 rounds to 0.001 and prints as itself');
  assert.deepEqual(edge(0.0123, 3), { text: '0.012', tiny: false });
  assert.deepEqual(edge(0, 3), { text: '0.000', tiny: false }, 'a true zero is zero');
  assert.deepEqual(edge(1e-12, 3), { text: '0.001', tiny: true });
  assert.deepEqual(edge(0.00004, 4), { text: '0.0001', tiny: true }, 'the last digit follows the decimals');
  for (const t of [0.05, 0.1, 0.13]) {      // meanE is tiny there: the readout names no zero
    assert.ok(readoutText({ t }).includes(nb('⟨E⟩ < 0.001~ε')), `t = ${t}`);
  }
  assert.ok(readoutText({ t: 0.2 }).includes(nb('⟨E⟩ = 0.007~ε')), 'above the edge it is a plain "="');
  assert.ok(!/<|0\.000/.test(readoutText({ t: 1 })));
});

test('panelRel: "=" only when the number computed from the printed factors IS the printed result', () => {
  assert.equal(panelRel(4.8, '4.8'), '=');
  assert.equal(panelRel(-10, '−10'), '=');
  assert.equal(panelRel(0.58198, '0.582'), '≈');
  assert.equal(panelRel(1.001, '1'), '≈');
  assert.equal(panelRel(0.9999999999, '1'), '=', 'float noise does not make a relation approximate');
  assert.equal(panelRel(1.00001, '1'), '≈', 'but a real difference does');
});

test('the symbolic lines never change with the state; their only digit is the 1 in the denominators', () => {
  const a = html({ t: 1 }), b = html({ t: 3.5 });
  for (const key of ['sym-e', 'sym-c']) {
    assert.equal(a[key], b[key]);
    const digits = a[key].replace(/ − 1\)/g, ')').match(/[0-9]/g);
    assert.equal(digits, null, `${key} has a digit besides the denominators' 1: ${a[key]}`);
  }
  assert.ok(a['sym-e'].includes('⟨E⟩ = ε / (e^(ε/kT) − 1)'));
  assert.ok(a['sym-c'].includes('C = k (ε/kT)² e^(ε/kT) / (e^(ε/kT) − 1)²'));
});

test('readoutText: lowest level, <E> and C, each with the classical value beside it, all with units', () => {
  assert.equal(readoutText({ t: 1 }), nb('Lowest level: 63.2~%. Average energy ⟨E⟩ = 0.582~ε (classical 1.00~ε). Heat capacity C = 0.921~k (classical 1~k). Each level up: chance × r = e^(−ε/kT) ≈ 0.368, the same fall-off you measured in stage 1'));
  assert.equal(readoutText({ t: 4 }), nb('Lowest level: 22.1~%. Average energy ⟨E⟩ = 3.521~ε (classical 4.00~ε). Heat capacity C = 0.995~k (classical 1~k). Each level up: chance × r = e^(−ε/kT) ≈ 0.779, the same fall-off you measured in stage 1'));
});

test('readoutText ties stage 2 back to r: "chance × r = e^(−ε/kT)" with r from the printed kT, to 3 decimals; "<" when it would print as 0.000; "=" never for a rounded value', () => {
  for (const t of [0.05, 0.1, 0.15, 0.5, 1, 2, 4]) {
    const text = readoutText({ t }).replace(/\u00a0/g, ' ');
    const m = text.match(/Each level up: chance × r = e\^\(−ε\/kT\) ([=≈<]) (\d\.\d{3}),/);
    assert.ok(m, text);
    const r = Math.exp(-1 / t);
    if (r < 0.0005) assert.deepEqual([m[1], m[2]], ['<', '0.001'], `kT = ${t}: ${text}`);
    else {
      assert.equal(m[2], r.toFixed(3));
      assert.equal(m[1], Math.abs(r - Number(m[2])) < 1e-9 ? '=' : '≈');
    }
  }
});

test('createPanel renders stage 2, and writes only when the text changed', () => {
  let writes = 0, cur = '';
  const el = { get innerHTML() { return cur; }, set innerHTML(v) { writes++; cur = v; } };
  const p = createPanel(el);
  p.render(2, { t: 1 });
  p.render(2, { t: 1 });
  assert.equal(writes, 1);
  p.render(2, { t: 1.5 });
  assert.equal(writes, 2);
  assert.ok(cur.includes('<div class="cl num-e">'));
  p.render(1, { t: 1.5 });
  assert.equal(cur, '', 'stage 1 needs the share data (a snapshot of the solid): a state without it writes nothing');
  p.render(3, { t: 1.5 });
  assert.equal(cur, '', 'stage 3 needs a material: a state without one writes nothing');
});

// ---- stage 3 ---------------------------------------------------------------------------------------
const s3 = (mat, th) => ({ ...DEFAULTS, stage: '3', mat, [`th${mat}`]: th });
const lines3 = (s) => Object.fromEntries(calcLines3(s).map(l => [l.key, l.html]));

// Hand-derived (diamond, theta 500 K): the data point farthest from the curve is 262.4 K, measured 4.795 J/(mol K) (1.146 cal x 4.184).
// theta/T = 500/262.4 = 1.9055, e^1.9055 = 6.7227, (e^x - 1)^2 = 32.749, x^2 = 3.6309: C = 24.94 x 3.6309 x 6.7227 / 32.749 = 18.589.
test('stage 3 lines: the formula, the numbers at the worst point with the substituted theta and T, then the measured value', () => {
  const h = lines3(s3('d', 500));
  assert.deepEqual(Object.keys(h), ['bridge-c3', 'sym-c3', 'num-c3', 'meas-c3']);
  assert.equal(h['sym-c3'], '<span class="c-quantum"><b>Model heat capacity</b></span> of a solid: C = 3R (θ/T)² e^(θ/T) / (e^(θ/T) − 1)²');
  assert.equal(h['num-c3'], nb('At 262.4~K: C = 3R ((500~K)/(262.4~K))² e^((500~K)/(262.4~K)) / (e^((500~K)/(262.4~K)) − 1)² ≈ <b>18.59~J/(mol·K)</b>'));
  assert.equal(h['meas-c3'], nb('measured: 4.79~J/(mol·K) at 262.4~K'));
});

// Hand-derived (copper, theta 240 K): the point farthest from the curve is 40 K, measured 0.060 x 63.546 = 3.81 J/(mol K); theta/T = 6,
// e^6 = 403.43, (e^6 - 1)^2 = 161950, x^2 = 36: C = 24.94 x 36 x 403.43 / 161950 = 2.237.
test('stage 3 lines follow the material and its own theta (copper at 240 K: worst point 40 K, model 2.24, measured 3.81)', () => {
  const h = lines3(s3('c', 240));
  assert.equal(h['num-c3'], nb('At 40~K: C = 3R ((240~K)/(40~K))² e^((240~K)/(40~K)) / (e^((240~K)/(40~K)) − 1)² ≈ <b>2.24~J/(mol·K)</b>'));
  assert.equal(h['meas-c3'], nb('measured: 3.81~J/(mol·K) at 40~K'));
  assert.notEqual(lines3(s3('c', 225))['num-c3'], h['num-c3']);
});

test('the symbolic stage 3 line never changes with the state; its digits are the 3 of 3R and the 1 in the denominators', () => {
  const a = lines3(s3('d', 500))['sym-c3'], b = lines3(s3('p', 65))['sym-c3'];
  assert.equal(a, b);
  assert.equal(a.replace(/3R/, 'R').replace(/ − 1\)/g, ')').match(/[0-9]/g), null, a);
});

test('stage 3 bridge line, first: Einstein temperature θ = ε/k, one mole is 3 N_A oscillators, so C = 3R × (stage 2\'s C/k) and T/θ = kT/ε; the same for every state', () => {
  const a = lines3(s3('d', 500))['bridge-c3'], b = lines3(s3('p', 65))['bridge-c3'];
  assert.equal(a, 'Einstein temperature θ = ε/k for the solid. One mole = 3 N<sub>A</sub> oscillators, so C = 3R × (stage 2\'s C/k), and T/θ = kT/ε');
  assert.equal(a, b);
  assert.equal(calcLines3(s3('d', 500))[0].key, 'bridge-c3', 'at the top of the calculation');
  assert.deepEqual(calcLines3({ ...DEFAULTS, stage: '3', mat: 'zz' }), [], 'no material, no lines (no bridge alone)');
});

test('calcLines3 computes d when it is not given and uses the d it is given', () => {
  const s = s3('a', 280);
  assert.deepEqual(calcLines3(s), calcLines3(s, derive(s)));
});

test('createPanel renders stage 3 from the material, only when the text changed; stage 2 and 3 differ', () => {
  let writes = 0, cur = '';
  const el = { get innerHTML() { return cur; }, set innerHTML(v) { writes++; cur = v; } };
  const p = createPanel(el);
  const s = s3('c', 225);
  p.render(3, s, derive(s));
  p.render(3, s, derive(s));
  assert.equal(writes, 1);
  assert.ok(cur.includes('<div class="cl num-c3">') && cur.includes('<div class="cl meas-c3">'));
  p.render(2, { ...s, t: 1 }, derive({ ...s, t: 1 }));
  assert.ok(cur.includes('num-e') && !cur.includes('num-c3'));
  p.render(3, s3('p', 65));
  assert.ok(cur.includes('num-c3'));
});

test('fit readout lines: miss with 2 decimals and the unit, the source, and the constant-pressure line', () => {
  const l = fitReadoutLines(derive(s3('c', 240)));
  assert.deepEqual(l, [nb('Typical miss (rms): 0.90~J/(mol·K), closest this model gets'), 'Einstein curve falls too fast at low T', 'Corruccini and Gniewek, NBS Monograph 21 (1960), Table 4', 'Measured at constant pressure']);
  assert.equal(FIT_NOTE, 'Einstein curve falls too fast at low T');
});

test('fit readout lines: the best fit the slider can reach adds "closest this model gets" (never colour alone, never "good fit"); a poor one does not', () => {
  assert.equal(fitReadoutLines(derive(s3('c', 225)))[0], nb('Typical miss (rms): 0.55~J/(mol·K), closest this model gets'));
  assert.ok(!fitReadoutLines(derive(s3('c', 500)))[0].includes('closest this model gets'));
  for (const th of [225, 500]) assert.ok(!fitReadoutText(derive(s3('c', th))).includes('good fit'));
  assert.equal(fitReadoutText(derive(s3('c', 225))), fitReadoutLines(derive(s3('c', 225))).join('\n'));
});

test('fit readout: the source line is each material\'s own; the pressure line only for a material that has `pressure`', () => {
  for (const m of MATERIALS) {
    const d = derive(s3(m.key, 500));
    const l = fitReadoutLines(d);
    assert.equal(l[2], m.source);
    assert.equal(l.length, m.pressure ? 4 : 3);
  }
  const fake = { miss: 1.234, good: false, source: 'A source', pressure: false };
  assert.deepEqual(fitReadoutLines(fake), [nb('Typical miss (rms): 1.23~J/(mol·K)'), FIT_NOTE, 'A source']);
  assert.deepEqual(fitReadoutLines({ ...fake, pressure: true }).slice(3), ['Measured at constant pressure']);
});

test('createFitReadout: text and the class good follow d; it writes only when something changed', () => {
  let writes = 0;
  const el = { _t: '', get textContent() { return this._t; }, set textContent(v) { writes++; this._t = v; }, classes: new Set(),
    classList: { toggle(c, on) { if (on) el.classes.add(c); else el.classes.delete(c); } } };
  const r = createFitReadout(el);
  const good = derive(s3('c', 225)), poor = derive(s3('c', 500));
  r.render(good);
  r.render(good);
  assert.equal(writes, 1);
  assert.equal(el.classes.has('good'), true);
  assert.ok(el.textContent.includes('closest this model gets'));
  r.render(poor);
  assert.equal(el.classes.has('good'), false);
  assert.ok(!el.textContent.includes('closest this model gets'));
  assert.equal(el.textContent, fitReadoutText(poor));
  assert.equal(writes, 2);
});

// ---- stage 1: how the temperature is measured -------------------------------------------------------
import { calcLines1, measureText, MEASURE_SETTLING, MEASURE_WAIT, RATIO_DP, RATIO_DP_HIGH, RATIO_HIGH_FROM, ratioText, KT1_DP } from '../src/panel.js';
import { shareDerive } from '../src/physics.js';
import { settled } from './share.js';

const lines1 = (d) => Object.fromEntries(calcLines1({ e: 1 }, d).map(l => [l.key, l.html]));
const dReady = () => shareDerive(settled(3, 200, 1), []);

test('stage 1 calculation: the symbols (r from the levels, then kT from r) and, when ready, the numbers at the fitted values', () => {
  const d = dReady();
  const h = lines1(d);
  assert.equal(h['sym-r'].replace(/<[^>]*>/g, ''), 'Ratio of neighbouring levels: r = (share of atoms one level up) / (share on this level)');
  assert.equal(h['sym-kt'].replace(/<[^>]*>/g, ''), 'Define temperature by r = e^(−ε/kT), so kT = −ε / ln r');
  const r = ratioText(d.fit.r), kT = d.fit.kT.toFixed(KT1_DP);
  assert.equal(RATIO_DP, 3);
  assert.equal(KT1_DP, 2);
  assert.match(h['num-kt'].replace(/<[^>]*>/g, ''), new RegExp(`^kT = −ε / ln\\(${r.replace('.', '\\.')}\\) [=≈] ${kT.replace('.', '\\.')}\u00a0ε$`));
});

test('stage 1 calculation: while the histogram has not settled the numbers line says so, and no number is printed', () => {
  const d = shareDerive(settled(3, 10, 1), []);
  const h = lines1(d);
  assert.equal(h['num-kt'], 'waiting for the histogram to settle');
  assert.equal(MEASURE_WAIT, 'waiting for the histogram to settle');
  assert.ok(!/\d/.test(h['num-kt']));
});

test('stage 1 calculation without share data (a state with no snapshot) is empty, as before', () => {
  assert.deepEqual(calcLines1({ e: 1 }, {}), []);
});

test('createPanel renders stage 1 from the share data, and only when the text changed', () => {
  let writes = 0, cur = '';
  const el = { get innerHTML() { return cur; }, set innerHTML(v) { writes++; cur = v; } };
  const p = createPanel(el);
  const d = dReady();
  p.render(1, { e: 1 }, d);
  p.render(1, { e: 1 }, d);
  assert.equal(writes, 1);
  assert.ok(cur.includes('class="cl num-kt"'));
});

test('ratioText: r is printed to 3 decimals, and to 4 once r is above 0.6 (a hot solid: kT = -1/ln r is steep there)', () => {
  assert.deepEqual([RATIO_DP, RATIO_DP_HIGH, RATIO_HIGH_FROM], [3, 4, 0.6]);
  assert.equal(ratioText(0.5), '0.500');
  assert.equal(ratioText(0.6), '0.600', 'the boundary itself stays at 3 decimals');
  assert.equal(ratioText(0.6001), '0.6001');
  assert.equal(ratioText(0.8), '0.8000');
  assert.equal(ratioText(0.04), '0.040');
  const hot = shareDerive(settled(3, 400, 4), []);
  assert.ok(hot.fit.r > RATIO_HIGH_FROM, 'u = 4 is a hot solid');
  assert.match(lines1(hot)['num-kt'], /ln\(0\.\d{4}\)/);
  assert.match(measureText(hot), /r = 0\.\d{4}\./);
});

test('measureText: settling is a fragment with no number; ready is a short fragment with r and kT (in epsilon); "recorded" adds a confirmation', () => {
  const d = dReady();
  assert.equal(measureText(shareDerive(settled(3, 10, 1), [])), MEASURE_SETTLING);
  assert.equal(MEASURE_SETTLING, 'Settling: waiting for a steady histogram');
  assert.ok(!/\d/.test(MEASURE_SETTLING));
  const t = measureText(d);
  assert.equal(t, `Each step up multiplies by r = ${ratioText(d.fit.r)}. Define kT by r = e^(−ε/kT): kT = ${d.fit.kT.toFixed(2)}\u00a0ε`);
  assert.ok(t.length < 90, `${t.length} characters: two short fragments`);
  assert.equal(measureText(d, true), `${t}. Point recorded.`);
});

test('the Einstein temperature is introduced once per stage 3 view, as "Einstein temperature θ", and written θ everywhere else (no θ_E, θ<sub>E</sub>, "theta")', () => {
  for (const s of [s3('d', 500), s3('c', 240), { ...s3('d', 500), all: '1' }]) {
    const html = calcLines3(s).map(l => l.html).join('\n');
    assert.equal((html.match(/Einstein temperature θ/g) || []).length, 1, 'introduced once in the calculation');
    assert.ok(!/θ_E|θ<sub>|θE|Θ/.test(html) && !/theta/i.test(html), html);
  }
});
