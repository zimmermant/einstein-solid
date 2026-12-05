import { choiceByKey } from './choices.js';
import { parsePresets } from './presets.js';

// The stage tabs. The pure part (tabsView, tabsBlockShown) says what each stage shows; createTabs only applies it.
// Every stage has its own heading; stages 2 and 3 also have an example link (stage 1 has no student preset).
export const TABS_CALC_TITLE = {
  1: 'How the temperature is measured', 2: 'How the average energy and the heat capacity are calculated', 3: 'How the model heat capacity is calculated'
};
// The example link under the calculation, for each stage that has one: an address (a preset) and its text, which names what it sets.
// \u00a0 is the no-break space between a number and its unit.
export const TABS_EXAMPLE = {
  2: { href: '?stage=2&t=0.3', text: 'Example link: kT = 0.30\u00a0ε' },
  3: { href: '?stage=3&mat=c&thc=240', text: 'Example link: copper, θ = 240\u00a0K' }
};
// The blocks of controls that are not sliders: the material buttons and the "Plot all" checkbox, both for stage 3 only. A block is
// { id, stage } like a slider block ({ stage, mat? }), so tabsBlockShown decides them too.
export const TABS_CHOICE_BLOCKS = [
  { id: 'ctl-run', stage: '1' }, { id: 'ctl-opts', stage: '1' }, { id: 'ctl-record', stage: '1' },
  { id: 'ctl-mat', stage: '3' }, { id: 'ctl-all', stage: '3' }
];
// The sub-line under each tab: its Task 7 text, or, once the student has recorded points, how many. Stage 2 counts the points, stage 3 the
// heat capacities made from them (one point makes none, a pair makes one). Stage 1's never changes.
export const TABS_SUB = { 1: 'measure temperature', 2: 'levels and kT', 3: 'fit the data' };
const TABS_KEYS = { ArrowRight: 1, ArrowLeft: -1 };

// s = { stage, ... } -> which tab is selected and tabbable (roving tabindex), which section shows, the calculation's
// heading, whether the calculation is a live region (`calcLive`), whether the example link under it shows, with its address and text (stages 2 and 3), and whether the controls row may stick to the
// bottom of the window (`stickyRow`: on stage 2 only; stage 1's row would cover the taller figure's lower plot and stage 3's would cover the fit readout where the window is narrow). Pure.
export function tabsView(s) {
  const tabs = {}, sections = {};
  for (const n of choiceByKey('stage').values) {
    tabs[n] = { selected: n === s.stage, tabindex: n === s.stage ? 0 : -1 };
    sections[n] = n === s.stage;
  }
  const ex = Object.hasOwn(TABS_EXAMPLE, s.stage) ? TABS_EXAMPLE[s.stage] : null;
  // calcLive: the calculation is a live region on stages 2 and 3 only; stage 1 rewrites its numbers line at every refresh of the displayed fit, which a
  // screen reader must not read out again and again.
  return { tabs, sections, stickyRow: s.stage === '2', calcLive: s.stage !== '1', calcTitle: TABS_CALC_TITLE[s.stage], example: ex !== null, exampleHref: ex ? ex.href : undefined, exampleText: ex ? ex.text : undefined };
}

// A slider block is { stage, mat? } (a FIELDS entry has both): shown for its stage, and a block with a material only
// while that material is selected. Pure.
export function tabsBlockShown(block, s) {
  return block.stage === s.stage && (block.mat === undefined || block.mat === s.mat);
}

// counts = { points, pairs } -> the sub-line of tab n. Pure.
export function tabsSubText(n, counts) {
  if (n === '2' && counts.points >= 1) return counts.points === 1 ? '1 point' : `${counts.points} points`;
  if (n === '3' && counts.pairs >= 1) return counts.pairs === 1 ? '1 C value' : `${counts.pairs} C values`;
  return TABS_SUB[n];
}

// subs: { stage: element } (the three .tab-sub spans). render(counts) writes each, and only when its text changed.
export function createTabBadges(subs) {
  return {
    render(counts) {
      for (const n of Object.keys(TABS_SUB)) {
        const t = tabsSubText(n, counts);
        if (subs[n].textContent !== t) subs[n].textContent = t;
      }
    }
  };
}

// parts: { tabs: { stage: button }, sections: { stage: element }, blocks: [{ el, stage, mat }], calcTitle, calc? (the calculation: aria-live "polite" on stages
// 2 and 3, none on stage 1), example, side? (the controls row: gets
// data-sticky "true" or "false", which the stylesheet reads) }.
// Clicking a tab, or Enter or Space on it, selects its stage. Arrow keys move the selection and the focus to the next or
// previous tab and wrap; Home and End go to the first and the last. render(s) shows state s.
export function createTabs(parts, state) {
  const stages = choiceByKey('stage').values;

  function render(s) {
    const v = tabsView(s);
    for (const n of stages) {
      parts.tabs[n].setAttribute('aria-selected', String(v.tabs[n].selected));
      parts.tabs[n].setAttribute('tabindex', String(v.tabs[n].tabindex));
      parts.sections[n].hidden = !v.sections[n];
    }
    for (const b of parts.blocks) b.el.hidden = !tabsBlockShown(b, s);
    if (parts.calcTitle.textContent !== v.calcTitle) parts.calcTitle.textContent = v.calcTitle;
    if (v.example) {                       // the link of the stage showing; a stage without one keeps the last, hidden
      if (parts.example.getAttribute('href') !== v.exampleHref) parts.example.setAttribute('href', v.exampleHref);
      if (parts.example.textContent !== v.exampleText) parts.example.textContent = v.exampleText;
    }
    parts.example.hidden = !v.example;
    if (parts.calc) {
      if (v.calcLive) { if (parts.calc.getAttribute('aria-live') !== 'polite') parts.calc.setAttribute('aria-live', 'polite'); }
      else if (parts.calc.getAttribute('aria-live') !== null) parts.calc.removeAttribute('aria-live');
    }
    if (parts.side) parts.side.setAttribute('data-sticky', String(v.stickyRow));
  }

  function go(n) {
    state.setChoice('stage', n);
    parts.tabs[n].focus();
  }

  // The example link keeps its href (so it can be copied), but a plain click applies the link's presets here instead of loading the address: a reload
  // would lose the points the student recorded. A click with ctrl, meta, shift or alt, or any button but the main one, is the browser's (a new tab or window).
  parts.example.addEventListener('click', (e) => {
    if (e.defaultPrevented || (e.button || 0) !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const href = parts.example.getAttribute('href') || '';
    const q = href.indexOf('?');
    if (q < 0) return;
    e.preventDefault();
    state.set(parsePresets(href.slice(q)).values);
  });

  stages.forEach((n, i) => {
    const tab = parts.tabs[n];
    tab.addEventListener('click', () => state.setChoice('stage', n));
    tab.addEventListener('keydown', (e) => {
      let to = null;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();                     // the button would also click: one change only
        state.setChoice('stage', n);
        return;
      }
      if (Object.hasOwn(TABS_KEYS, e.key)) to = stages[(i + TABS_KEYS[e.key] + stages.length) % stages.length];
      else if (e.key === 'Home') to = stages[0];
      else if (e.key === 'End') to = stages[stages.length - 1];
      if (to === null) return;
      e.preventDefault();                       // the arrow keys must not also scroll the page
      go(to);
    });
  });

  return { render };
}
