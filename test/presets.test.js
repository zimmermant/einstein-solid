import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, fieldSnap, fieldShow, fieldText } from '../src/fields.js';
import { parsePresets, describePresets } from '../src/presets.js';
import { CHOICES } from '../src/choices.js';
import { MATERIALS } from '../src/data.js';
import { nb } from './nb.js';
import { J } from './join.js';

const EMPTY = { values: {}, adjusted: [], ignored: [], test: { seed: null, sweeps: null } };
const parse = (...pairs) => parsePresets('?' + pairs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&'));
const note = (f, raw, to) => nb(`${f.symbol} ${fieldShow(f, raw)}${J(f.unit)}${f.unit} → ${fieldShow(f, to)}${J(f.unit)}${f.unit}`);
// An off-grid value close to min is only a VISIBLE change if the field's decimals show it: 5.4 prints as "5" for a whole-step
// field, so nothing is reported. `visibleOffGrid` gives a raw value the decimals do reveal (an out-of-range one if needed).
const visibleOffGrid = (f) => {
  const near = f.min + 0.4 * f.step;
  return fieldShow(f, near) !== fieldShow(f, f.min) ? near : f.max + 5 * f.step;
};

test('no params gives no changes and an empty description', () => {
  for (const search of [undefined, null, '', '?']) {
    const p = parsePresets(search);
    assert.deepStrictEqual(p, EMPTY, String(search));
    assert.strictEqual(describePresets(p), '', String(search));
  }
});

test('valid: every field is read by its key, alone and all together, and described with its symbol and unit', () => {
  for (const f of FIELDS) {
    const p = parse([f.key, String(f.max)]);
    assert.deepStrictEqual(p, { ...EMPTY, values: { [f.key]: f.max } }, f.key);
    assert.strictEqual(describePresets(p), nb(`From the link: ${f.symbol} = ${fieldShow(f, f.max)}${J(f.unit)}${f.unit}.`));
  }
  const all = parse(...FIELDS.map(f => [f.key, String(f.min)]));
  assert.deepStrictEqual(all.values, Object.fromEntries(FIELDS.map(f => [f.key, fieldSnap(f, f.min)])));
  assert.strictEqual(describePresets(all),
    'From the link: ' + FIELDS.map(f => nb(`${f.symbol} = ${fieldShow(f, f.min)}${J(f.unit)}${f.unit}`)).join(', ') + '.');
});

test('adjusted: a value off the grid or out of range snaps through the slider rule, and says so', () => {
  for (const f of FIELDS) {
    const off = visibleOffGrid(f);                           // off the grid (or out of range) by an amount the decimals show
    const to = fieldSnap(f, off);
    const p = parse([f.key, String(off)]);
    assert.strictEqual(p.values[f.key], to, f.key);
    assert.deepStrictEqual(p.adjusted, [note(f, off, to)], f.key);
    assert.strictEqual(describePresets(p), nb(`From the link: ${f.symbol} = ${fieldShow(f, to)}${J(f.unit)}${f.unit}. Adjusted: `) + note(f, off, to) + '.');
    const far = f.max + 5 * f.step;
    assert.strictEqual(parse([f.key, String(far)]).values[f.key], f.max, `${f.key}: clamped`);
    assert.deepStrictEqual(parse([f.key, String(far)]).adjusted, [note(f, far, f.max)]);
  }
});

test('a snap zone applies to a preset exactly as to the slider, and a preset is never -0', () => {
  for (const f of FIELDS) {
    for (const raw of ['-0', '0', '-0.0', f.snap ? String(f.snap.zone) : '0']) {
      const v = parse([f.key, raw]).values[f.key];
      assert.strictEqual(v, fieldSnap(f, Number(raw)), `${f.key}=${raw}`);
      assert.ok(!Object.is(v, -0), `${f.key}=${raw}`);
    }
  }
});

test('adjusted: a snap too small to print is no news', () => {
  for (const f of FIELDS) {
    const tiny = f.default + f.step / 1000;
    assert.deepStrictEqual(parse([f.key, String(tiny)]).adjusted, [], f.key);
    assert.deepStrictEqual(parse([f.key, String(f.default)]).adjusted, [], f.key);
  }
});

test('ignored: a value that is not a number is dropped with a note, and the other fields still apply', () => {
  const BAD = ['', 'abc', '1,2', 'Infinity', 'NaN', '1e3', '0x10', '--1', ' '];
  for (const f of FIELDS) {
    for (const raw of BAD) {
      const p = parse([f.key, raw]);
      assert.strictEqual(p.values[f.key], undefined, `${f.key}=${JSON.stringify(raw)}`);
      assert.deepStrictEqual(p.ignored, [`${f.symbol}=${raw} (use a number of ${f.unit})`]);
    }
    assert.strictEqual(describePresets(parse([f.key, 'abc'])), `From the link: nothing set. Ignored: ${f.symbol}=abc (use a number of ${f.unit}).`);
  }
  if (FIELDS.length > 1) {
    const [a, b] = FIELDS;
    const p = parse([a.key, 'abc'], [b.key, String(b.max)]);
    assert.deepStrictEqual(p, { ...EMPTY, values: { [b.key]: b.max }, ignored: [`${a.symbol}=abc (use a number of ${a.unit})`] });
  }
});

test('ignored: the echo of a rejected value is capped at 40 characters', () => {
  for (const f of FIELDS) {
    assert.deepStrictEqual(parse([f.key, 'a'.repeat(400)]).ignored, [`${f.symbol}=${'a'.repeat(40)}… (use a number of ${f.unit})`]);
    assert.strictEqual(parse([f.key, 'b'.repeat(40)]).ignored[0], `${f.symbol}=${'b'.repeat(40)} (use a number of ${f.unit})`);
    assert.ok(parse([f.key, '9'.repeat(400)]).ignored[0].startsWith(`${f.symbol}=` + '9'.repeat(40) + '…'), '400 digits overflow and are ignored');
  }
});

test('a number pasted from the screen, with the true minus sign U+2212, is read like a hyphen-minus one', () => {
  for (const f of FIELDS) {
    const p = parse([f.key, '−' + String(f.step)]);
    assert.strictEqual(p.values[f.key], fieldSnap(f, -f.step), f.key);
    assert.deepStrictEqual(p.ignored, []);
  }
});

test('the first duplicate wins, unknown keys are ignored silently, the note follows the order of the table', () => {
  const f = FIELDS[0];
  assert.strictEqual(parsePresets(`?${f.key}=${f.min}&${f.key}=${f.max}`).values[f.key], f.min);
  assert.deepStrictEqual(parsePresets('?foo=1'), EMPTY);
  const reversed = parsePresets('?' + [...FIELDS].reverse().map(g => `${g.key}=${g.max}`).join('&'));
  assert.strictEqual(describePresets(reversed), 'From the link: ' + FIELDS.map(g => fieldText(g, g.max).replace(/^/, `${g.symbol} = `)).join(', ') + '.');
});

test('a field whose key differs from its symbol: the URL uses the key (r1), every note prints the symbol (R₁)', () => {
  const R1 = { key: 'r1', id: 'r1', label: 'Resistance', symbol: 'R₁', min: 10, max: 200, step: 10, unit: 'Ω', unitWord: 'ohms', default: 40, decimals: 0 };
  const fields = [R1];
  const p = parsePresets('?r1=44', fields);
  assert.deepStrictEqual(p.values, { r1: 40 });
  assert.deepStrictEqual(p.adjusted, [nb('R₁ 44~Ω → 40~Ω')]);
  assert.strictEqual(describePresets(p, fields), nb('From the link: R₁ = 40~Ω. Adjusted: R₁ 44~Ω → 40~Ω.'));
  const bad = parsePresets('?r1=abc', fields);
  assert.deepStrictEqual(bad.ignored, ['R₁=abc (use a number of Ω)']);
  assert.strictEqual(describePresets(bad, fields), 'From the link: nothing set. Ignored: R₁=abc (use a number of Ω).');
  assert.deepStrictEqual(parsePresets('?R₁=44', fields), EMPTY, 'the symbol is not a URL key');
});

test('adjusted: an off-grid value the field\'s decimals hide (a whole step, 0 decimals: 5.4 prints as 5) is applied but not reported', () => {
  const WHOLE = { key: 'n', id: 'n', label: 'Count', symbol: 'n', min: 5, max: 20, step: 1, unit: 'm', unitWord: 'metres', default: 10, decimals: 0 };
  const p = parsePresets('?n=5.4', [WHOLE]);
  assert.deepStrictEqual(p.values, { n: 5 });
  assert.deepStrictEqual(p.adjusted, [], 'it prints as 5 either way: no news');
  assert.deepStrictEqual(parsePresets('?n=25', [WHOLE]).adjusted, [nb('n 25~m → 20~m')]);
});

test('a unit in UNIT_JOIN prints without the no-break space in every note ("90°"), a unit not in it keeps the no-break space', async () => {
  const { UNIT_JOIN } = await import('../src/fields.js');
  const ANGLE = { key: 'a', id: 'a', label: 'Angle', symbol: 'θ', min: 0, max: 90, step: 1, unit: '°', unitWord: 'degrees', default: 40, decimals: 0 };
  const LEN = { key: 'l', id: 'l', label: 'Length', symbol: 'l', min: 0, max: 9, step: 1, unit: 'm', unitWord: 'metres', default: 4, decimals: 0 };
  const had = Object.hasOwn(UNIT_JOIN, '°'), old = UNIT_JOIN['°'];     // your table may already have it: restore it afterwards
  UNIT_JOIN['°'] = '';
  try {
    const p = parsePresets('?a=95&l=12', [ANGLE, LEN]);
    assert.strictEqual(describePresets(p, [ANGLE, LEN]), nb('From the link: θ = 90°, l = 9~m. Adjusted: θ 95° → 90°; l 12~m → 9~m.'));
  } finally {
    if (had) UNIT_JOIN['°'] = old; else delete UNIT_JOIN['°'];
  }
});

// ---- choices (stage, material, ...) and the test parameters ------------------------------------------------
test('a link with a stage and a kT round-trips, and the note names the stage in words', () => {
  const p = parsePresets('?stage=2&t=0.3');
  assert.deepStrictEqual(p, { ...EMPTY, values: { stage: '2', t: 0.3 } });
  assert.strictEqual(describePresets(p), nb('From the link: stage 2: One oscillator, kT = 0.30~ε.'));
  for (const [n, name] of [['1', 'Share the energy'], ['3', 'Real solids']]) {
    assert.strictEqual(describePresets(parsePresets(`?stage=${n}`)), `From the link: stage ${n}: ${name}.`);
  }
});

test('a choice key with no wording in the map is said as `key: value` (no throw); the known ones keep their wording', () => {
  const extra = [...CHOICES, { key: 'zoom', values: ['in', 'out'], default: 'in' }];
  const p = parsePresets('?zoom=out&stage=2&t=0.3', FIELDS, extra);
  assert.deepStrictEqual(p.values, { stage: '2', zoom: 'out', t: 0.3 });
  assert.strictEqual(describePresets(p, FIELDS, extra), nb('From the link: stage 2: One oscillator, zoom: out, kT = 0.30~ε.'));
  assert.strictEqual(describePresets(parsePresets('?zoom=out', FIELDS, extra), FIELDS, extra), 'From the link: zoom: out.');
});

test('a material is named by its name from MATERIALS, never by its URL key; the other choices are named plainly', () => {
  for (const m of MATERIALS) {
    const note = describePresets(parsePresets(`?mat=${m.key}`));
    assert.strictEqual(note, `From the link: material: ${m.name}.`, m.key);
  }
  assert.strictEqual(describePresets(parsePresets('?all=1')), 'From the link: all materials: on.');
  assert.strictEqual(describePresets(parsePresets('?all=0')), 'From the link: all materials: off.');
  assert.strictEqual(describePresets(parsePresets('?speed=fast&scale=log')), 'From the link: speed: fast, scale: log.');
});

test('every choice is read by its key, alone and together', () => {
  const all = parsePresets('?' + CHOICES.map(c => `${c.key}=${c.values.at(-1)}`).join('&'));
  assert.deepStrictEqual(all.values, Object.fromEntries(CHOICES.map(c => [c.key, c.values.at(-1)])));
  assert.deepStrictEqual(all.ignored, []);
  assert.deepStrictEqual(all.adjusted, []);
});

test('a choice value that is not in its list is rejected with an echo and a note, and leaves the default', () => {
  const p = parsePresets('?stage=7&mat=x&all=maybe');
  assert.deepStrictEqual(p.values, {});
  assert.deepStrictEqual(p.adjusted, []);
  assert.deepStrictEqual(p.ignored, ['stage=7 (use one of 1, 2, 3)', 'mat=x (use one of d, a, c, p)', 'all=maybe (use one of 0, 1)']);
  assert.strictEqual(describePresets(p), 'From the link: nothing set. Ignored: stage=7 (use one of 1, 2, 3); mat=x (use one of d, a, c, p); all=maybe (use one of 0, 1).');
  assert.deepStrictEqual(parsePresets('?stage=').ignored, ['stage= (use one of 1, 2, 3)'], 'empty is not a stage');
  assert.deepStrictEqual(parsePresets('?speed=Fast').ignored, ['speed=Fast (use one of slow, medium, fast)'], 'case matters');
  assert.deepStrictEqual(parsePresets('?stage=2&stage=7').values, { stage: '2' }, 'the first duplicate wins');
  assert.deepStrictEqual(parsePresets('?stage=7&stage=2').values, {}, 'and the first one is the rejected one');
});

test('the echo of a rejected choice value is capped at 40 characters', () => {
  assert.deepStrictEqual(parsePresets('?stage=' + 'a'.repeat(400)).ignored, [`stage=${'a'.repeat(40)}… (use one of 1, 2, 3)`]);
});

test('a hostile choice value is echoed as text in the note (capped); describePresets builds a plain string with no markup of its own', () => {
  const bad = '<script>alert(1)</script>' + 'z'.repeat(40);
  const p = parsePresets('?stage=' + encodeURIComponent(bad));
  assert.deepStrictEqual(p.values, {});
  assert.ok(p.ignored[0].startsWith('stage=<script>alert(1)</script>zzzzzzzzzzzzzzz…'), p.ignored[0]);
  assert.ok(describePresets(p).includes('<script>'), 'the page prints it as text: only textContent may carry it');
});

test('?e=99 clamps to 4 and says so', () => {
  const p = parsePresets('?e=99');
  assert.deepStrictEqual(p.values, { e: 4 });
  assert.deepStrictEqual(p.adjusted, [nb('u 99.00~ε → 4.00~ε')]);
});

test('test parameters: seed and sweeps are whole numbers; they never appear in values, notes or the rejected list', () => {
  const p = parsePresets('?seed=12&sweeps=70');
  assert.deepStrictEqual(p, { ...EMPTY, test: { seed: 12, sweeps: 70 } });
  assert.strictEqual(describePresets(p), '');
  const q = parsePresets('?seed=12&sweeps=70&t=0.3');
  assert.strictEqual(describePresets(q), nb('From the link: kT = 0.30~ε.'));
  assert.deepStrictEqual(parsePresets('?seed=0').test, { seed: 0, sweeps: null });
});

test('test parameters: anything that is not whole-number text is null, with no note; sweeps clamps to 0..2000; seed stays a safe integer', () => {
  const bad = parsePresets('?seed=abc&sweeps=-3');
  assert.deepStrictEqual(bad, EMPTY);
  assert.strictEqual(describePresets(bad), '');
  for (const raw of ['', ' ', '1.5', '1e3', '0x10', '+4', '-0', '١٢', '4 ', ' 4']) {
    assert.deepStrictEqual(parse(['seed', raw], ['sweeps', raw]).test, { seed: null, sweeps: null }, JSON.stringify(raw));
  }
  assert.strictEqual(parsePresets('?sweeps=99999').test.sweeps, 2000);
  assert.strictEqual(parsePresets('?sweeps=2000').test.sweeps, 2000);
  assert.strictEqual(parsePresets('?sweeps=2001').test.sweeps, 2000);
  assert.strictEqual(parsePresets('?sweeps=0').test.sweeps, 0);
  assert.strictEqual(parsePresets('?sweeps=' + '9'.repeat(400)).test.sweeps, 2000, 'a huge count clamps');
  assert.strictEqual(parsePresets('?seed=9007199254740991').test.seed, 9007199254740991);
  assert.strictEqual(parsePresets('?seed=9007199254740992').test.seed, null, 'beyond the safe integers');
  assert.strictEqual(parsePresets('?seed=' + '9'.repeat(400)).test.seed, null);
  assert.strictEqual(parsePresets('?seed=3&seed=5').test.seed, 3, 'the first duplicate wins');
});
