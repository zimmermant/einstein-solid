import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stubElement, installSvgDocument } from './stub-dom.js';
import { createScene2, scene2OffShort, scene2OffLong, scene2OffLongCap, SCENE2_NEED_GAP, SCENE2_NEED_TWO } from '../src/scene2.js';
import { calcLines, calcLines3, readoutText, fitReadoutLines } from '../src/panel.js';
import { createScene3, SCENE3_RECORD_LINE, SCENE3_NEED_GAP, SCENE3_OFF_LINE } from '../src/scene3.js';
import { DEFAULTS } from '../src/state.js';
import { MATERIALS } from '../src/data.js';
import { TABS_EXAMPLE, TABS_CALC_TITLE, tabsSubText } from '../src/tabs.js';
import { createScene1, scene1OffText } from '../src/scene1.js';
import { calcLines1, measureText, MEASURE_SETTLING, ratioText } from '../src/panel.js';
import { shareDerive } from '../src/physics.js';
import { progressText, pointRowText, pointDeleteLabel, PROGRESS_READY, POINTS_SKIPPED } from '../src/controls1.js';
import { settled, SHARE_US, SHARE_SEED } from './share.js';
import { settleSweeps } from '../src/solid.js';
import { derive } from '../src/physics.js';
import { createControls } from '../src/controls.js';
import { createState } from '../src/state.js';
import { parsePresets, describePresets } from '../src/presets.js';
import { FIELDS, fieldShow } from '../src/fields.js';
import { UNITS, NUMBER, bareNumbers, plainSpaceNumbers, unlistedNumerals, blankPureNumbers } from './unit-rule.js';
import { STATES } from './grid.js';
import { nb } from './nb.js';

// The unit lint: every number the page can show is followed by its unit. It builds the page's text for every
// reachable state and fails on any bare number or any plain space before a unit.

installSvgDocument();
const here = dirname(fileURLToPath(import.meta.url));
const template = readFileSync(join(here, '..', 'src', 'index.template.html'), 'utf8');

// >>> EDIT THIS: the allow-list of numeric characters that are not ASCII digits, each with its reason. <<<
// A subscript in a symbol's NAME (x₀, R₁) is a label, not a quantity; a fraction or an exponent in a formula is a pure
// number. ASCII digits in a name are NOT allowed anywhere: the lint reads them as bare numbers, so name symbols with
// subscripts (FIELDS symbols are tested for this) and spell digits as words in aria text ("R sub one").
// Every entry must actually occur in the page's text (a test below), so a stale entry is deleted, not kept.
const NON_ASCII_NUMERIC_OK = new Map([
  ['²', 'the exponent on a squared quantity in the heat capacity formula, part of the formula, not a quantity of its own']
]);
const ALLOWED = new Set(NON_ASCII_NUMERIC_OK.keys());

// >>> PURE_NUMBERS_OK: the numbers that genuinely have no unit, each with its reason (the mechanism is in test/unit-rule.js). <<<
// An entry exempts its exact text (whole: true, only a string that IS the text). It can never exempt a number that has a unit
// (blankPureNumbers refuses when a unit follows). Every entry must be used by some state, and removing it must make the lint fail
// (a test at the end of this file), so a stale entry is deleted, not kept.
// The sweeps one measurement needs (burn-in plus sampled sweeps) at the u of the stage 1 grid: 60 up to u = 1, 136 at u = 2, 240 at u = 3, 376 at u = 4.
const PROGRESS_MAXES = [...new Set([0.05, 0.5, 1, 2, 3, 4].map(u => 2 * settleSweeps(u)))];
const LEVELS = Array.from({ length: 9 }, (_, n) => n);
const TICKS = ['0', '0.5', '1', '2', '3', '4'];
const TICKS3 = ['5', '10', '15', '20', '25', '50', '100', '150', '200', '250', '300', '400', '600', '800', '1000', '1200', '1.5', '2.5'];
const PURE_NUMBERS_OK = [
  { text: '− 1', why: 'the 1 in the denominators e^(ε/kT) − 1: a pure number in the formula' },
  ...LEVELS.map(n => ({ text: `n = ${n}`, why: `the level number of the ladder's level ${n}: a count of steps, not a quantity` })),
  ...['1. Share the energy', '2. One oscillator', '3. Real solids'].map(t => ({ text: t, why: `the stage tab "${t}": the number names the stage, it is not a quantity` })),
  ...TICKS.map(t => ({ text: t, whole: true, why: `axis tick label ${t}: its unit is in the axis label, "(ε)" or "(k)"` })),
  // Stage 3. The 3 of 3R is part of the symbol for three times the gas constant (24.94 J/(mol·K) is written beside it every time it is
  // printed as a quantity). The ticks of the temperature axis (K), of the molar heat capacity axis (J/(mol·K)) and of the ratio axis
  // T/θ (a pure ratio of two temperatures) carry their unit or their meaning in the axis label. The data sources are citations: the
  // numbers in them are a volume, a page and a year (an entry for each source text in data.js, and for no other string).
  // Stage 1 and stage 2 named as places (the legend of the all view, stage 2's readout, stage 3's bridge line, the "record 2 points" note): a stage number, not a quantity.
  { text: 'stage 1', why: 'the stage named as a place, "stage 1": its number names the stage, it is not a quantity' },
  { text: 'stage 2', why: 'the stage named as a place, "stage 2" in the bridge line of stage 3: its number names the stage, it is not a quantity' },
  { text: '3 NA', why: 'the 3 of "3 N_A oscillators" (N_A, Avogadro\'s number, with its subscript read as text here): one mole holds three oscillators per atom, a count' },
  { text: 'record 2 points', why: 'the count in stage 2\'s note "record 2 points in stage 1": how many points to record, a count' },
  { text: '3R', why: 'the 3 of 3R: the classical molar heat capacity written as a symbol, three times the gas constant; its value is printed beside it with the unit' },
  ...TICKS3.map(t => ({ text: t, whole: true, why: `axis tick label ${t}: its unit is in the axis label "(K)" or "(J/(mol·K))", or the axis is the pure ratio T/θ` })),
  ...[...new Set(MATERIALS.map(m => m.source))].map(t => ({ text: t, whole: true, citation: true, why: 'a published source as cited: the numbers in it are a volume, a page, a table and a year, not quantities' })),
  // Stage 1. A level number is a count of energy units held (the legend of the atom grid, the x axis of the histogram): the unit is in
  // the title ("units held"). The histogram's y axis is a fraction of the atoms, a pure ratio. The progress and the badges are counts of
  // sweeps and of points: their texts are whole strings, one entry each, so no number with a unit can hide behind them.
  ...['6', '7', '8', '9', '11', '12'].map(t => ({ text: t, whole: true, why: `a level number ${t} on the histogram's x axis or in the legend: a count of energy units held, named in the axis title` })),
  { text: '8+', whole: true, why: 'the legend swatch for eight units or more: a count of energy units held' },
  ...['0.1', '0.2', '0.4', '0.6', '0.8', '0.001', '0.01'].map(t => ({ text: t, whole: true, why: `y axis tick ${t} of the histogram: a fraction of the atoms, a pure ratio named in the axis title` })),
  ...PROGRESS_MAXES.flatMap(max => Array.from({ length: max + 1 }, (_, k) => ({ text: progressText(k, max), whole: true, why: 'the settling progress: sweeps done out of the sweeps needed, counts' }))),
  ...Array.from({ length: 80 }, (_, i) => ({ text: tabsSubText('2', { points: i + 1, pairs: 0 }), whole: true, why: 'a tab badge counting the recorded points: a count' })),
  ...Array.from({ length: 80 }, (_, i) => ({ text: tabsSubText('3', { points: i + 2, pairs: i + 1 }), whole: true, why: 'a tab badge counting the heat capacities built from the points: a count' })),
  // The off-plot notes: how many of the student's points a plot left out. A count of points, said in the same sentence.
  ...[scene2OffShort].flatMap(f => Array.from({ length: 80 }, (_, i) => ({ text: f(i + 1), whole: true, why: 'an off-plot note: a count of the student\'s points left out of the plot' }))),
  // "N of your points off this plot" is the whole note of stage 1's energy plot and the start of stage 2's energy-plot note, which goes on with a temperature
  // and its unit, "(kT above 4 ε)": so only the count with its words is exempt, not the whole string.
  ...Array.from({ length: 80 }, (_, i) => ({ text: `${i + 1} of your points off this plot`, why: 'the count in the stage 2 energy plot\'s off-plot note; the temperature after it carries its unit' }))
];

// THE NAMED EXEMPTION FOR r. r = (fraction on a level up) / (fraction on a level) is a ratio of two fractions: a pure number with no unit.
// Its value is printed to 3 decimals in exactly two places, the numbers line of the calculation, "kT = −ε / ln(0.500) ≈ 1.44 ε", and the
// readout, "...by r = 0.500, a pure number...". The text of the entries depends on the state's r, so they are built per state; a state that
// prints r uses each entry exactly once (a test below), and an entry never exempts a number that has a unit (blankPureNumbers refuses).
const pureR = (r) => [
  { text: `ln(${r})`, why: 'r inside ln(r): the ratio of two fractions of the atoms, a pure number' },
  { text: `r = ${r}.`, why: 'the fitted ratio r as the readout prints it, ending its fragment: a pure number' }
];
// Stage 2's readout ends "Each level up: chance × r = e^(−ε/kT) ≈ 0.368, ...": the value of the same r at the printed kT, a pure number (built from the text's own sign and number).
const readoutR = (str) => {
  const m = str.match(/e\^\(−ε\/kT\) ([=≈<]) (\d\.\d{3}),/);
  assert.ok(m, `no r fragment in "${str}"`);
  return [{ text: `e^(−ε/kT) ${m[1]} ${m[2]}`, why: 'r = e^(−ε/kT), the ratio of stage 1 at the printed kT: a pure number, the one named exemption for r' }];
};

// >>> EDIT THIS: how many numbers ONE state shows in each source, measured once. <<<
// The lint also fails if it looks at too few numbers (it could pass by checking nothing). Each floor is
// FLOOR_SHARE of (measured per-state count x number of states), so small changes do not trip it but a lint that has
// stopped seeing the figure does. To recalibrate after you change what a source shows: run `node --test
// test/units.test.js`; a floor failure prints the numbers actually seen per state; set the matching entry to that
// (rounded down). Measured on the toy (minimum over the grid): the figure shows 4 numbers per state, the calculation 6
// (7 when x = 0 adds its note), the controls 4 (a readout and an aria-valuetext for each of the 2 inputs).
const MEASURED_PER_STATE = { scene: { units: 9, exempt: 27 }, calc: { units: 6, exempt: 4 }, controls: { units: 12, exempt: 0 } };
const FLOOR_SHARE = 0.85;
const floor = (perState) => Math.floor(FLOOR_SHARE * perState * STATES.length);

const plain = (html) => html.replace(/<[^>]*>/g, '').replaceAll('&lt;', '<');      // tags dropped, the one entity the page writes decoded

// Every string checked, and how many numbers were looked at, so the lint cannot pass by checking nothing.
const seen = { strings: 0, numbers: 0, exempt: 0 };      // numbers the unit rule judged (each followed by its unit) and numbers a named exemption covered: counted apart
const offenders = [];
const plainSpace = [];
const allowedSeen = new Set();
const pureSeen = new Map();         // PURE_NUMBERS_OK entry -> the first string it was used in
function lint(str, where, exempt = PURE_NUMBERS_OK) {
  assert.equal(typeof str, 'string', where);
  seen.strings++;
  // Only numbers the unit rule really judges are counted: an exempted text (a tick label, "− 1", "n = 3") is blanked first, so a lint that sees
  // only exempt texts cannot satisfy the floors.
  const exempted = blankPureNumbers(str, exempt);
  const judged = (exempted.text.match(NUMBER) || []).length;
  seen.numbers += judged;
  seen.exempt += (str.match(NUMBER) || []).length - judged;
  for (const ch of str) if (ALLOWED.has(ch)) allowedSeen.add(ch);
  const odd = unlistedNumerals(str, ALLOWED);
  assert.deepEqual(odd, [], `${where}: numeric character(s) ${odd.join(' ')} not allow-listed in NON_ASCII_NUMERIC_OK: "${str}"`);
  for (const e of exempted.used) if (!pureSeen.has(e)) pureSeen.set(e, str);
  for (const b of bareNumbers(str, exempt)) offenders.push(`${where}: ${b}`);
  for (const b of plainSpaceNumbers(str)) plainSpace.push(`${where}: ${b}`);
}
function verdict(source) {
  const mine = offenders.filter(o => o.startsWith(source));
  assert.deepEqual(mine.slice(0, 5), [], `${mine.length} number(s) without a unit; first ones: ${mine.slice(0, 5).join(' || ')}`);
  const sp = plainSpace.filter(o => o.startsWith(source));
  assert.deepEqual(sp.slice(0, 5), [], `${sp.length} number(s) with a plain space before the unit (must be U+00A0); first ones: ${sp.slice(0, 5).join(' || ')}`);
}
const mark = () => ({ n: seen.numbers, x: seen.exempt });
// Two counts per source, each with its own floor and ceiling: `units` (numbers followed by their unit, judged by the rule) and `exempt`
// (numbers a named exemption covered: ticks, "− 1", level numbers). An exempt text is never counted as a measured number, so a lint that
// has stopped seeing the quantities cannot hide behind the tick labels. per = { units, exempt } numbers per state.
function enoughOf(source, before, states, per, table) {
  for (const [what, got] of [['units', seen.numbers - before.n], ['exempt', seen.exempt - before.x]]) {
    const want = per[what], avg = got / states, set = `set ${table}.${source}.${what} to ${Math.floor(avg)}`;
    const lo = Math.floor(FLOOR_SHARE * want * states);
    assert.ok(got >= lo, `the lint saw only ${got} ${what} numbers in ${source} over ${states} states (${avg.toFixed(2)} per state); floor ${lo}. If that is right, ${set}.`);
    assert.ok(avg <= want / FLOOR_SHARE, `${source} shows ${avg.toFixed(2)} ${what} numbers per state, far more than the recorded ${want}: the floor is too weak. Calibrate it: ${set}.`);
  }
}
const enough = (source, before, perState) => enoughOf(source, before, STATES.length, perState, 'MEASURED_PER_STATE');

// ---- the rule itself, on known strings --------------------------------------------------------
test('the rule: UNITS is ordered longest-first (prefixed units before the unit they contain)', () => {
  const lens = UNITS.map(u => u.length);
  assert.deepEqual(lens, [...lens].sort((a, b) => b - a));
});

// The rule's self-tests are built from YOUR `UNITS`, so they need no edit when you change the list: every listed unit is accepted
// after a number (several shapes), and each is rejected when a letter or a digit is glued to it. Bare numbers are fixed samples.
const SHAPES = ['5~U', '.5~U', '−0.30~U', '(1.8~U)²', 'x = 0.20~U,', 'F = 2~U × 3~U = 6~U', 'x 5~U → 0~U.', 'x 1e+60~U → 0.50~U', '½ × 2~U', 'x₀ = 0~U', '2~U (left)'];
const inUnit = (shape, u) => nb(shape.replaceAll('U', u));
test('the rule: every listed unit is accepted after a number, in every shape', () => {
  for (const u of UNITS) for (const shape of SHAPES) assert.deepEqual(bareNumbers(inUnit(shape, u)), [], `${shape} with ${u}`);
});

test('the rule: bare numbers, a glued letter or digit, an unlisted word, and a double space are rejected', () => {
  const U = UNITS.at(-1);
  for (const bad of ['100', '0', '−20 (left)', '1.00 x', 'k = 0, so', `F = 100 × 2~${U}`, `300 / 2~${U}`, `1e+60 → 2~${U}`, '5~zzzz', `100  ${U}`.replace(' ', nb('~')), 'R1 = 5~' + U])
    assert.ok(bareNumbers(nb(bad)).length > 0, bad);
  for (const u of UNITS) {
    assert.ok(bareNumbers(`5  ${u}`).length > 0, `two spaces before ${u}`);
    // A unit that STARTS with another listed unit ('N·m' starts with 'N') is read as the shorter one when the next character
    // is not an ASCII letter, digit or '/': a known limit of the whole-word check, so those are not asserted here.
    if (UNITS.some(v => v !== u && u.startsWith(v))) continue;
    assert.ok(bareNumbers(nb(`5~${u}x`)).length > 0, `a letter glued to ${u}`);
    assert.ok(bareNumbers(nb(`5~${u}2`)).length > 0, `a digit glued to ${u}`);
  }
});

test('the rule: a plain space between a number and its unit is an offence, a no-break space is not; no space at all is fine', () => {
  for (const u of UNITS) {
    assert.deepEqual(plainSpaceNumbers(nb(`50~${u} = (2~${u})`)), [], u);
    assert.deepEqual(plainSpaceNumbers(`50${u}`), [], `${u} with no space ("40°")`);
    assert.ok(plainSpaceNumbers(`50 ${u}`).length > 0, `${u}: plain space`);
    assert.ok(plainSpaceNumbers(nb(`2~${u} = 10 ${u}`)).length > 0, `${u}: second number`);
  }
});

test('the rule: numerals that are not ASCII digits need an allow-list entry; ASCII digits in a name are bare numbers', () => {
  assert.deepEqual(unlistedNumerals('U = ½ × k × x²', new Set(['½', '²'])), []);
  assert.deepEqual(unlistedNumerals('x₀ and R₁', new Set(['₀'])), ['₁']);
  assert.deepEqual(unlistedNumerals('R₁ ≈ ① ⅓', new Set(['₁'])), ['①', '⅓']);
  assert.deepEqual(unlistedNumerals('plain 12 digits', new Set()), []);
  assert.ok(bareNumbers(nb('R1 = 40~Ω')).some(b => b.startsWith('1 in')), 'R1 reads as the number 1');
  assert.deepEqual(bareNumbers(nb('R₁ = 40~ε')), [], 'R₁ is a name once ₁ is allow-listed');
});

test('the lint itself: an unlisted numeral, a bare number and a plain space each make lint() fail its verdict', () => {
  const strings0 = seen.strings, numbers0 = seen.numbers, exempt0 = seen.exempt, off0 = offenders.length, plain0 = plainSpace.length;
  assert.throws(() => lint('R₁ = 5' + nb('~ε'), 'self-test'), /not allow-listed/);
  lint('self 7', 'selftest-bare');
  lint('self 7 ε', 'selftest-plain');
  assert.equal(offenders.filter(o => o.startsWith('selftest-bare')).length, 1);
  assert.equal(plainSpace.filter(o => o.startsWith('selftest-plain')).length, 1);
  assert.throws(() => verdict('selftest-bare'), /without a unit/);
  assert.throws(() => verdict('selftest-plain'), /plain space/);
  // take the self-test strings back out, so the real verdicts and counts below are not affected by them
  offenders.length = off0; plainSpace.length = plain0; seen.strings = strings0; seen.numbers = numbers0; seen.exempt = exempt0;
});

// ---- the figure: every text of every state ----------------------------------------------------
test('unit lint: the figure (scene2.js) for every state of the grid', () => {
  const before = mark();
  for (const s of STATES) {
    const svg = stubElement('svg');       // a fresh figure per state: what is drawn is exactly this state's text
    createScene2(svg).render(s);
    for (const n of svg.children) if (n.tag === 'text') lint(n.textContent, `scene ${JSON.stringify(s)}`);
  }
  enough('scene', before, MEASURED_PER_STATE.scene);
  verdict('scene');
});

// ---- the calculation --------------------------------------------------------------------------
test('unit lint: the calculation (panel.js) for every state of the grid', () => {
  const before = mark();
  let lines = 0;
  for (const s of STATES) {
    for (const l of calcLines(s)) { lint(plain(l.html), `calc ${JSON.stringify(s)} ${l.key}`); lines++; }
  }
  assert.ok(lines >= 2 * STATES.length, `only ${lines} calculation lines`);
  const lintReadout = (s, where) => { const str = readoutText(s); lint(str, where, [...PURE_NUMBERS_OK, ...readoutR(str)]); };
  for (const s of STATES.filter((_, i) => i % 50 === 0)) lintReadout(s, `calc readout ${JSON.stringify(s)}`);
  for (const t of [0.05, 0.1, 0.13]) lintReadout({ t }, `calc readout (value below 0.001) t=${t}`);      // "< 0.001 ε": the unit follows the number
  assert.ok(bareNumbers(readoutText({ t: 1 }), PURE_NUMBERS_OK).length > 0, 'without the exemption the bare r of the readout would fail the lint');
  enough('calc', before, MEASURED_PER_STATE.calc);
  verdict('calc');
});

// ---- the page's static text -------------------------------------------------------------------
// Visible text of the template: tags dropped, plus the attributes a reader or a screen reader gets.
function templateStrings(html) {
  const body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/&nbsp;/g, nb('~'));   // the browser reads the entity as U+00A0
  const out = [];
  for (const m of body.matchAll(/\b(?:aria-label|aria-valuetext|title|alt|placeholder)="([^"]*)"/g)) out.push(`attr: ${m[1]}`);
  for (const m of body.matchAll(/<title>([^<]*)<\/title>/g)) out.push(`title: ${m[1]}`);
  const visible = body.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<svg\b[\s\S]*?<\/svg>/g, ' ');
  // one string per element's text run, so a unit in the next element is not credited to a number before it
  for (const run of visible.replace(/<\/?(?:b|label)\b[^>]*>/g, '').split(/<[^>]*>/)) {
    const t = run.replace(/[ \t\r\n]+/g, ' ').trim();   // not \s: that would swallow the no-break spaces
    if (t) out.push(`text: ${t}`);
  }
  return out;
}

test('unit lint: the template (headings, scales, buttons, links, aria text)', () => {
  const strs = templateStrings(template);
  assert.ok(strs.length >= 8, `only ${strs.length} template strings`);
  assert.ok(strs.some(s => s.startsWith('attr:')), 'no aria text found');
  for (const f of FIELDS) {                       // the scale labels of every slider were seen, with their numbers
    assert.ok(strs.some(s => s.includes(fieldShow(f, f.min) + nb('~') + f.unit)), `${f.key}: its minimum label was not linted`);
    assert.ok(strs.some(s => s.includes(fieldShow(f, f.max) + nb('~') + f.unit)), `${f.key}: its maximum label was not linted`);
  }
  for (const s of strs) lint(s, 'template');
  verdict('template');
});

function rig() {
  const parts = { reset: stubElement('button'), sliders: {}, readouts: {}, zeros: {}, marks: {} };
  for (const f of FIELDS) {
    parts.sliders[f.key] = stubElement('input');
    parts.readouts[f.key] = stubElement('b');
    if (f.snap) parts.zeros[f.key] = stubElement('span');
    if (f.mark) parts.marks[f.key] = stubElement('span');
  }
  const state = createState();
  return { parts, state, controls: createControls(stubElement(), state, parts) };
}

test('unit lint: each slider readout with the unit that follows it on the page, and its aria-valuetext', () => {
  // The readout node holds only the number; the page prints the unit right after it. Compose the sentence as the
  // template has it (the <b id="x-readout"> element's text replaced by what controls.js wrote).
  const sentence = (id) => {
    const m = template.match(new RegExp(`<b id="${id}"[^>]*>[^<]*</b>([^<]*)<`));
    assert.ok(m, `no <b id="${id}"> followed by text`);
    return m[1].replace(/&nbsp;/g, nb('~'));
  };
  const { parts, state, controls } = rig();
  const before = mark();
  for (const s of STATES) {
    state.set(s);
    controls.render(state.getState());
    for (const f of FIELDS) {
      lint(parts.readouts[f.key].textContent + sentence(`${f.id}-readout`), `controls ${f.key} readout ${s[f.key]}`);
      lint(parts.sliders[f.key].attrs['aria-valuetext'], `controls ${f.key} aria-valuetext ${s[f.key]}`);
    }
  }
  enough('controls', before, MEASURED_PER_STATE.controls);
  verdict('controls');
});

// ---- the link note ----------------------------------------------------------------------------
// URLs built from FIELDS: for each input a valid, an off-step, an out-of-range, a pasted-minus, a junk and a very
// long value, alone and mixed, so every kind of note is produced.
const URLS = ['', '?foo=1&bar=2'];
for (const f of FIELDS) {
  const mid = f.default, off = f.min + 0.4 * f.step, far = f.max + 7 * f.step;
  URLS.push(`?${f.key}=${mid}`, `?${f.key}=${off}`, `?${f.key}=${far}`, `?${f.key}=-${far}`, `?${f.key}=−${f.step}`, `?${f.key}=-0`,
    `?${f.key}=.5`, `?${f.key}=1.`, `?${f.key}=+${mid}`, `?${f.key}=1e3`, `?${f.key}=abc`, `?${f.key}=12abc`, `?${f.key}=0x10`, `?${f.key}=1,5`,
    `?${f.key}=${'9'.repeat(60)}`, `?${f.key}=${'a1'.repeat(40)}`, `?${f.key}=` + '%F0%9F%98%80'.repeat(45), `?${f.key}=${mid + f.step / 1000}`);
}
URLS.push('?' + FIELDS.map(f => `${f.key}=${f.max}`).join('&'),
  '?' + FIELDS.map(f => `${f.key}=${f.min + 0.4 * f.step}`).join('&'),
  '?' + FIELDS.map((f, i) => `${f.key}=${i % 2 ? 'junk' : f.max + 9 * f.step}`).join('&'));

function stripEcho(p, text) {
  // The user's literal text after '=' in each ignored entry is theirs; the rest of the note is ours.
  let out = text;
  for (const entry of p.ignored) {
    const kept = entry.replace(/=.*(?= \([^()]*\)$)/s, '=ECHO');
    assert.ok(out.includes(entry), `the note lacks its ignored entry "${entry}"`);
    out = out.replace(entry, kept);
  }
  return out;
}

test('unit lint: the link note (describePresets) over a table of URLs built from FIELDS', () => {
  const before = mark();
  let withAdjusted = 0, withIgnored = 0;
  for (const search of URLS) {
    const p = parsePresets(search);
    if (p.adjusted.length) withAdjusted++;
    if (p.ignored.length) withIgnored++;
    lint(stripEcho(p, describePresets(p)), `link ${search.length > 60 ? search.slice(0, 30) + '...' : search}`);
  }
  assert.ok(withAdjusted >= 3 * FIELDS.length && withIgnored >= 5 * FIELDS.length, `table too thin: ${withAdjusted} adjusted, ${withIgnored} ignored`);
  assert.ok(seen.numbers - before.n >= 10 * FIELDS.length, `only ${seen.numbers - before.n} numbers checked in the link notes`);
  verdict('link');
});

// ---- stage 3: the figure, the calculation, the fit readout and the example link, over every material and a grid of theta ----------
// Every material, both views, and a grid of theta (125 K apart from 40 K to the top, plus room temperature and the top). The figure
// is also drawn with student pairs, so the legend line and "your solid" are both seen.
const THETAS3 = [...Array.from({ length: 16 }, (_, i) => 40 + 125 * i), 295, 2000];
const stage3 = (mat, th, over = {}) => ({ ...DEFAULTS, stage: '3', mat, [`th${mat}`]: th, ...over });
const MEASURED3 = { fig3: { units: 1, exempt: 16 }, panel3: { units: 10, exempt: 7 }, fit3: { units: 1, exempt: 3 } };       // numbers per state, minimum over the grid (the floor test below prints what it saw)
const enough3 = (source, before, states, perState) => enoughOf(source, before, states, perState, 'MEASURED3');

test('unit lint: stage 3\'s figure (every text and the aria-label) for every material, both views, a grid of theta, with and without student pairs', () => {
  const before = mark();
  let states = 0;
  for (const m of MATERIALS) for (const all of ['0', '1']) for (const th of THETAS3) for (const [pairs, nPoints] of [[[], 0], [[], 3], [[{ kT: 1, C: 0.9 }], 2], [[{ kT: 1, C: 0.9 }, { kT: 9, C: 1 }], 3]]) {
    states++;
    const s = stage3(m.key, th, { all });
    const svg = stubElement('svg');
    createScene3(svg).render(s, derive(s), pairs, nPoints);
    const where = `fig3 ${m.key} all=${all} theta=${th}`;
    for (const n of svg.children) if (n.tag === 'text') lint(n.textContent, where);
    lint(svg.attrs['aria-label'], `${where} aria-label`);
  }
  assert.equal(states, 4 * 2 * 18 * 4);
  enough3('fig3', before, states, MEASURED3.fig3);
  verdict('fig3');
});

test('unit lint: stage 3\'s calculation (every line) for every material and a grid of theta', () => {
  const before = mark();
  let states = 0;
  for (const m of MATERIALS) for (const th of THETAS3) {
    states++;
    const lines = calcLines3(stage3(m.key, th));
    assert.equal(lines.length, 4);
    for (const l of lines) lint(plain(l.html), `panel3 ${m.key} theta=${th} ${l.key}`);
  }
  enough3('panel3', before, states, MEASURED3.panel3);
  verdict('panel3');
});

test('unit lint: the fit readout (each line) for every material and a grid of theta', () => {
  const before = mark();
  let states = 0;
  for (const m of MATERIALS) for (const th of THETAS3) {
    states++;
    for (const [i, line] of fitReadoutLines(derive(stage3(m.key, th))).entries()) lint(line, `fitreadout ${m.key} theta=${th} line ${i}`);
  }
  enough3('fit3', before, states, MEASURED3.fit3);
  verdict('fitreadout');
});

// ---- stage 1: the figure, the calculation, the readout, the controls' own texts -------------------------------------------------
// Seeded solids at u = 0.05, 0.5, 1, 2, 4 (settled, and unsettled), both scales, with and without recorded points.
const FIVE_POINTS = [0.5, 1, 1.5, 2, 3].map((u, i) => ({ u, kT: 0.9 + 0.5 * i }));
const stage1 = (u, over = {}) => ({ ...DEFAULTS, stage: '1', e: u, ...over });
const MEASURED1 = { fig1: { units: 0, exempt: 37 }, panel1: 3, readout1: 3 };
const share1 = [];
for (const u of SHARE_US) for (const sweeps of [0, 400]) share1.push({ u, sweeps, snap: settled(SHARE_SEED, sweeps, u) });

test('unit lint: stage 1\'s figure (every text) for u = 0.05 to 4, settled and not, both scales, with and without points', () => {
  const before = mark();
  let states = 0;
  for (const { u, sweeps, snap } of share1) for (const scale of ['linear', 'log']) for (const points of [[], FIVE_POINTS, [{ u: 4, kT: 4.4 }]]) {
    states++;
    const svg = stubElement('svg');
    const s = stage1(u, { scale });
    createScene1(svg).render(s, derive(s, { snapshot: snap, points }), snap);
    for (const n of svg.children) if (n.tag === 'text') lint(n.textContent, `fig1 u=${u} sweeps=${sweeps} ${scale} points=${points.length}`);
  }
  assert.equal(states, 5 * 2 * 2 * 3);
  enough3('fig1', before, states, MEASURED1.fig1);
  verdict('fig1');
});

test('unit lint: stage 1\'s calculation and readout, with r as the one named exemption, used exactly once per line that prints it', () => {
  const before = mark();
  let states = 0, printed = 0;
  for (const { u, sweeps, snap } of share1) {
    const d = shareDerive(snap, []);
    const entries = d.fit.ready ? pureR(ratioText(d.fit.r)) : [];
    const exempt = [...PURE_NUMBERS_OK, ...entries];
    for (const l of calcLines1(stage1(u), d)) {
      states++;
      const str = plain(l.html);
      lint(str, `panel1 u=${u} sweeps=${sweeps} ${l.key}`, exempt);
      if (l.key === 'num-kt' && d.fit.ready) {
        printed++;
        assert.deepEqual(blankPureNumbers(str, entries).used, [entries[0]], 'the ln(r) entry is used once in the numbers line, the other not at all');
        assert.ok(bareNumbers(str, PURE_NUMBERS_OK).length > 0, 'without the exemption the bare r would fail the lint');
      }
    }
    for (const recorded of [false, true]) {
      const str = measureText(d, recorded);
      lint(str, `readout1 u=${u} sweeps=${sweeps} ${recorded}`, exempt);
      if (d.fit.ready) {
        assert.deepEqual(blankPureNumbers(str, entries).used, [entries[1]], 'the "r = ..." entry is used once in the readout, the other not at all');
        assert.ok(bareNumbers(str, PURE_NUMBERS_OK).length > 0);
      }
    }
  }
  assert.ok(printed >= 4, `only ${printed} ready states printed r`);
  assert.equal(states, 10 * 3);
  assert.ok(seen.numbers - before.n > 0);
  verdict('panel1');
  verdict('readout1');
});

test('unit lint: the controls\' own texts (progress, settled, a list row, its delete label, the badges, the empty readout) carry units or are listed counts', () => {
  for (const max of PROGRESS_MAXES) for (let k = 0; k <= max; k++) lint(progressText(k, max), `ctl1 progress ${k} of ${max}`);
  lint(PROGRESS_READY, 'ctl1 ready');
  lint(MEASURE_SETTLING, 'ctl1 settling');
  for (const u of [0.05, 0.1, 0.15, 1, 2.05, 4]) for (const kT of [0.31, 1.44, 4.48, 12.5]) {
    lint(pointRowText(u, kT), `ctl1 row u=${u} kT=${kT}`);
    lint(pointDeleteLabel(u, kT), `ctl1 delete u=${u} kT=${kT}`);
  }
  for (let n = 1; n <= 80; n++) { lint(tabsSubText('2', { points: n, pairs: 0 }), `ctl1 badge2 ${n}`); lint(tabsSubText('3', { points: n + 1, pairs: n }), `ctl1 badge3 ${n}`); }
  assert.equal(pointRowText(1, 1.4427), nb('u = 1.00~ε, kT = 1.44~ε'));
  assert.equal(progressText(23, 60), 'settling 23 of 60');
  assert.equal(progressText(23, 376), 'settling 23 of 376');
  verdict('ctl1');
});

test('unit lint: the off-plot notes (stage 1 and stage 2, both plots) carry a count of points and, where there is one, a unit', () => {
  for (let n = 1; n <= 80; n++) for (const f of [scene1OffText, scene2OffShort, scene2OffLong, scene2OffLongCap]) lint(f(n), `offnote ${f.name} ${n}`);
  // the reasons a plot shows no heat capacity, and the list's reason for a skipped row
  for (const str of [SCENE2_NEED_GAP, SCENE2_NEED_TWO, SCENE3_NEED_GAP, SCENE3_OFF_LINE, POINTS_SKIPPED]) lint(str, `offnote reason "${str}"`);
  verdict('offnote');
  // and they are what the figures draw
  const snap = settled(SHARE_SEED, 70, 1);
  const svg = stubElement('svg'), s = stage1(1);
  createScene1(svg).render(s, derive(s, { snapshot: snap, points: [{ u: 4, kT: 5.6 }] }), snap);
  assert.ok(svg.children.some(n => n.tag === 'text' && n.textContent === scene1OffText(1)));
  const svg2 = stubElement('svg'), s2 = { ...DEFAULTS, stage: '2' };
  createScene2(svg2).render(s2, derive(s2), { points: [{ u: 1, kT: 1 }, { u: 1, kT: 9 }], pairs: [{ kT: 9, C: 1 }] });
  const t2 = svg2.children.filter(n => n.tag === 'text').map(n => n.textContent);
  assert.ok(t2.includes(scene2OffShort(1)) && t2.includes(scene2OffLongCap(1)));
});

test('the r exemption never excuses a number that has a unit, and is built from the state\'s own r (another r does not match)', () => {
  const [ln, say] = pureR('0.500');
  assert.deepEqual(bareNumbers(nb('kT = −ε / ln(0.500) ≈ 1.44~ε'), [ln]), []);
  assert.ok(bareNumbers(nb('kT = −ε / ln(0.501) ≈ 1.44~ε'), [ln]).length > 0);
  assert.deepEqual(blankPureNumbers(nb('r = 0.500~ε'), [say]).used, [], 'with a unit it is a quantity: the entry does not apply');
  assert.ok(bareNumbers(nb('r = 0.5001. Define'), [say]).length > 0, 'a digit glued to the entry is another number');
  assert.deepEqual(bareNumbers(nb('r = 0.500. Define'), [say]), [], 'the entry ends in its full stop');
});

test('unit lint: the headings and the example links the tabs write (every stage)', () => {
  for (const t of Object.values(TABS_CALC_TITLE)) lint(t, 'tabsui title');
  for (const e of Object.values(TABS_EXAMPLE)) lint(e.text, 'tabsui example');
  verdict('tabsui');
});

test('unit lint: the stage 3 fit readout\'s good state adds words, and the 3R label of the figure carries its unit', () => {
  const good = fitReadoutLines(derive(stage3('c', 225)))[0];
  assert.ok(good.includes('closest this model gets') && !good.includes('good fit'));
  const svg = stubElement('svg');
  const s = stage3('c', 225);
  createScene3(svg).render(s, derive(s), []);
  assert.ok(svg.children.some(n => n.tag === 'text' && n.textContent === nb('3R = 24.94~J/(mol·K)')));
});

test('the lint saw enough, and every allow-listed numeral really occurs on the page', () => {
  assert.ok(seen.strings > 4 * STATES.length, `strings checked: ${seen.strings}`);
  assert.ok(seen.numbers > 0 && seen.exempt > 0, `numbers judged: ${seen.numbers}, covered by an exemption: ${seen.exempt}`);
  const never = [...ALLOWED].filter(ch => !allowedSeen.has(ch));
  assert.deepEqual(never, [], `allow-listed but never shown (delete the entry): ${never.join(' ')}`);
});

// ---- the pure-number exemptions (PURE_NUMBERS_OK) -----------------------------------------------
test('pure numbers: an entry exempts its exact text only, never a number that has a unit, never a number glued to more digits', () => {
  const ok = [{ text: '− 1', why: 'x' }, { text: 'n = 3', why: 'x' }, { text: '4', whole: true, why: 'x' }];
  assert.deepEqual(bareNumbers(nb('ε / (e^(ε/(0.50~ε)) − 1)'), ok), [], 'the denominator 1 is exempt');
  assert.ok(bareNumbers(nb('(e^(ε/(0.50~ε)) − 1)')).length > 0, 'and a bare number without the entry');
  assert.deepEqual(bareNumbers('n = 3', ok), []);
  assert.ok(bareNumbers('n = 30', ok).length > 0, 'a digit glued to the entry is another number');
  assert.ok(bareNumbers('in = 3', ok).length > 0, 'a letter glued before a word-like entry');
  assert.deepEqual(bareNumbers('4', ok), []);
  assert.ok(bareNumbers('4.5', ok).length > 0, 'whole: only a string that IS the text');
  assert.ok(bareNumbers('a 4', ok).length > 0, 'whole: not a fragment');
  // a unit after the exempted text means the number is a quantity: the entry does not apply and the unit rule judges it
  assert.deepEqual(blankPureNumbers(nb('n = 3~ε'), ok).used, []);
  assert.deepEqual(bareNumbers(nb('n = 3~ε'), ok), [], 'it has its unit, so it is fine as a quantity');
  assert.deepEqual(bareNumbers(nb('n = 3~zzzz'), ok), [], 'text after it that is not a unit does not change that it is a pure number');
});

// An exempted text must not mention a unit symbol (ε, k, K, %). The guard is a function so a test can show it CAN fail (it used to be inline with a
// second clause, `|| text === '− 1'`, that no text could ever need: the assertion could not tell a good entry from a bad one in review).
const carriesUnitSymbol = (text) => /ε|k|K|%/.test(text.replace(/n = /, ''));
test('pure numbers: the guard against a unit symbol in an exempted text rejects texts that carry one, and accepts the real entries', () => {
  for (const bad of ['5 ε', 'u = 4 K', '3 k', '50 %', 'kT = 4', '− 1 ε']) assert.equal(carriesUnitSymbol(bad), true, bad);
  for (const e of PURE_NUMBERS_OK.filter(x => !x.citation)) assert.equal(carriesUnitSymbol(e.text), false, e.text);
  assert.equal(carriesUnitSymbol('n = 3'), false);
  assert.equal(carriesUnitSymbol('− 1'), false);
});

test('pure numbers: every entry is used by some state of the page, and removing any entry makes the lint fail', () => {
  const unused = PURE_NUMBERS_OK.filter(e => !pureSeen.has(e)).map(e => e.text);
  assert.deepEqual(unused, [], `PURE_NUMBERS_OK entries no state uses (delete them): ${unused.join(' | ')}`);
  for (const e of PURE_NUMBERS_OK) {
    const without = PURE_NUMBERS_OK.filter(x => x !== e);
    const str = pureSeen.get(e);
    assert.deepEqual(bareNumbers(str, PURE_NUMBERS_OK), [], `"${str}" passes with the entry "${e.text}"`);
    assert.ok(bareNumbers(str, without).length > 0, `removing the entry "${e.text}" does not make "${str}" fail`);
    assert.ok(typeof e.why === 'string' && e.why.length > 10, `"${e.text}" needs a written reason`);
    assert.ok(bareNumbers(e.text).length > 0, `"${e.text}" has no bare number: the entry is pointless`);
    if (e.citation) assert.ok(MATERIALS.some(m => m.source === e.text), `"${e.text}": a citation entry is only for a source text of data.js`);
    else assert.ok(!carriesUnitSymbol(e.text), `"${e.text}" carries a unit symbol: a number with a unit is never exempted`);
  }
});
