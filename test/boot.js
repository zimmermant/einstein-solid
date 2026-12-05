// A test helper (not a test file): runs src/app.js against a stub page, as the browser does on load. Each call imports a fresh copy
// (the query string defeats the module cache). The page has a fake clock and a fake requestAnimationFrame: `frames(n, dt)` runs n
// animation frames dt seconds apart, so the stage 1 runner can be driven without a real clock.
import assert from 'node:assert/strict';
import { stubElement } from './stub-dom.js';
import { MATERIALS } from '../src/data.js';
import { FIELDS } from '../src/fields.js';

export const SVG_IDS = ['fig-1', 'fig-2', 'fig-3'];
export const IDS = ['stage-2-readout', 'calc', 'calc-title', 'example-link', 'controls', 'reset', 'from-link',
  'tab-1', 'tab-2', 'tab-3', 'tab-1-sub', 'tab-2-sub', 'tab-3-sub', 'stage-1', 'stage-2', 'stage-3', ...SVG_IDS, 'fit-readout', 'ctl-mat', 'ctl-all', 'all-check',
  'measure-readout', 'measure-status', 'side', 'ctl-run', 'ctl-opts', 'ctl-record', 'run-btn', 'restart-btn', 'speed-slow', 'speed-medium', 'speed-fast',
  'scale-linear', 'scale-log', 'record-btn', 'settle-bar', 'settle-text', 'points-list',
  ...MATERIALS.map(m => `mat-${m.key}`)];
for (const f of FIELDS) IDS.push(`ctl-${f.id}`);
for (const f of FIELDS) IDS.push(`${f.id}-slider`, `${f.id}-readout`, ...(f.snap ? [`${f.id}-zero`] : []), ...(f.mark ? [`${f.id}-mark`] : []));
let boots = 0;

// opts: { reduced: true } makes matchMedia say prefers-reduced-motion; { hook: false } leaves window without the page hook's home.
export async function boot(search, opts = {}) {
  const els = {};
  for (const id of IDS) els[id] = stubElement(SVG_IDS.includes(id) ? 'svg' : id === 'settle-bar' ? 'progress' : 'div');
  els['all-check'].checked = false;
  els['from-link'].hidden = true;
  const docListeners = {};
  const created = { n: 0 };
  globalThis.document = {
    title: '', visibilityState: 'visible',
    getElementById: (id) => { assert.ok(els[id], `app.js looked up #${id}, which the stub page lacks`); return els[id]; },
    createElementNS: (ns, name) => { created.n++; return stubElement(name); },
    addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); }
  };
  globalThis.window = { addEventListener() {} };
  globalThis.location = { search };
  globalThis.matchMedia = (q) => ({ matches: Boolean(opts.reduced) && /reduce/.test(q), media: q });
  // fake clock and animation frames
  const clock = { t: 100, queue: [] };
  Object.defineProperty(globalThis, 'performance', { value: { now: () => clock.t * 1000 }, configurable: true, writable: true });
  globalThis.requestAnimationFrame = (fn) => { clock.queue.push(fn); return clock.queue.length; };
  const frames = (n, dt = 1 / 60) => {
    let ran = 0;
    for (let i = 0; i < n; i++) {
      const q = clock.queue.splice(0);
      if (!q.length) break;
      clock.t += dt;
      for (const fn of q) fn(clock.t * 1000);
      ran++;
    }
    return ran;
  };
  const hide = (hidden) => {
    document.visibilityState = hidden ? 'hidden' : 'visible';
    for (const fn of docListeners.visibilitychange || []) fn({});
  };
  const mod = await import(`../src/app.js?boot=${++boots}`);
  const texts = () => els['fig-2'].children.filter(n => n.tag === 'text').map(n => n.textContent);
  const readout = (f) => els[`${f.id}-readout`].textContent;
  return { els, texts, readout, app: mod.APP, frames, clock, hide, created, docListeners, win: globalThis.window };
}
