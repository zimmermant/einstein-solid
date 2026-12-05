import { FIELDS, fieldByKey, fieldSnap } from './fields.js';
import { createState } from './state.js';
import { derive, shareDerive, SHARE_REFRESH_SWEEPS } from './physics.js';
import { createScene1 } from './scene1.js';
import { createScene2 } from './scene2.js';
import { createScene3 } from './scene3.js';
import { createPanel, createFitReadout, readoutText, measureText } from './panel.js';
import { createControls } from './controls.js';
import { createControls1, controls1View } from './controls1.js';
import { createPicker } from './picker.js';
import { createTabs, createTabBadges, TABS_CHOICE_BLOCKS } from './tabs.js';
import { createPoints } from './points.js';
import { createSolid, createRng, SOLID_N } from './solid.js';
import { createRunner } from './runner.js';
import { MATERIALS } from './data.js';
import { parsePresets, describePresets } from './presets.js';

const APP_TITLE = 'Why do cold solids stop absorbing heat? The Einstein solid';   // the page title (also the template's <title> and <h1>; a test compares them)

// Everything is looked up by id here, once; the modules get the elements, never the document. The ids of the
// sliders come from FIELDS: #<id>-slider, #<id>-readout, #<id>-zero for a field with `snap`, #<id>-mark for a field with `mark`.
// Every slider is wired, shown or not: the sliders of the stages that are not showing keep their state and readout.
//
// STAGE 1 IN ONE PLACE. One solid (400 atoms), one runner, one points store. Two paths draw:
//   frame()    every animation frame while the runner runs: the solid steps, then only the cheap parts move (grid fills, bars, dots, the fit line,
//              the progress bar). Nothing is created, and nothing that a screen reader hears or that costs a redraw is written.
//   (Record's confirmation is held RECORDED_HOLD_S seconds of the clock: a fresher fit waits until then, so the student can read it.)
//   refresh()  on an EVENT only: the state changed (a slider, a choice, a tab), the fit became ready (or stopped being), a point was recorded
//              or deleted, a restart, or (while running, once the fit is ready) every SHARE_REFRESH_SWEEPS sampled sweeps. It redraws the stage showing,
//              the calculation, the readout, the controls, the list and the tab badges.
// THE DISPLAYED FIT. The numbers the student reads (the calculation's numbers line, the readout, the hollow ring) all come from ONE fit, `shown`,
// taken by refresh() and kept until the next one; Record stores exactly that fit's kT, so a row always says what the student saw. The histogram's
// fitted line is the live fit, drawn by the frame.
// The runner runs only while stage 1 shows, the student has not paused and the document is visible.
const RUN_REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const RECORDED_HOLD_S = 1.2;      // wall-clock seconds the "recorded" confirmation stays (readout, hidden status, the row's "new" tag) before a fresher fit may replace it
const STATUS = { settling: 'Settling', ready: 'Ready to record', recorded: 'Point recorded' };

function appStart() {
  document.title = APP_TITLE;
  const state = createState();
  const scene1 = createScene1(document.getElementById('fig-1'));
  const scene = createScene2(document.getElementById('fig-2'));
  const scene3 = createScene3(document.getElementById('fig-3'));
  const fit = createFitReadout(document.getElementById('fit-readout'));
  // The student's recorded points: stage 1 fills the store, stages 2 and 3 draw them.
  const points = createPoints();
  const panel = createPanel(document.getElementById('calc'));
  const readout = document.getElementById('stage-2-readout');
  const measure = document.getElementById('measure-readout');
  const status = document.getElementById('measure-status');      // visually hidden, role=status: the only thing a screen reader hears while it runs
  const parts = { reset: document.getElementById('reset'), sliders: {}, readouts: {}, zeros: {}, marks: {} };
  for (const f of FIELDS) {
    parts.sliders[f.key] = document.getElementById(`${f.id}-slider`);
    parts.readouts[f.key] = document.getElementById(`${f.id}-readout`);
    if (f.snap) parts.zeros[f.key] = document.getElementById(`${f.id}-zero`);
    if (f.mark) parts.marks[f.key] = document.getElementById(`${f.id}-mark`);
  }
  const controls = createControls(document.getElementById('controls'), state, parts);
  // The tabs: the stage choice is shown by three tabs, three sections and the slider blocks of the selected stage (and material).
  const tabs = createTabs({
    tabs: Object.fromEntries(['1', '2', '3'].map(n => [n, document.getElementById(`tab-${n}`)])),
    sections: Object.fromEntries(['1', '2', '3'].map(n => [n, document.getElementById(`stage-${n}`)])),
    blocks: [
      ...FIELDS.map(f => ({ el: document.getElementById(`ctl-${f.id}`), stage: f.stage, mat: f.mat })),
      ...TABS_CHOICE_BLOCKS.map(b => ({ el: document.getElementById(b.id), stage: b.stage }))
    ],
    calcTitle: document.getElementById('calc-title'),
    calc: document.getElementById('calc'),
    example: document.getElementById('example-link'),
    side: document.getElementById('side')
  }, state);
  const badges = createTabBadges(Object.fromEntries(['1', '2', '3'].map(n => [n, document.getElementById(`tab-${n}-sub`)])));

  const picker = createPicker({
    mats: Object.fromEntries(MATERIALS.map(m => [m.key, document.getElementById(`mat-${m.key}`)])),
    all: document.getElementById('all-check')
  }, state);

  // Presets from the link apply once, before the first render. Only the inputs (sliders and choices) the link set.
  const presets = parsePresets(location.search);
  state.set(presets.values);
  const note = describePresets(presets);
  const link = document.getElementById('from-link');
  link.textContent = note;            // text only: the link's own text can never become markup
  link.hidden = note === '';

  // ---- the shared solid ----
  const unitsFor = (e) => Math.round(e * SOLID_N);
  let solid = createSolid(createRng(presets.test.seed !== null ? presets.test.seed : Date.now() >>> 0));
  let lastE = state.getState().e;
  solid.setTotal(unitsFor(lastE));
  solid.equalize();
  const reduced = typeof globalThis.matchMedia === 'function' && globalThis.matchMedia(RUN_REDUCED_MOTION).matches;
  let paused = reduced || presets.test.sweeps !== null;     // reduced motion, and a test state, start paused
  if (presets.test.sweeps !== null) solid.step(presets.test.sweeps * SOLID_N);
  let recorded = false, newU = null, lastReady = false, recordedAt = 0;      // recordedAt: the clock (seconds) when Record was pressed
  let shown = null, shownAcc = 0, statusReady = null;         // the displayed fit (null while settling), the sampled sweeps it was taken at, the ready the status line last said

  const controls1 = createControls1({
    run: document.getElementById('run-btn'), restart: document.getElementById('restart-btn'),
    speed: { slow: document.getElementById('speed-slow'), medium: document.getElementById('speed-medium'), fast: document.getElementById('speed-fast') },
    scale: { linear: document.getElementById('scale-linear'), log: document.getElementById('scale-log') },
    record: document.getElementById('record-btn'), bar: document.getElementById('settle-bar'), barText: document.getElementById('settle-text'),
    list: document.getElementById('points-list')
  }, state, {
    toggleRun() { paused = !paused; applyRun(); refresh(); },
    restart() { solid.equalize(); recorded = false; newU = null; refresh(); },
    record() {
      if (!shown || !shown.ready) return;
      const u = state.getState().e;      // the slider's snapped value, never total / 400 recomputed: the same u always makes the same row
      recorded = true;
      recordedAt = clock();
      newU = u;
      setText(status, STATUS.recorded);
      points.record(u, shown.kT);          // exactly the fit on the screen
      controls1.flash(true);
    },
    remove(u) { recorded = false; newU = null; statusReady = null; points.remove(u); }      // statusReady = null: the status line is rewritten (it said "Point recorded")
  });

  // The runner. `now` is in seconds; the frame is the cheap path.
  const clock = () => (globalThis.performance ? globalThis.performance.now() : Date.now()) / 1000;
  const runner = createRunner({
    solid: { step: (m) => solid.step(m) },
    now: clock,
    schedule: (fn) => { if (typeof globalThis.requestAnimationFrame === 'function') globalThis.requestAnimationFrame(() => fn()); },
    onFrame: frame
  });

  function applyRun() {
    const want = state.getState().stage === '1' && !paused && document.visibilityState !== 'hidden';
    if (want && !runner.running()) runner.start();
    else if (!want && runner.running()) runner.stop();
  }

  function setText(node, str) {
    if (node.textContent !== str) node.textContent = str;
  }

  // The event path: everything that is not a frame.
  // keepFit: a point was recorded or deleted: the numbers on the screen stay as they are (they move again at the next refresh).
  function refresh(keepFit = false) {
    const s = state.getState();
    const snap = solid.snapshot();
    const pts = points.list();
    const d = derive(s, { snapshot: snap, points: pts });
    if (!d.fit.ready) shown = null;
    else if (!keepFit || !shown) { shown = d.fit; shownAcc = snap.accSweeps; }
    if (shown) d.fit = shown;
    if (s.stage === '1') scene1.render(s, d, snap);
    else if (s.stage === '2') scene.render(s, d, { points: pts, pairs: d.pairs });
    else scene3.render(s, d, d.pairs, pts.length);
    panel.render(Number(s.stage), s, d);
    readout.textContent = readoutText(s, d);
    setText(measure, measureText(d, recorded));
    fit.render(d);
    controls.render(s);
    controls1.render(controls1View(s, d, paused, newU));
    picker.render(s);
    tabs.render(s);
    badges.render({ points: pts.length, pairs: d.pairs.length });
    lastReady = Boolean(shown);
    if (lastReady !== statusReady) { statusReady = lastReady; if (!recorded) setText(status, lastReady ? STATUS.ready : STATUS.settling); }
  }

  // The frame path: only the figure's moving parts and the progress bar.
  function frame() {
    const snap = solid.snapshot();
    const d = shareDerive(snap, []);
    // The events first (a refresh draws the displayed fit), then the cheap moving parts last, so the histogram's line is always the live fit.
    if (d.fit.ready !== lastReady) refresh();      // the fit became ready (or stopped being)
    else if (d.fit.ready && (snap.accSweeps - shownAcc >= SHARE_REFRESH_SWEEPS || snap.accSweeps < shownAcc) &&
             (!recorded || clock() - recordedAt >= RECORDED_HOLD_S)) {   // a fresher fit to show (not while the confirmation is still being held)
      recorded = false; newU = null; statusReady = null;      // the numbers on the screen are no longer the recorded ones: the confirmation and the row's "new" tag go, the status line is rewritten once
      refresh();
    }
    scene1.frame(d, snap);
    controls1.frame(d.progress, d.progressMax, d.fit.ready);
  }

  // A state change (slider, choice, tab, Reset): a new e restarts the measurement; the runner follows the stage and the speed.
  state.subscribe((s) => {
    // Only a new e restarts the measurement, and only that clears "recorded" and the Record button's flash: a speed or scale click, a tab or
    // a Reset that leaves e alone does not.
    if (s.e !== lastE) { lastE = s.e; solid.setTotal(unitsFor(s.e)); recorded = false; newU = null; controls1.flash(false); }
    runner.setRate(s.speed);
    refresh();
    applyRun();
  });
  points.subscribe(() => refresh(true));
  if (typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', applyRun);
  runner.setRate(state.getState().speed);
  refresh();
  applyRun();

  // The ONE thing the page puts on window, for the browser harness (a data: URL has no ?seed=): reseed, set e (snapped), restart from equal shares,
  // run `sweeps` sweeps now, draw. The run is paused, as with ?sweeps=. Documented in the README under testing.
  if (typeof window !== 'undefined') {
    window.einsteinSolidTest = {
      settle(seed, sweeps, u) {
        paused = true;
        runner.stop();
        const e = fieldSnap(fieldByKey('e'), Number(u));
        solid = createSolid(createRng(Number(seed) >>> 0));
        lastE = e;
        solid.setTotal(unitsFor(e));
        solid.equalize();
        state.setField('e', e);
        solid.step(Math.min(2000, Math.max(0, Math.floor(Number(sweeps)) || 0)) * SOLID_N);
        recorded = false;
        newU = null;
        shown = null;
        controls1.flash(false);
        refresh();
      }
    };
  }
  return { state, points, runner, get solid() { return solid; } };
}

// The running page's state, points store, runner and solid (a test reads them).
export const APP = appStart();
