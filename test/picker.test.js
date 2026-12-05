import test from 'node:test';
import assert from 'node:assert/strict';
import { stubElement } from './stub-dom.js';
import { MATERIALS } from '../src/data.js';
import { createState, DEFAULTS } from '../src/state.js';
import { createPicker, pickerView } from '../src/picker.js';

// The material buttons and the "Plot all against T/θ" checkbox: stage 3's two choices, mat and all.
function rig(first = {}) {
  const parts = { mats: {}, all: stubElement('input') };
  for (const m of MATERIALS) parts.mats[m.key] = stubElement('button');
  parts.all.checked = false;
  const state = createState();
  state.set(first);
  const picker = createPicker(parts, state);
  picker.render(state.getState());
  state.subscribe((s) => picker.render(s));      // as app.js does
  return { parts, state };
}
const pressed = (parts) => MATERIALS.map(m => parts.mats[m.key].getAttribute('aria-pressed'));

test('pickerView: exactly the selected material is pressed; all is on only for "1"', () => {
  for (const m of MATERIALS) {
    const v = pickerView({ ...DEFAULTS, mat: m.key });
    assert.deepEqual(Object.keys(v.mat), MATERIALS.map(x => x.key));
    assert.deepEqual(Object.entries(v.mat).filter(([, on]) => on).map(([k]) => k), [m.key]);
  }
  assert.equal(pickerView({ ...DEFAULTS, all: '1' }).all, true);
  assert.equal(pickerView({ ...DEFAULTS, all: '0' }).all, false);
});

test('the buttons start from the state: diamond pressed, the checkbox off; a preset shows at once', () => {
  const a = rig();
  assert.deepEqual(pressed(a.parts), ['true', 'false', 'false', 'false']);
  assert.equal(a.parts.all.checked, false);
  const b = rig({ mat: 'c', all: '1' });
  assert.deepEqual(pressed(b.parts), ['false', 'false', 'true', 'false']);
  assert.equal(b.parts.all.checked, true);
});

test('clicking each material button sets mat and updates aria-pressed on all four', () => {
  const { parts, state } = rig();
  for (const m of MATERIALS) {
    parts.mats[m.key].fire('click');
    assert.equal(state.getState().mat, m.key);
    assert.deepEqual(pressed(parts), MATERIALS.map(x => String(x.key === m.key)), m.name);
  }
});

test('clicking the pressed material again keeps it pressed (a radio group, never none)', () => {
  const { parts, state } = rig({ mat: 'a' });
  parts.mats.a.fire('click');
  assert.equal(state.getState().mat, 'a');
  assert.deepEqual(pressed(parts), ['false', 'true', 'false', 'false']);
});

test('the checkbox sets all to "1" when checked and "0" when unchecked', () => {
  const { parts, state } = rig();
  parts.all.checked = true;
  parts.all.fire('change');
  assert.equal(state.getState().all, '1');
  parts.all.checked = false;
  parts.all.fire('change');
  assert.equal(state.getState().all, '0');
});

test('the checkbox follows the state when something else changes it (Reset, a link)', () => {
  const { parts, state } = rig({ all: '1', mat: 'p' });
  state.reset();
  assert.equal(parts.all.checked, false);
  assert.deepEqual(pressed(parts), ['true', 'false', 'false', 'false']);
});

test('choosing a material does not touch the all choice, and the other way round', () => {
  const { parts, state } = rig({ all: '1' });
  parts.mats.p.fire('click');
  assert.equal(state.getState().all, '1');
  parts.all.checked = false;
  parts.all.fire('change');
  assert.equal(state.getState().mat, 'p');
});
