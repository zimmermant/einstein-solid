import { fieldByKey, fieldText, unitText } from './fields.js';
import { fmtFixed } from './format.js';
import { PAIR_GAP_TEXT } from './physics.js';
import { KT1_DP } from './panel.js';

// Stage 1's own controls: Run/Pause, "Restart with equal shares", the speed and histogram-scale groups, "Record this point" with its progress
// bar, and the list of recorded points. Which of them show is the tabs' business (tabs.js: TABS_CHOICE_BLOCKS); this file binds them to the
// state and the page's actions and shows a view model in them. The pure part (the texts, the row markup, controls1View) is tested without a page.
export const PROGRESS_READY = 'settled';
export const POINTS_EMPTY = 'No points yet';
export const POINTS_SKIPPED = `too close in kT: need ${PAIR_GAP_TEXT} apart`;
const CONTROLS1_SPEEDS = ['slow', 'medium', 'fast'];
const CONTROLS1_SCALES = ['linear', 'log'];
const CONTROLS1_FLASH_MS = 1200;     // how long the Record button keeps its "done" look

// "settling 23 of 376": the sweeps done out of the sweeps this measurement's first fit needs (60 at u = 1, 376 at u = 4).
export function progressText(k, max) {
  return `settling ${k} of ${max}`;
}

// One recorded point as the list and its delete button say it: both numbers with their unit.
export function pointRowText(u, kT) {
  return `u = ${fieldText(fieldByKey('e'), u)}, kT = ${unitText(fmtFixed(kT, KT1_DP), 'ε')}`;
}

export function pointDeleteLabel(u, kT) {
  return `Delete the point ${pointRowText(u, kT)}`;
}

// rows: [{ u, kT, skipped, isNew }] in u order -> the list's markup. Every piece is a number written by fmtFixed or a fixed string, never URL text.
export function pointsHtml(rows) {
  if (!rows.length) return `<li class="pt-empty">${POINTS_EMPTY}</li>`;
  return rows.map(r =>
    `<li class="pt${r.isNew ? ' new' : ''}" data-u="${r.u}"><span class="pt-v">${pointRowText(r.u, r.kT)}</span>` +
    (r.skipped ? ` <span class="pt-skip">${POINTS_SKIPPED}</span>` : '') +
    (r.isNew ? ' <span class="row-new">new</span>' : '') +
    `<button type="button" class="pt-del" data-u="${r.u}" aria-label="${pointDeleteLabel(r.u, r.kT)}">×</button></li>`).join('');
}

// Pure: what the controls show. s the state, d the share data (derive with a snapshot), paused whether the student paused the run, newU the u
// of the point just recorded (or null). Run's label is the action it will do, with a glyph (the button has no aria-pressed: it is an action,
// not a choice; data-paused only changes its colour).
export const RUN_LABEL = { run: '\u25b6 Run', pause: '\u275a\u275a Pause' };
export function controls1View(s, d, paused, newU) {
  return {
    paused,
    runLabel: paused ? RUN_LABEL.run : RUN_LABEL.pause,
    speed: Object.fromEntries(CONTROLS1_SPEEDS.map(k => [k, s.speed === k])),
    scale: Object.fromEntries(CONTROLS1_SCALES.map(k => [k, s.scale === k])),
    ready: Boolean(d.fit && d.fit.ready),
    progress: d.progress,
    progressMax: d.progressMax,
    rows: d.points.map(p => ({ u: p.u, kT: p.kT, skipped: d.skipped.includes(p.u), isNew: newU !== null && p.u === newU }))
  };
}

function controls1Set(node, str) {
  if (node.textContent !== str) node.textContent = str;
}

// parts: { run, restart, speed: { slow, medium, fast }, scale: { linear, log }, record, bar, barText, list } -- the page's elements.
// handlers: { toggleRun(), restart(), record(), remove(u) }. A click on a speed or scale button sets that choice in the state.
// render(view) shows a view; frame(progress, max, ready) is the per-frame part (the progress bar and its text, written only when they change).
export function createControls1(parts, state, handlers) {
  let lastHtml = null, flashTimer = null, lastUs = [];

  function frame(progress, max, ready) {
    if (Number(parts.bar.max) !== max) parts.bar.max = max;
    if (Number(parts.bar.value) !== progress) parts.bar.value = progress;
    controls1Set(parts.barText, ready ? PROGRESS_READY : progressText(progress, max));
  }

  function render(v) {
    controls1Set(parts.run, v.runLabel);
    parts.run.setAttribute('data-paused', String(v.paused));
    for (const k of CONTROLS1_SPEEDS) parts.speed[k].setAttribute('aria-pressed', String(v.speed[k]));
    for (const k of CONTROLS1_SCALES) parts.scale[k].setAttribute('aria-pressed', String(v.scale[k]));
    if (parts.record.disabled !== !v.ready) parts.record.disabled = !v.ready;
    frame(v.progress, v.progressMax, v.ready);
    const html = pointsHtml(v.rows);
    lastUs = v.rows.map(r => r.u);
    if (html !== lastHtml) { lastHtml = html; parts.list.innerHTML = html; }
  }

  // The Record button shows it was pressed: class done for a moment (or until the next state change clears it).
  function flash(on = true) {
    if (flashTimer !== null) { clearTimeout(flashTimer); flashTimer = null; }
    parts.record.classList.toggle('done', on);
    if (on) {
      flashTimer = setTimeout(() => { flashTimer = null; parts.record.classList.toggle('done', false); }, CONTROLS1_FLASH_MS);
      if (flashTimer && flashTimer.unref) flashTimer.unref();
    }
  }

  parts.run.addEventListener('click', () => handlers.toggleRun());
  parts.restart.addEventListener('click', () => handlers.restart());
  parts.record.addEventListener('click', () => handlers.record());
  for (const k of CONTROLS1_SPEEDS) parts.speed[k].addEventListener('click', () => state.setChoice('speed', k));
  for (const k of CONTROLS1_SCALES) parts.scale[k].addEventListener('click', () => state.setChoice('scale', k));
  // One listener for every delete button (the list is rewritten as markup): the button carries the u of its row.
  parts.list.addEventListener('click', (e) => {
    const t = e.target;
    const btn = t && typeof t.closest === 'function' ? t.closest('button[data-u]') : null;
    const u = btn ? Number(btn.getAttribute('data-u')) : NaN;
    if (!Number.isFinite(u)) return;
    const was = lastUs.slice(), i = was.indexOf(u);
    handlers.remove(u);
    if (i >= 0) focusAfterDelete(was.filter(x => x !== u), i);
  });

  // After a row is deleted the focus would fall to the page: put it on the next row's delete button, else the previous row's, else Record
  // (or Run, while Record is disabled: a disabled button cannot take the focus).
  function focusAfterDelete(rest, i) {
    const u = i < rest.length ? rest[i] : rest[i - 1];
    const btn = u !== undefined && typeof parts.list.querySelector === 'function' ? parts.list.querySelector(`button[data-u="${u}"]`) : null;
    if (btn) btn.focus();
    else (parts.record.disabled ? parts.run : parts.record).focus();
  }

  return { render, frame, flash };
}
