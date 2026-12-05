import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, fieldNext, fieldSnap } from '../src/fields.js';
import { CHOICES } from '../src/choices.js';
import { DEFAULTS, createState } from '../src/state.js';

// A value different from the field's default, and a raw value that is NOT on its grid (snapping must act on it).
const other = (f) => (f.default === f.max ? f.min : f.max);
const offGrid = (f) => f.min + f.step * 2.4;
// A value of a choice different from its default.
const otherChoice = (c) => c.values.find(v => v !== c.default);

test('the store starts at DEFAULTS, which is every field\'s and every choice\'s default, and stores the inputs only', () => {
  assert.deepEqual(createState().getState(), DEFAULTS);
  assert.deepEqual(DEFAULTS, {
    ...Object.fromEntries(FIELDS.map(f => [f.key, f.default])),
    ...Object.fromEntries(CHOICES.map(c => [c.key, c.default]))
  });
  assert.deepEqual(Object.keys(createState().getState()).sort(), [...FIELDS.map(f => f.key), ...CHOICES.map(c => c.key)].sort());
});

test('getState returns a copy; mutating it does not change the store', () => {
  const st = createState();
  for (const f of FIELDS) {
    st.getState()[f.key] = other(f);
    assert.equal(st.getState()[f.key], f.default);
  }
  for (const c of CHOICES) {
    st.getState()[c.key] = otherChoice(c);
    assert.equal(st.getState()[c.key], c.default);
  }
});

test('subscribers get a copy of the new state', () => {
  const st = createState();
  let got = null;
  st.subscribe((s) => { got = s; });
  const f = FIELDS[0];
  st.setField(f.key, other(f));
  got[f.key] = 12345;
  assert.equal(st.getState()[f.key], other(f));
  st.setChoice('stage', '3');
  got.stage = 'x';
  assert.equal(st.getState().stage, '3');
});

test('setField snaps through the field\'s own rule, field by field, leaving the others alone', () => {
  for (const f of FIELDS) {
    const st = createState();
    st.setField(f.key, offGrid(f), false);
    assert.equal(st.getState()[f.key], fieldSnap(f, offGrid(f)), f.key);
    for (const g of FIELDS) if (g !== f) assert.equal(st.getState()[g.key], g.default, `${f.key} moved ${g.key}`);
    for (const c of CHOICES) assert.equal(st.getState()[c.key], c.default, `${f.key} moved ${c.key}`);
  }
});

test('setField passes the keyboard flag through (a nudge from 0 jumps, only for a field with snap)', () => {
  for (const f of FIELDS) {
    const st = createState();
    st.setField(f.key, 0, false);
    const from = st.getState()[f.key];
    st.setField(f.key, f.step / 2, true);
    assert.equal(st.getState()[f.key], fieldNext(f, from, f.step / 2, true), f.key);
  }
});

test('setField with an unknown key throws', () => {
  assert.throws(() => createState().setField('no-such-input', 1), /no input called/);
});

test('a no-change set does not notify; a change does; a snap back to the same value does not', () => {
  const st = createState();
  let calls = 0;
  st.subscribe(() => { calls++; });
  for (const f of FIELDS) st.setField(f.key, f.default);
  for (const c of CHOICES) st.setChoice(c.key, c.default);
  st.set({ ...DEFAULTS }); st.set({}); st.set();
  assert.equal(calls, 0);
  const f = FIELDS[0];
  st.setField(f.key, other(f));
  assert.equal(calls, 1);
  st.setField(f.key, other(f) + (other(f) === f.max ? -f.step / 4 : f.step / 4));   // snaps to the same value: no change
  assert.equal(calls, 1);
  st.setChoice('stage', '2');                       // a choice changes: one notification
  assert.equal(calls, 2);
  st.setChoice('stage', '2');                       // the same again: none
  st.setChoice('stage', 'nonsense');                // snaps to the default '1': a change
  assert.equal(calls, 3);
  st.setChoice('stage', 'also nonsense');           // snaps to the default again: no change
  assert.equal(calls, 3);
});

test('a batch (presets) notifies once, snaps each field, and keeps the fields it lacks', () => {
  const st = createState();
  let calls = 0;
  st.subscribe(() => { calls++; });
  st.set(Object.fromEntries(FIELDS.map(f => [f.key, offGrid(f)])));
  assert.equal(calls, 1);
  for (const f of FIELDS) assert.equal(st.getState()[f.key], fieldSnap(f, offGrid(f)), f.key);
  if (FIELDS.length > 1) {
    const [a, ...rest] = FIELDS;
    const before = st.getState();
    st.set({ [a.key]: other(a) });
    assert.equal(st.getState()[a.key], other(a));
    for (const g of rest) assert.equal(st.getState()[g.key], before[g.key], 'a field the batch lacks is kept');
    for (const c of CHOICES) assert.equal(st.getState()[c.key], before[c.key], 'a choice the batch lacks is kept');
  }
});

test('a batch takes choices too: one notification, an unknown value becomes the default, a choice the batch lacks is kept', () => {
  const st = createState();
  let calls = 0;
  st.subscribe(() => { calls++; });
  st.set(Object.fromEntries(CHOICES.map(c => [c.key, otherChoice(c)])));
  assert.equal(calls, 1);
  for (const c of CHOICES) assert.equal(st.getState()[c.key], otherChoice(c), c.key);
  st.set({ stage: 'nonsense' });
  assert.equal(st.getState().stage, '1', 'an unknown value becomes the default');
  assert.equal(st.getState().mat, otherChoice(CHOICES.find(c => c.key === 'mat')), 'the others are kept');
  st.set({ stage: '3', t: 2 });
  assert.equal(calls, 3, 'a mixed batch is one notification');
  assert.deepEqual([st.getState().stage, st.getState().t], ['3', 2]);
});

test('setChoice: a known value is stored, an unknown value becomes the default, an unknown key throws', () => {
  for (const c of CHOICES) {
    for (const v of c.values) {
      const st = createState();
      st.setChoice(c.key, v);
      assert.equal(st.getState()[c.key], v, `${c.key}=${v}`);
      for (const d of CHOICES) if (d !== c) assert.equal(st.getState()[d.key], d.default, `${c.key} moved ${d.key}`);
      for (const f of FIELDS) assert.equal(st.getState()[f.key], f.default, `${c.key} moved ${f.key}`);
    }
    const st = createState();
    st.setChoice(c.key, otherChoice(c));
    st.setChoice(c.key, 'not a value');
    assert.equal(st.getState()[c.key], c.default, c.key);
  }
  assert.equal(createState().setChoice('stage', '9'), undefined);
  const st = createState();
  st.setChoice('stage', '9');
  assert.equal(st.getState().stage, '1');
  assert.throws(() => st.setChoice('nope', 'x'), /no choice called/);
});

test('unsubscribe stops notifications; reset restores the defaults with one notification', () => {
  const st = createState();
  const f = FIELDS[0];
  let calls = 0;
  const off = st.subscribe(() => { calls++; });
  st.setField(f.key, other(f));
  off();
  st.setField(f.key, f.default);
  assert.equal(calls, 1);
  st.subscribe(() => { calls++; });
  for (const g of FIELDS) st.setField(g.key, other(g));
  const n = calls;
  st.reset();
  assert.deepEqual(st.getState(), DEFAULTS);
  assert.equal(calls, n + 1);
});

test('reset keeps the stage, restores every other choice and every field, and notifies once only if something changed', () => {
  const st = createState();
  let calls = 0;
  st.subscribe(() => { calls++; });
  st.reset();
  assert.equal(calls, 0, 'nothing to restore: no notification');
  st.setChoice('stage', '3');
  assert.equal(calls, 1);
  st.reset();
  assert.equal(calls, 1, 'only the stage differs and it stays: no notification');
  assert.equal(st.getState().stage, '3');
  for (const c of CHOICES) st.setChoice(c.key, otherChoice(c));
  for (const f of FIELDS) st.setField(f.key, other(f));
  const before = calls;
  const stage = st.getState().stage;
  st.reset();
  assert.equal(calls, before + 1, 'exactly one notification');
  assert.equal(st.getState().stage, stage, 'the stage stays where it is');
  for (const c of CHOICES.filter(d => d.key !== 'stage')) assert.equal(st.getState()[c.key], c.default, c.key);
  for (const f of FIELDS) assert.equal(st.getState()[f.key], f.default, f.key);
  st.setChoice('mat', 'c');
  const b2 = calls;
  st.reset();
  assert.equal(calls, b2 + 1, 'a changed material alone is a change');
  assert.equal(st.getState().mat, 'd');
});
