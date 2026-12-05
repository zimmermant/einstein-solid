import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stubElement } from './stub-dom.js';
import { FIELDS } from '../src/fields.js';
import { CHOICES, choiceByKey } from '../src/choices.js';
import { MATERIALS } from '../src/data.js';
import { createState, DEFAULTS } from '../src/state.js';
import { createTabs, tabsView, tabsBlockShown, TABS_CALC_TITLE, TABS_EXAMPLE, TABS_CHOICE_BLOCKS } from '../src/tabs.js';
import { parsePresets } from '../src/presets.js';
import { fieldByKey, fieldText } from '../src/fields.js';

const STAGES = choiceByKey('stage').values;
const at = (stage, mat = 'd') => ({ ...DEFAULTS, stage, mat });

// ---- the pure part: what each stage shows -------------------------------------------------------------
test('tabsView: exactly the selected stage\'s section is shown and its tab is selected and tabbable', () => {
  for (const stage of STAGES) {
    const v = tabsView(at(stage));
    for (const n of STAGES) {
      assert.equal(v.sections[n], n === stage, `stage ${stage}: section ${n}`);
      assert.equal(v.tabs[n].selected, n === stage, `stage ${stage}: tab ${n} selected`);
      assert.equal(v.tabs[n].tabindex, n === stage ? 0 : -1, `stage ${stage}: tab ${n} tabindex`);
    }
    assert.equal(Object.values(v.sections).filter(Boolean).length, 1);
  }
});

test('tabsView: the calculation heading and the example link follow the stage (the link for stages 2 and 3)', () => {
  assert.equal(tabsView(at('1')).calcTitle, 'How the temperature is measured');
  assert.equal(tabsView(at('3')).calcTitle, 'How the model heat capacity is calculated');
  assert.equal(tabsView(at('2')).calcTitle, 'How the average energy and the heat capacity are calculated');
  assert.deepEqual(TABS_CALC_TITLE, { 1: 'How the temperature is measured', 2: 'How the average energy and the heat capacity are calculated', 3: 'How the model heat capacity is calculated' });
  assert.deepEqual(STAGES.map(n => tabsView(at(n)).example), [false, true, true]);
});

test('tabsView: the example link for each stage with one: its address and its text', () => {
  assert.deepEqual(Object.keys(TABS_EXAMPLE), ['2', '3']);
  assert.equal(tabsView(at('2')).exampleHref, '?stage=2&t=0.3');
  assert.equal(tabsView(at('3')).exampleHref, '?stage=3&mat=c&thc=240');
  assert.equal(tabsView(at('2')).exampleText, 'Example link: kT = 0.30\u00a0ε');
  assert.equal(tabsView(at('3')).exampleText, 'Example link: copper, θ = 240\u00a0K');
  assert.equal(tabsView(at('1')).exampleHref, undefined);
});

test('the stage 3 example link is a valid preset (nothing adjusted or ignored) and its text names the values it sets', () => {
  const p = parsePresets(TABS_EXAMPLE[3].href);
  assert.deepEqual([p.adjusted, p.ignored], [[], []]);
  assert.deepEqual(p.values, { stage: '3', mat: 'c', thc: 240 });
  assert.ok(TABS_EXAMPLE[3].text.includes(`θ = ${fieldText(fieldByKey('thc'), 240)}`));
  assert.ok(TABS_EXAMPLE[3].text.includes('copper'));
  const q = parsePresets(TABS_EXAMPLE[2].href);
  assert.deepEqual([q.adjusted, q.ignored], [[], []]);
});

test('tabsBlockShown: a slider block shows only for its stage; a theta block also only for the selected material', () => {
  const blocks = FIELDS.map(f => ({ key: f.key, stage: f.stage, mat: f.mat }));
  assert.equal(blocks.length, 2 + MATERIALS.length);
  for (const stage of STAGES) {
    for (const m of MATERIALS) {
      const shown = blocks.filter(b => tabsBlockShown(b, at(stage, m.key))).map(b => b.key);
      const want = stage === '1' ? ['e'] : stage === '2' ? ['t'] : [`th${m.key}`];
      assert.deepEqual(shown, want, `stage ${stage}, material ${m.key}`);
    }
  }
  assert.equal(tabsBlockShown({ stage: '2' }, at('2', 'a')), true, 'a block without a material ignores the material');
  assert.equal(tabsBlockShown({ stage: '2', mat: 'a' }, at('2', 'd')), false);
});

test('FIELDS says each input\'s stage (e: 1, kT: 2, each Einstein temperature: 3 and its material)', () => {
  for (const f of FIELDS) {
    if (f.key === 'e') assert.deepEqual([f.stage, f.mat], ['1', undefined]);
    else if (f.key === 't') assert.deepEqual([f.stage, f.mat], ['2', undefined]);
    else assert.deepEqual([f.stage, f.mat], ['3', f.key.slice(2)], f.key);
  }
});

// ---- the DOM part, on stubs ------------------------------------------------------------------------------
function rig(first = {}) {
  const parts = { tabs: {}, subs: {}, sections: {}, blocks: [], calcTitle: stubElement('h2'), example: stubElement('a') };
  for (const n of STAGES) {
    parts.tabs[n] = stubElement('button');
    parts.sections[n] = stubElement('section');
  }
  for (const f of FIELDS) parts.blocks.push({ el: stubElement('div'), stage: f.stage, mat: f.mat });
  for (const b of TABS_CHOICE_BLOCKS) parts.blocks.push({ el: stubElement('div'), stage: b.stage });
  const state = createState();
  state.set(first);
  const tabs = createTabs(parts, state);
  tabs.render(state.getState());
  state.subscribe((s) => tabs.render(s));      // as app.js does
  stubElement.lastFocused = null;
  return { parts, state };
}
const key = (parts, n, k) => {
  let prevented = 0;
  parts.tabs[n].fire('keydown', { key: k, preventDefault: () => { prevented++; } });
  return prevented;
};
const expectStage = (parts, state, stage, msg = '') => {
  assert.equal(state.getState().stage, stage, `${msg} state`);
  for (const n of STAGES) {
    assert.equal(parts.sections[n].hidden, n !== stage, `${msg} section ${n} hidden`);
    assert.equal(parts.tabs[n].getAttribute('aria-selected'), n === stage ? 'true' : 'false', `${msg} tab ${n} aria-selected`);
    assert.equal(parts.tabs[n].getAttribute('tabindex'), n === stage ? '0' : '-1', `${msg} tab ${n} tabindex`);
  }
};

test('render applies tabsView: sections, tab attributes, controls, heading and example link', () => {
  const { parts, state } = rig();
  expectStage(parts, state, '1', 'start');
  parts.blocks.forEach((b, i) => assert.equal(b.el.hidden, !(i < FIELDS.length ? FIELDS[i].key === 'e' : TABS_CHOICE_BLOCKS[i - FIELDS.length].stage === '1'), `block ${i}`));
  assert.equal(parts.calcTitle.textContent, 'How the temperature is measured');
  assert.equal(parts.example.hidden, true);
  state.setChoice('stage', '2');
  parts.blocks.forEach((b, i) => assert.equal(b.el.hidden, !(i < FIELDS.length && FIELDS[i].key === 't'), `block ${i}`));
  assert.equal(parts.calcTitle.textContent, TABS_CALC_TITLE[2]);
  assert.equal(parts.example.hidden, false);
  assert.equal(parts.example.getAttribute('href'), '?stage=2&t=0.3');
  assert.equal(parts.example.textContent, TABS_EXAMPLE[2].text);
  state.setChoice('stage', '3');
  state.setChoice('mat', 'c');
  const shown3 = parts.blocks.map((b, i) => (b.el.hidden ? null : (i < FIELDS.length ? FIELDS[i].key : TABS_CHOICE_BLOCKS[i - FIELDS.length].id))).filter(Boolean);
  assert.deepEqual(shown3, ['thc', 'ctl-mat', 'ctl-all']);
  assert.equal(parts.calcTitle.textContent, TABS_CALC_TITLE[3]);
  assert.equal(parts.example.hidden, false);
  assert.equal(parts.example.getAttribute('href'), '?stage=3&mat=c&thc=240');
  assert.equal(parts.example.textContent, TABS_EXAMPLE[3].text);
  state.setChoice('stage', '1');
  assert.equal(parts.example.hidden, true);
});

test('clicking a tab sets the stage, shows its section only and hides the others', () => {
  const { parts, state } = rig();
  parts.tabs['3'].fire('click');
  expectStage(parts, state, '3', 'click tab 3');
  assert.equal(parts.sections['3'].hidden, false);
  assert.equal(parts.sections['1'].hidden, true);
  parts.tabs['2'].fire('click');
  expectStage(parts, state, '2', 'click tab 2');
});

test('Enter and Space on a tab select it (and stop the button also clicking)', () => {
  for (const k of ['Enter', ' ']) {
    const { parts, state } = rig();
    assert.equal(key(parts, '2', k), 1, `${JSON.stringify(k)} is handled`);
    expectStage(parts, state, '2', JSON.stringify(k));
  }
});

test('ArrowRight and ArrowLeft move the selection and the focus, and wrap', () => {
  const { parts, state } = rig({ stage: '3' });
  key(parts, '3', 'ArrowRight');
  expectStage(parts, state, '1', 'ArrowRight from 3 wraps to 1');
  assert.equal(stubElement.lastFocused, parts.tabs['1'], 'focus follows');
  key(parts, '1', 'ArrowLeft');
  expectStage(parts, state, '3', 'ArrowLeft from 1 wraps to 3');
  assert.equal(stubElement.lastFocused, parts.tabs['3']);
  key(parts, '3', 'ArrowLeft');
  expectStage(parts, state, '2', 'ArrowLeft from 3 goes to 2');
  assert.equal(stubElement.lastFocused, parts.tabs['2']);
  key(parts, '2', 'ArrowRight');
  expectStage(parts, state, '3', 'ArrowRight from 2 goes to 3');
  assert.equal(parts.tabs['3'].focusCalls, 2);
});

test('Home and End go to the first and the last tab, with focus', () => {
  const { parts, state } = rig({ stage: '2' });
  key(parts, '2', 'End');
  expectStage(parts, state, '3', 'End');
  assert.equal(stubElement.lastFocused, parts.tabs['3']);
  key(parts, '3', 'Home');
  expectStage(parts, state, '1', 'Home');
  assert.equal(stubElement.lastFocused, parts.tabs['1']);
});

test('arrows move from the tab that heard the key, not from the stage in the state', () => {
  const { parts, state } = rig({ stage: '1' });
  key(parts, '2', 'ArrowRight');           // focus was on tab 2 (reached with Tab)
  expectStage(parts, state, '3', 'from tab 2');
});

test('other keys do nothing and are not swallowed', () => {
  const { parts, state } = rig({ stage: '2' });
  for (const k of ['a', 'Tab', 'ArrowUp', 'ArrowDown', 'Escape']) {
    assert.equal(key(parts, '2', k), 0, k);
    expectStage(parts, state, '2', k);
  }
  assert.equal(stubElement.lastFocused, null);
});

test('the arrow keys are swallowed (the page does not scroll)', () => {
  const { parts } = rig();
  for (const k of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) assert.equal(key(parts, '1', k), 1, k);
});

test('every choice key used here exists; the stage choice is the one the tabs drive', () => {
  assert.ok(CHOICES.some(c => c.key === 'stage'));
});

// ---- the tab badges ---------------------------------------------------------------------------------
import { tabsSubText, createTabBadges, TABS_SUB } from '../src/tabs.js';

test('tab sub-lines: the Task 7 text with no points; "N points" on stage 2 and "N C values" on stage 3 (pairs); stage 1 never changes', () => {
  assert.deepEqual(TABS_SUB, { 1: 'measure temperature', 2: 'levels and kT', 3: 'fit the data' });
  for (const n of ['1', '2', '3']) assert.equal(tabsSubText(n, { points: 0, pairs: 0 }), TABS_SUB[n]);
  assert.equal(tabsSubText('2', { points: 1, pairs: 0 }), '1 point');
  assert.equal(tabsSubText('2', { points: 5, pairs: 4 }), '5 points');
  assert.equal(tabsSubText('3', { points: 5, pairs: 4 }), '4 C values');
  assert.equal(tabsSubText('3', { points: 2, pairs: 1 }), '1 C value');
  for (const n of ['2', '3']) for (const k of [1, 2, 9]) assert.ok(!/of your points|from your points/.test(tabsSubText(n, { points: k + 1, pairs: k })));
  assert.equal(tabsSubText('3', { points: 1, pairs: 0 }), 'fit the data', 'one point makes no heat capacity: nothing to count');
  assert.equal(tabsSubText('1', { points: 7, pairs: 6 }), 'measure temperature');
});

test('createTabBadges writes the three sub-lines, and only when the text changed', () => {
  const els = Object.fromEntries(['1', '2', '3'].map(n => [n, stubElement('span')]));
  let writes = 0;
  for (const n of ['1', '2', '3']) { let v = ''; Object.defineProperty(els[n], 'textContent', { get: () => v, set: (x) => { writes++; v = x; } }); }
  const b = createTabBadges(els);
  b.render({ points: 0, pairs: 0 });
  b.render({ points: 0, pairs: 0 });
  assert.equal(writes, 3);
  b.render({ points: 2, pairs: 1 });
  assert.equal(writes, 5);
  assert.deepEqual(['1', '2', '3'].map(n => els[n].textContent), ['measure temperature', '2 points', '1 C value']);
});

// ---- the controls row sticks to the window's bottom on stages 2 and 3 only (fix round 1) -------------------------------
test('tabsView: stickyRow is true on stage 2 only (stage 1\'s taller figure and stage 3\'s fit readout would be covered below 1100 px)', () => {
  assert.deepEqual(STAGES.map(n => tabsView(at(n)).stickyRow), [false, true, false]);
});

test('createTabs writes data-sticky on the controls row (false on stages 1 and 3, true on 2), and only the narrow-window rule for it makes the row flow', () => {
  const side = stubElement('div');
  const state = createState();
  const tabsEls = Object.fromEntries(STAGES.map(n => [n, stubElement('button')]));
  const parts = {
    tabs: tabsEls, sections: Object.fromEntries(STAGES.map(n => [n, stubElement('section')])), blocks: [], calcTitle: stubElement('h2'),
    example: stubElement('a'), side
  };
  const tabs = createTabs(parts, state);
  tabs.render({ ...DEFAULTS, stage: '1' });
  assert.equal(side.getAttribute('data-sticky'), 'false');
  tabs.render({ ...DEFAULTS, stage: '2' });
  assert.equal(side.getAttribute('data-sticky'), 'true');
  tabs.render({ ...DEFAULTS, stage: '3' });
  assert.equal(side.getAttribute('data-sticky'), 'false');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const tpl = readFileSync(new URL('../src/index.template.html', import.meta.url), 'utf8');
  assert.match(tpl, /<div class="side" id="side" data-sticky="false">/, 'stage 1 is the default');
  const m = /@media \(min-width: 700px\) and \(max-width: 1099\.98px\) \{\s*\.side\[data-sticky=false\] \{([^}]*)\}/.exec(css);
  assert.ok(m, 'a rule for the row in the 700 to 1099 px band');
  assert.match(m[1], /position: static/);
  assert.ok(!/data-sticky=true/.test(css), 'stage 2 keeps the sticky row of the base rule');
  assert.match(css, /@media \(min-width: 1100px\) \{[^@]*\.side \{[^}]*position: static;/, 'at 1100 px and wider the row is a static side column on every stage');
});

// ---- the calculation is a live region on stages 2 and 3, not on stage 1 (final review) ---------------------------------
test('tabsView: calcLive is false on stage 1 (its numbers line is rewritten at every refresh of the fit) and true on stages 2 and 3', () => {
  assert.deepEqual(STAGES.map(n => tabsView(at(n)).calcLive), [false, true, true]);
});

function tabsParts(extra = {}) {
  return {
    tabs: Object.fromEntries(STAGES.map(n => [n, stubElement('button')])), sections: Object.fromEntries(STAGES.map(n => [n, stubElement('section')])),
    blocks: [], calcTitle: stubElement('h2'), example: stubElement('a'), side: stubElement('div'), calc: stubElement('div'), ...extra
  };
}

test('createTabs puts aria-live "polite" on the calculation for stages 2 and 3 and takes it off for stage 1', () => {
  const parts = tabsParts();
  parts.calc.setAttribute('aria-live', 'polite');      // as the template has it
  const tabs = createTabs(parts, createState());
  tabs.render({ ...DEFAULTS, stage: '1' });
  assert.equal(parts.calc.getAttribute('aria-live'), null);
  assert.ok(!('aria-live' in parts.calc.attrs), 'removed, not set to "off"');
  tabs.render({ ...DEFAULTS, stage: '2' });
  assert.equal(parts.calc.getAttribute('aria-live'), 'polite');
  tabs.render({ ...DEFAULTS, stage: '3' });
  assert.equal(parts.calc.getAttribute('aria-live'), 'polite');
  tabs.render({ ...DEFAULTS, stage: '1' });
  assert.equal(parts.calc.getAttribute('aria-live'), null);
});

// ---- the example link applies its presets in place (a reload would lose the recorded points) --------------------------------
test('createTabs: a plain click on the example link applies the link\'s query through the state and stops the navigation; the href stays', () => {
  const parts = tabsParts();
  const state = createState();
  const tabs = createTabs(parts, state);
  tabs.render({ ...DEFAULTS, stage: '2' });
  assert.equal(parts.example.getAttribute('href'), TABS_EXAMPLE[2].href, 'the href is kept, so it can be copied');
  let prevented = 0;
  parts.example.fire('click', { preventDefault() { prevented++; } });
  assert.equal(prevented, 1);
  assert.deepEqual([state.getState().stage, state.getState().t], ['2', 0.3]);
  state.setChoice('stage', '3');
  tabs.render(state.getState());
  parts.example.fire('click', { button: 0, preventDefault() { prevented++; } });
  assert.equal(prevented, 2);
  assert.deepEqual([state.getState().stage, state.getState().mat, state.getState().thc], ['3', 'c', 240]);
});

test('createTabs: a click with ctrl, meta, shift or alt, a middle button, or one already prevented is left to the browser', () => {
  const parts = tabsParts();
  const state = createState();
  createTabs(parts, state).render({ ...DEFAULTS, stage: '2' });
  for (const e of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
    let prevented = 0;
    parts.example.fire('click', { ...e, preventDefault() { prevented++; } });
    assert.equal(prevented, 0, JSON.stringify(e));
    assert.equal(state.getState().t, DEFAULTS.t, `${JSON.stringify(e)}: the state did not move`);
  }
});
