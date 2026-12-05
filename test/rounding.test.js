import test from 'node:test';
import assert from 'node:assert/strict';
import { calcLines, calcLines3, readoutText } from '../src/panel.js';
import { DEFAULTS } from '../src/state.js';
import { MATERIALS } from '../src/data.js';
import { NUMBER } from './unit-rule.js';
import { unfmt } from '../src/format.js';
import { nb } from './nb.js';
import { STATES } from './grid.js';
import { MEAN_DP, CAP_DP, MOLAR_DP } from '../src/physics.js';
import { meanEnergy, heatCapacity, molarC } from '../src/einstein.js';

// A PATTERN to copy: printed arithmetic must add up. The page prints rounded numbers, and a reader with a calculator
// checks them: a printed 0.063 V + 0.938 V = 1 V is a lie at the printed precision. So for every numbers line that
// states a relation, over every state of the grid: the result computed from the PRINTED numbers must equal the
// PRINTED result exactly when the sign is "=", and must be off by at most one unit of its last printed digit when the
// sign is "≈". And the sign must not be "≈" when the printed numbers do agree.
//
// >>> EDIT THIS: one entry per numbers line that prints a relation. <<<
//   key     the line's key in calcLines
//   dp      the decimals the RESULT is printed with: the precision constant your panel uses (ENERGY_DP), never read back from
//           the printed text (fmt drops trailing zeros, so "5" or "8.66" would silently loosen the tolerance)
//   exact   gets the printed numbers on the left of the final sign, in order of appearance, and returns what a calculator gives
//   expect  which signs must occur over the grid: 'both' (the pattern needs both to be shown to work), '=' (always exact),
//           '≈' (never exact). A line that cannot reach the sign you expect is a vacuous test: change the table, not the code
const RELATIONS = [
  // <E> = ε / (e^(ε/kT) − 1): the numbers on the left are the printed kT, then the denominator's pure 1. With an exponential the printed
  // result is a rounding of an irrational number, so the sign is always "≈" (precision script, lab notebook: at 2, 3 and 4 decimals the
  // printed result is within half its last digit at every kT of the slider, so "≈ ... off by at most one last digit" holds everywhere).
  { key: 'num-e', dp: MEAN_DP, exact: ([kT]) => meanEnergy(kT), expect: '≈' },
  { key: 'num-c', dp: CAP_DP, exact: ([kT]) => heatCapacity(kT), expect: '≈' }
];

const plain = (html) => html.replace(/<[^>]*>/g, '').replaceAll('&lt;', '<');      // tags dropped, the one entity the page writes decoded

// Splits a line "LHS sign RHS" at its LAST " = ", " ≈ " or " < " (the first " = " after the symbol belongs to the left side).
function parseRelation(html) {
  const text = plain(html);
  const i = Math.max(text.lastIndexOf(' = '), text.lastIndexOf(' ≈ '), text.lastIndexOf(' < '));
  assert.ok(i > 0, `no relation sign in "${text}"`);
  const lhs = text.slice(0, i), sign = text[i + 1], rhs = text.slice(i + 3);
  const numbers = (lhs.slice(lhs.indexOf(' = ') + 3).match(NUMBER) || []).map(unfmt);   // after "F = ": the printed factors
  const result = rhs.match(NUMBER)[0];
  return { text, sign, numbers, result };
}

test('rounding: on every state, "=" means the printed numbers reproduce the printed result, "≈" means close but not equal', () => {
  const tally = Object.fromEntries(RELATIONS.map(r => [r.key, { '=': 0, '≈': 0, '<': 0 }]));
  for (const s of STATES) {
    const lines = Object.fromEntries(calcLines(s).map(l => [l.key, l.html]));
    for (const { key, dp, exact } of RELATIONS) {
      assert.ok(lines[key], `${key} missing for ${JSON.stringify(s)}`);
      const { text, sign, numbers, result } = parseRelation(lines[key]);
      assert.ok(numbers.length >= 2, `${text}: found ${numbers.length} printed numbers`);
      const diff = Math.abs(exact(numbers) - unfmt(result));
      const lastDigit = 10 ** -dp;
      if (sign === '<') {
        // A strictly positive value that would print as all zeros prints as one last digit with "<": never "= 0.000", never "≈ 0.000".
        const v = exact(numbers);
        assert.ok(v > 0 && v < lastDigit / 2, `${text}: sign "<" but a calculator gives ${v}, which does not round to zero`);
        assert.equal(unfmt(result), lastDigit, `${text}: the result after "<" is one last digit`);
        assert.ok(v < unfmt(result), `${text}: "<" is true`);
      } else if (sign === '=') assert.ok(diff < 1e-9, `${text}: sign "=" but a calculator gives ${exact(numbers)}`);
      else {
        assert.equal(sign, '≈', text);
        assert.ok(diff >= 1e-9, `${text}: sign "≈" but the printed numbers reproduce the result exactly`);
        assert.ok(diff <= lastDigit + 1e-9, `${text}: sign "≈" but the result is off by ${diff}, more than one last digit (${lastDigit}): print more decimals`);
      }
      assert.notEqual(unfmt(result), 0, `${text}: a strictly positive value must never print as zero`);
      tally[key][sign]++;
    }
  }
  // Non-vacuity: each relation must show the signs its `expect` promises. "≈" means "never exact": a state whose value would print as 0.000 says "<" instead.
  for (const { key, expect } of RELATIONS) {
    const t = tally[key];
    if (expect === '≈') {
      assert.ok(t['<'] > 0, `${key}: no state of the grid is small enough to print "<": ${JSON.stringify(t)}`);
      assert.ok(t['≈'] > 0 && t['='] === 0 && t['≈'] + t['<'] === STATES.length, `${key}: expected "≈" (or "<" where the value rounds to zero) in every state, got ${JSON.stringify(t)}`);
    } else if (expect === 'both') assert.ok(t['='] > 0 && t['≈'] > 0, `${key}: expected both signs, got ${JSON.stringify(t)}`);
    else if (expect === '=') assert.ok(t['='] === STATES.length && t['≈'] === 0, `${key}: expected "=" in every state, got ${JSON.stringify(t)}`);
    else assert.fail(`unknown expect ${expect}`);
  }
});

// The stage 2 readout's last fragment, "Each level up: chance × r = e^(−ε/kT) ≈ 0.368": r = e^(−ε/kT) at the PRINTED kT, to RATIO_DP decimals. A value that
// would print as 0.000 says "< 0.001"; "=" only when the printed r IS the value (never, with an exponential), "≈" otherwise within half a last digit.
test('rounding (stage 2 readout): r = e^(−ε/kT) over every kT of the grid is printed to 3 decimals with "≈" (or "<" where it would print as zero), never a false "="', () => {
  const tally = { '=': 0, '≈': 0, '<': 0 };
  for (const t of new Set(STATES.map(s => s.t))) {
    const text = readoutText({ ...DEFAULTS, t }).replace(/\u00a0/g, ' ');
    const m = text.match(/Each level up: chance × r = e\^\(−ε\/kT\) ([=≈<]) ([0-9.]+),/);
    assert.ok(m, text);
    const [, sign, printed] = m, v = Math.exp(-1 / t), lastDigit = 10 ** -RATIO_DP;
    assert.equal(printed.split('.')[1].length, RATIO_DP, text);
    if (sign === '<') assert.ok(v > 0 && v < lastDigit / 2 && unfmt(printed) === lastDigit, `${text}: "<" but r is ${v}`);
    else if (sign === '=') assert.ok(Math.abs(v - unfmt(printed)) < 1e-9, `${text}: "=" but r is ${v}`);
    else {
      assert.equal(sign, '≈', text);
      assert.ok(Math.abs(v - unfmt(printed)) >= 1e-9 && Math.abs(v - unfmt(printed)) <= lastDigit / 2 + 1e-9, `${text}: r is ${v}`);
    }
    tally[sign]++;
  }
  assert.ok(tally['≈'] > 10 && tally['<'] > 0 && tally['='] === 0, JSON.stringify(tally));
});

test('rounding: the parser reads a "<" line (a value too small for the printed decimals)', () => {
  const r = parseRelation(nb('⟨E⟩ = ε / (e^(ε/(0.05~ε)) − 1) &lt; <b>0.001~ε</b>'));
  assert.deepEqual(r.numbers, [0.05, 1]);
  assert.equal(r.sign, '<');
  assert.equal(r.result, '0.001');
});

test('rounding: the parser reads the printed numbers the way a person would (true minus, units, parentheses)', () => {
  const r = parseRelation(nb('⟨E⟩ = ε / (e^(ε/(0.50~ε)) − 1) ≈ <b>0.157~ε</b>'));
  assert.deepEqual(r.numbers, [0.5, 1]);
  assert.equal(r.sign, '≈');
  assert.equal(r.result, '0.157');
  assert.equal(parseRelation(nb('F = (50~N) × (−0.30~N) = <b>−15~N</b>')).sign, '=');
  assert.deepEqual(parseRelation(nb('F = (50~N) × (−0.30~N) = <b>−15~N</b>')).numbers, [50, -0.3]);
});

test('rounding: the grid holds every kT of the slider that matters (the whole 0.05 to 4 range is sampled, both ends and the default)', () => {
  const ts = new Set(STATES.map(s => s.t));
  assert.ok(ts.has(0.05) && ts.has(4) && ts.has(1) && ts.size >= 20);
});

// ---- stage 3: the numbers line at the worst point ----------------------------------------------------
// Every material and a grid of theta (every 25th step of the slider: 125 K apart, from 40 K to the top, plus room temperature).
// The printed factors on the left, in order: the 3 of 3R, then theta and T three times, then the 1 of the denominator; the result
// is the model heat capacity at the printed T and theta. T is printed exactly (data T have one decimal), theta is a whole number.
const THETAS = [...Array.from({ length: 16 }, (_, i) => 40 + 125 * i), 295, 2000];
test('rounding (stage 3): over every material and a grid of theta, "=" reproduces the printed result, "≈" is within one last digit', () => {
  const tally = { '=': 0, '≈': 0 };
  let states = 0;
  for (const m of MATERIALS) for (const th of THETAS) {
    states++;
    const s = { ...DEFAULTS, stage: '3', mat: m.key, [`th${m.key}`]: th };
    const line = calcLines3(s).find(l => l.key === 'num-c3');
    assert.ok(line, `num-c3 missing for ${m.key} ${th}`);
    const { text, sign, numbers, result } = parseRelation(line.html);
    assert.deepEqual([numbers.length, numbers[0], numbers[1], numbers[3], numbers[5], numbers.at(-1)], [8, 3, th, th, th, 1], `${text}: the printed factors`);
    assert.ok(numbers[2] === numbers[4] && numbers[4] === numbers[6], `${text}: the same T three times`);
    const diff = Math.abs(molarC(numbers[2], numbers[1]) - unfmt(result));
    const lastDigit = 10 ** -MOLAR_DP;
    if (sign === '=') assert.ok(diff < 1e-9, `${text}: sign "=" but a calculator gives ${molarC(numbers[2], numbers[1])}`);
    else {
      assert.equal(sign, '≈', text);
      assert.ok(diff >= 1e-9, `${text}: sign "≈" but the printed numbers reproduce the result exactly`);
      assert.ok(diff <= lastDigit + 1e-9, `${text}: sign "≈" but off by ${diff}, more than one last digit (${lastDigit})`);
    }
    tally[sign]++;
  }
  assert.ok(states >= 4 * 18);
  assert.ok(tally['≈'] > 0, `no state shows "≈": ${JSON.stringify(tally)}`);
  assert.equal(tally['='], 0, 'with an exponential in the formula the printed result is a rounding: "≈" in every state (as in stage 2)');
});

test('rounding (stage 3): the parser reads the substituted line as a person would (a prefix with a unit, nested parentheses)', () => {
  const r = parseRelation(nb('At 100~K: C = 3R ((240~K)/(100~K))² e^((240~K)/(100~K)) / (e^((240~K)/(100~K)) − 1)² ≈ <b>4.26~J/(mol·K)</b>'));
  assert.deepEqual(r.numbers, [3, 240, 100, 240, 100, 240, 100, 1]);
  assert.equal(r.result, '4.26');
});

// ---- stage 1: kT = −ε / ln(r) ---------------------------------------------------------------------
import { calcLines1, RATIO_DP, RATIO_DP_HIGH, RATIO_HIGH_FROM, ratioText, KT1_DP } from '../src/panel.js';
import { shareDerive } from '../src/physics.js';
import { settled, SHARE_US } from './share.js';

// The numbers line prints r to 3 decimals (4 above r = 0.6) and kT, from the unrounded fit, to 2. The sign is "=" only when the printed r
// reproduces the printed kT exactly, and "≈" otherwise. kT = −1 / ln r changes by 1 / (r ln²r) per unit of r, so the rounding of r alone (at most
// half a unit of its last digit) moves the result by up to half a unit of r's last digit times that slope, plus half a last digit of kT itself.
// Two bounds are tested. (1) Always: the printed numbers differ by no more than their own rounding explains. (2) With 4 decimals above r = 0.6, a
// student's own −1/ln(printed r) lands within ONE last digit of the printed kT (0.01) at every r up to R_BOUND = 0.9 (see below; kT up to 9.5, past anything
// the slider reaches): the worst case is 0.0082 at r = 0.6 (3 decimals, slope 6.4) and 0.0066 at r = 0.82 (4 decimals, slope 31). Had 3 decimals
// stayed up to r = 0.7, the worst case would be 0.0106: just over a last digit.
// THE BOUND, STATED. With r printed to 4 decimals above r = 0.6, the student's own -1/ln(printed r) is within ONE last digit of kT (0.01) at every r up to
// R_BOUND = 0.9 (kT = 9.5 ε, about twice the largest the slider reaches: u = 4 gives r of about 0.8 on average and a single measurement stays under 0.9).
// A scan in steps of 7e-7 puts the first r that breaks it at 0.90285 (0.01015), so 0.9 is the stated limit, not a skipped region. No state is skipped below it.
const R_BOUND = 0.9;
function stage1Line(r, kT) {
  const html = calcLines1({ e: 1 }, { fit: { ready: true, r, kT } }).find(l => l.key === 'num-kt').html;
  return parseRelation(html);
}
test('rounding, stage 1: over the whole reachable range of r (0.01 to 0.9, every 0.0001, with a jitter) the student\'s own calculation is within one last digit of the printed kT', () => {
  let n = 0, worst = 0;
  for (let i = 100; i <= 9000; i++) {
    const r = i / 10000 + (i % 7) * 1e-6;                 // not always on a multiple of the printed digit
    if (r > R_BOUND) continue;
    const { sign, numbers, result, text } = stage1Line(r, -1 / Math.log(r));
    const diff = Math.abs(-1 / Math.log(numbers[0]) - unfmt(result));
    worst = Math.max(worst, diff);
    assert.ok(sign === '=' ? diff < 1e-9 : diff >= 1e-9 && diff <= 10 ** -KT1_DP + 1e-9, `r = ${r}: ${text}: gap ${diff} with sign ${sign}`);
    n++;
  }
  assert.ok(n > 8800, `only ${n} states`);
  assert.ok(worst > 0.005 && worst <= 10 ** -KT1_DP + 1e-9, `the worst gap ${worst}`);
  // and the bound is real, not vacuous: just past the stated limit the same check fails
  const past = stage1Line(0.90285, -1 / Math.log(0.90285));
  assert.ok(Math.abs(-1 / Math.log(past.numbers[0]) - unfmt(past.result)) > 10 ** -KT1_DP, 'at r = 0.90285 a student\'s own calculation is more than one last digit away');
});

test('rounding, stage 1: "=" means the printed r reproduces the printed kT exactly, "≈" means rounding of the printed r and kT explains the gap', () => {
  let ready = 0, approx = 0;
  for (const u of SHARE_US) for (const seed of [1, 2, 3, 4, 5, 6]) {
    const d = shareDerive(settled(seed, 400, u), []);
    const lines = Object.fromEntries(calcLines1({ e: u }, d).map(l => [l.key, l.html]));
    if (!d.fit.ready) continue;
    const { text, sign, numbers, result } = parseRelation(lines['num-kt']);
    ready++;
    assert.equal(numbers.length, 1, text);
    const r = numbers[0];
    const calc = -1 / Math.log(r), printed = unfmt(result);
    assert.equal(result, d.fit.kT.toFixed(KT1_DP), text);
    assert.ok(new RegExp(`ln\\(${ratioText(d.fit.r).replace('.', '\\.')}\\)`).test(text), `${text}: r printed to ${d.fit.r > RATIO_HIGH_FROM ? RATIO_DP_HIGH : RATIO_DP} decimals`);
    assert.equal(numbers[0].toString().replace(/^0\./, '').length <= (d.fit.r > RATIO_HIGH_FROM ? RATIO_DP_HIGH : RATIO_DP), true);
    const diff = Math.abs(calc - printed);
    if (sign === '=') assert.ok(diff < 1e-9, `${text}: sign "=" but a calculator gives ${calc}`);
    else {
      assert.equal(sign, '≈', text);
      assert.ok(diff >= 1e-9, `${text}: sign "≈" but the printed numbers reproduce the result exactly`);
      const slope = 1 / (r * Math.log(r) ** 2), dp = r > RATIO_HIGH_FROM ? RATIO_DP_HIGH : RATIO_DP;
      assert.ok(diff <= 0.5 * 10 ** -dp * slope + 0.5 * 10 ** -KT1_DP + 1e-9, `${text}: gap ${diff} is more than rounding explains (${0.5 * 10 ** -dp * slope + 0.5 * 10 ** -KT1_DP})`);
      assert.ok(r <= R_BOUND, `${text}: r = ${r} is past the range the bound covers (${R_BOUND})`);
      assert.ok(diff <= 10 ** -KT1_DP + 1e-9, `${text}: the student's own calculation is more than one last digit (${10 ** -KT1_DP}) from the printed kT: ${diff}`);
      approx++;
    }
  }
  assert.ok(ready >= 20, `only ${ready} ready states in the walk`);
  assert.ok(approx >= 18, `"≈" is the norm with a logarithm: ${approx} of ${ready}`);
});
