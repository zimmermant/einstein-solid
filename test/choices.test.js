import test from 'node:test';
import assert from 'node:assert/strict';
import { CHOICES, STAGE_NAMES, choiceByKey, choiceDefaults, choiceSnap } from '../src/choices.js';
import { MATERIALS } from '../src/data.js';
import { createState } from '../src/state.js';
import { parsePresets, describePresets } from '../src/presets.js';

test('CHOICES is the brief\'s table: stage, mat, all, speed, scale, with string values and a default that is one of them', () => {
  assert.deepEqual(CHOICES.map(c => c.key), ['stage', 'mat', 'all', 'speed', 'scale']);
  assert.deepEqual(choiceByKey('stage'), { key: 'stage', values: ['1', '2', '3'], default: '1' });
  assert.deepEqual(choiceByKey('mat').values, MATERIALS.map(m => m.key), 'the material keys come from MATERIALS');
  assert.equal(choiceByKey('mat').default, 'd');
  assert.deepEqual(choiceByKey('all'), { key: 'all', values: ['0', '1'], default: '0' });
  assert.deepEqual(choiceByKey('speed'), { key: 'speed', values: ['slow', 'medium', 'fast'], default: 'medium' });
  assert.deepEqual(choiceByKey('scale'), { key: 'scale', values: ['linear', 'log'], default: 'linear' });
  for (const c of CHOICES) {
    assert.ok(c.values.every(v => typeof v === 'string'), c.key);
    assert.ok(c.values.includes(c.default), c.key);
  }
});

test('choiceDefaults gives every choice\'s default; choiceByKey throws for an unknown key', () => {
  assert.deepEqual(choiceDefaults(), { stage: '1', mat: 'd', all: '0', speed: 'medium', scale: 'linear' });
  assert.throws(() => choiceByKey('nope'), /no choice called "nope"/);
});

test('choiceSnap: a listed value stays, anything else (another type, empty, a number) becomes the default', () => {
  for (const c of CHOICES) {
    for (const v of c.values) assert.equal(choiceSnap(c, v), v, `${c.key}=${v}`);
    for (const bad of ['', 'nope', ' ' + c.values[0], c.values[0].toUpperCase() + 'x', undefined, null, 7, {}, NaN]) {
      assert.equal(choiceSnap(c, bad), c.default, `${c.key}: ${String(bad)}`);
    }
  }
});

test('STAGE_NAMES names every stage value', () => {
  assert.deepEqual(Object.keys(STAGE_NAMES), choiceByKey('stage').values);
  assert.deepEqual(Object.values(STAGE_NAMES), ['Share the energy', 'One oscillator', 'Real solids']);
});

test('each choice round-trips: through set, and through a link', () => {
  for (const c of CHOICES) {
    for (const v of c.values) {
      const st = createState();
      st.set({ [c.key]: v });
      assert.equal(st.getState()[c.key], v, `set ${c.key}=${v}`);
      const p = parsePresets(`?${c.key}=${v}`);
      assert.deepEqual(p.values, { [c.key]: v }, `link ${c.key}=${v}`);
      assert.deepEqual(p.ignored, []);
      const back = createState();
      back.set(p.values);
      assert.equal(back.getState()[c.key], v);
      assert.ok(describePresets(p).startsWith('From the link: '), c.key);
    }
  }
});
