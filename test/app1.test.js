import test from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './boot.js';
import { nb } from './nb.js';
import { fitRatio } from '../src/einstein.js';
import { RUN_MAX_DT, RUN_RATES } from '../src/runner.js';
import { ratioText, MEASURE_SETTLING } from '../src/panel.js';
import { SHARE_REFRESH_SWEEPS } from '../src/physics.js';
import { RUN_LABEL, POINTS_SKIPPED } from '../src/controls1.js';
import { SCENE3_RECORD_LINE, SCENE3_NEED_GAP } from '../src/scene3.js';
import { PAIR_MIN_GAP } from '../src/points.js';

// Stage 1 through the real app.js on a stub page: the runner, Record, the list, the badges, the readout, the hand-off.
const READY = '?seed=1&sweeps=70';
const cls = (n) => (n.attrs.class || '').split(/\s+/);
const click = (els, id) => els[id].fire('click');
const walk = (n, out = []) => { out.push(n); n.children.forEach(c => walk(c, out)); return out; };
const squares = (fig) => fig.children.filter(g => g.tag === 'g' && cls(g).includes('plot')).flatMap(g => g.children).filter(n => n.tag === 'rect' && cls(n).includes('student'));
const noNaN = (fig) => { for (const n of walk(fig)) for (const [k, v] of Object.entries(n.attrs)) assert.ok(!/NaN|Infinity|undefined/.test(v), `${n.tag} ${k}="${v}"`); };
const setU = (els, u) => { els['e-slider'].value = String(u); els['e-slider'].fire('input'); };
const rows = (els) => [...els['points-list'].innerHTML.matchAll(/<li\b[^>]*data-u="([^"]*)"/g)].map(m => Number(m[1]));
// Counts writes to a property of a stub element (the stub's properties are plain fields).
function watch(el, prop) {
  let v = el[prop];
  const w = { n: 0 };
  Object.defineProperty(el, prop, { get: () => v, set: (x) => { w.n++; v = x; }, configurable: true });
  return w;
}

test('at load: Record is disabled, the readout says it is settling, the progress is at 0 of 60, and the runner is paused', async () => {
  const { els, frames } = await boot('');
  assert.equal(els['record-btn'].disabled, true);
  assert.equal(els['settle-bar'].max ?? els['settle-bar'].attrs.max, 60);
  assert.equal(Number(els['settle-bar'].value), 0);
  assert.equal(els['settle-text'].textContent, 'settling 0 of 60');
  assert.equal(els['measure-readout'].textContent, MEASURE_SETTLING);
  assert.equal(MEASURE_SETTLING, 'Settling: waiting for a steady histogram');
  assert.equal(els['measure-readout'].attrs['aria-live'], undefined, 'the readout is not a live region: the status element is');
  assert.equal(els['measure-status'].textContent, 'Settling');
  assert.equal(frames(1), 0, 'no frame was scheduled: the page loads paused');
});

test('the page loads paused with no parameters: the button offers Run (glyph, label, paused look), nothing runs, and the solid has not moved', async () => {
  const { els, app, frames } = await boot('');
  assert.equal(els['run-btn'].textContent, RUN_LABEL.run);
  assert.equal(els['run-btn'].attrs['data-paused'], 'true');
  assert.equal(frames(5), 0, 'no frames');
  assert.equal(app.solid.snapshot().sweeps, 0, 'the solid has not moved');
});

test('?stage=2 and then the stage 1 tab: still paused until Run is pressed', async () => {
  const { els, app, frames } = await boot('?stage=2');
  click(els, 'tab-1');
  assert.equal(frames(5), 0, 'paused on arrival at stage 1');
  assert.equal(els['run-btn'].textContent, RUN_LABEL.run);
  assert.equal(app.solid.snapshot().sweeps, 0);
});

test('pressing Run starts the runner: the label turns to Pause and the solid moves', async () => {
  const { els, app, frames } = await boot('');
  click(els, 'run-btn');
  assert.equal(els['run-btn'].textContent, RUN_LABEL.pause);
  assert.equal(els['run-btn'].attrs['data-paused'], 'false');
  assert.equal(frames(3), 3);
  frames(60);
  assert.ok(app.solid.snapshot().sweeps > 0);
});

test('before the first Run, moving the u slider or pressing Restart leaves the page paused', async () => {
  const { els, frames } = await boot('');
  setU(els, 3);
  assert.equal(frames(3), 0, 'u slider: still paused');
  click(els, 'restart-btn');
  assert.equal(frames(3), 0, 'Restart: still paused');
  assert.equal(els['run-btn'].textContent, RUN_LABEL.run);
  assert.equal(els['run-btn'].attrs['data-paused'], 'true');
});

test('?seed=1&sweeps=70: stepped before the first render, the runner paused, Record enabled, the fit in the readout and the calculation', async () => {
  const { els, frames, app } = await boot(READY);
  assert.equal(els['record-btn'].disabled, false);
  assert.equal(frames(1), 0, 'starts paused: nothing scheduled');
  assert.equal(els['run-btn'].textContent, RUN_LABEL.run);
  assert.equal(els['measure-status'].textContent, 'Ready to record');
  const snap = app.solid.snapshot();
  assert.equal(snap.sweeps, 70);
  const fit = fitRatio(snap.counts, snap.accSweeps, snap.need);
  assert.ok(fit.ready);
  assert.equal(els['measure-readout'].textContent, `Each step up multiplies by r = ${ratioText(fit.r)}. Define kT by r = e^(−ε/kT): kT = ${fit.kT.toFixed(2)}\u00a0ε`);
  assert.ok(els.calc.innerHTML.includes(`ln(${ratioText(fit.r)})`));
  assert.equal(els['calc-title'].textContent, 'How the temperature is measured');
  assert.equal(els['example-link'].hidden, true, 'stage 1 has no example link');
  assert.equal(els['settle-text'].textContent, 'settled');
  assert.equal(Number(els['settle-bar'].value), 60);
});

test('Record stores (the state\'s snapped e, the current fit kT): one row, a highlighted new row, the pressed look, the badges', async () => {
  const { els, app, frames } = await boot('');
  click(els, 'run-btn');                  // the page loads paused: Run
  setU(els, 0.15);
  assert.equal(els['record-btn'].disabled, true, 'the e change restarted the measurement');
  frames(400);                            // the runner settles it: 60 sweeps at medium speed
  assert.equal(els['record-btn'].disabled, false);
  click(els, 'run-btn');                  // pause, so the fit does not move between here and the click
  const fit = fitRatio(app.solid.snapshot().counts, app.solid.snapshot().accSweeps, app.solid.snapshot().need);
  click(els, 'record-btn');
  const list = app.points.list();
  assert.equal(list.length, 1);
  assert.strictEqual(list[0].u, 0.15, 'the snapped value of the slider, exactly (not total / 400 recomputed)');
  assert.strictEqual(list[0].kT, fit.kT);
  assert.deepEqual(rows(els), [0.15]);
  const html = els['points-list'].innerHTML;
  assert.ok(html.includes(nb(`u = 0.15~ε`)) && html.includes(nb(`kT = ${fit.kT.toFixed(2)}~ε`)), html);
  assert.match(html, /<li class="pt new"/);
  assert.ok(html.includes('>new<'), 'marked "new" in words as well (reduced motion: no animation)');
  assert.match(html, /<button type="button" class="pt-del" data-u="0.15" aria-label="Delete the point u = 0.15\u00a0ε, kT = [\d.]+\u00a0ε">/);
  assert.ok(cls(els['record-btn']).includes('done'), 'the button shows it was pressed');
  assert.equal(els['tab-2-sub'].textContent, '1 point');
  assert.equal(els['tab-3-sub'].textContent, 'fit the data', 'one point makes no pair');
  assert.match(els['measure-readout'].textContent, /Point recorded\.$/);
});

test('Record at a u already in the list replaces that row; rows are sorted by u; each has a delete button naming it', async () => {
  const { els, app } = await boot(READY);
  const at = (u) => { window.einsteinSolidTest.settle(1, 400, u); click(els, 'record-btn'); };
  at(2); at(0.5); at(1); at(2);
  assert.deepEqual(app.points.list().map(p => p.u), [0.5, 1, 2]);
  assert.deepEqual(rows(els), [0.5, 1, 2]);
  assert.equal([...els['points-list'].innerHTML.matchAll(/aria-label="Delete the point/g)].length, 3);
});

test('delete: a click on a row\'s button removes that row only; deleting the last point leaves an empty list and the plain badges', async () => {
  const { els, app } = await boot(READY);
  const at = (u) => { window.einsteinSolidTest.settle(1, 400, u); click(els, 'record-btn'); };
  at(0.5); at(2);
  const del = (u) => els['points-list'].fire('click', { target: { getAttribute: () => String(u), closest() { return this; } } });
  del(0.5);
  assert.deepEqual(app.points.list().map(p => p.u), [2]);
  assert.deepEqual(rows(els), [2]);
  del(2);
  assert.deepEqual(app.points.list(), []);
  assert.deepEqual(rows(els), []);
  assert.ok(/No points yet/.test(els['points-list'].innerHTML));
  assert.equal(els['tab-2-sub'].textContent, 'levels and kT');
  del(2);                                 // already gone: nothing breaks
  del('abc');
  assert.deepEqual(app.points.list(), []);
});

test('the list says why on skipped rows ("too close in kT: need 0.15 ε apart", u = 0.05 and 0.10 give no pair), and stage 3 then draws no pair and says why', async () => {
  const { els, app } = await boot('?stage=3&all=1');
  app.points.record(0.05, 0.3);
  app.points.record(0.1, 0.35);
  const why = nb(`too close in kT: need ${PAIR_MIN_GAP.toFixed(2)}~ε apart`);
  assert.equal(POINTS_SKIPPED, why);
  assert.equal([...els['points-list'].innerHTML.matchAll(/too close in kT: need/g)].length, 1);
  assert.ok(els['points-list'].innerHTML.includes(why));
  assert.ok(!els['points-list'].innerHTML.includes('neighbour'));
  assert.match(els['points-list'].innerHTML, /data-u="0.1"[\s\S]*too close in kT|too close in kT[\s\S]*data-u="0.1"/);
  assert.equal(squares(els['fig-3']).length, 0);
  assert.ok(!els['fig-3'].children.some(n => n.textContent === SCENE3_RECORD_LINE), 'there are points: the line that asks for points is gone');
  assert.ok(els['fig-3'].children.some(n => n.textContent === SCENE3_NEED_GAP), 'it says why there is no solid');
  app.points.record(1, 1.2);
  assert.equal(squares(els['fig-3']).length, 1, 'now there is a pair');
});

test('the list has a fixed maximum height and scrolls inside itself (so many points never push the page taller)', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.points-list \{[^}]*max-height: \d+px;[^}]*overflow-y: auto;/);
});

test('tab badges: stage 2 counts the points, stage 3 counts the heat-capacity pairs; no points or one point leaves stage 3 plain', async () => {
  const { els, app } = await boot('');
  assert.equal(els['tab-1-sub'].textContent, 'measure temperature');
  app.points.record(0.5, 0.7);
  app.points.record(1, 1.4);
  app.points.record(2, 2.3);
  assert.equal(els['tab-2-sub'].textContent, '3 points');
  assert.equal(els['tab-3-sub'].textContent, '2 C values');
  assert.equal(els['tab-1-sub'].textContent, 'measure temperature');
  app.points.clear();
  assert.equal(els['tab-2-sub'].textContent, 'levels and kT');
  assert.equal(els['tab-3-sub'].textContent, 'fit the data');
});

test('stage 2: your points are squares at (kT, u) with a "your points" legend; zero or one point and stage 3 render with no squares and no NaN anywhere', async () => {
  const two = await boot('?stage=2');
  assert.equal(squares(two.els['fig-2']).length, 0);
  noNaN(two.els['fig-2']);
  two.app.points.record(0.5, 0.7);
  assert.equal(squares(two.els['fig-2']).length, 1);
  assert.ok(two.els['fig-2'].children.some(n => n.textContent === 'your points'));
  assert.ok(!two.els['fig-2'].children.some(n => n.textContent === 'slope of each pair'), 'one point, no pair');
  noNaN(two.els['fig-2']);
  two.app.points.record(1, 1.4);
  assert.equal(squares(two.els['fig-2']).length, 3, 'two points and one pair');
  assert.ok(two.els['fig-2'].children.some(n => n.textContent === 'slope of each pair'));
  noNaN(two.els['fig-2']);
  two.app.points.clear();
  assert.equal(squares(two.els['fig-2']).length, 0);
  assert.ok(!two.els['fig-2'].children.some(n => /your points/.test(n.textContent)));
  const three = await boot('?stage=3&all=1');
  noNaN(three.els['fig-3']);
  three.app.points.record(0.5, 0.7);
  noNaN(three.els['fig-3']);
  assert.equal(squares(three.els['fig-3']).length, 0);
});

test('changing e restarts the measurement: Record disabled, progress back to 0, the readout says settling again', async () => {
  const { els, app } = await boot(READY);
  assert.equal(els['record-btn'].disabled, false);
  setU(els, 2);
  assert.equal(els['record-btn'].disabled, true);
  assert.equal(Number(els['settle-bar'].value), 0);
  assert.equal(els['settle-text'].textContent, 'settling 0 of 136', 'u = 2 needs 68 + 68 sweeps');
  assert.equal(els['settle-bar'].max, 136);
  assert.match(els['measure-readout'].textContent, /^Settling/);
  assert.equal(app.solid.snapshot().sweeps, 0);
  assert.equal(app.solid.snapshot().total, 800, 'the solid holds round(2 x 400) units now');
});

test('"Restart with equal shares" restarts the measurement and gives every atom the same share', async () => {
  const { els, app } = await boot(READY);
  click(els, 'restart-btn');
  assert.equal(els['record-btn'].disabled, true);
  assert.equal(Number(els['settle-bar'].value), 0);
  const snap = app.solid.snapshot();
  assert.equal(snap.sweeps, 0);
  assert.ok(Array.from(snap.occ).every(v => v === 1), 'one unit each at u = 1');
  assert.ok(els['measure-readout'].textContent.startsWith('Settling'));
});

test('Run/Pause is one toggle: its label (a glyph and the action it will do) says what a click does; it is an action, not a pressed option; Pause stops the frames, Run starts them', async () => {
  const { els, frames } = await boot('');
  assert.equal(els['run-btn'].textContent, RUN_LABEL.run, 'loads paused');
  click(els, 'run-btn');
  assert.equal(els['run-btn'].textContent, RUN_LABEL.pause);
  assert.deepEqual(RUN_LABEL, { run: '\u25b6 Run', pause: '\u275a\u275a Pause' });
  assert.equal(els['run-btn'].attrs['aria-pressed'], undefined, 'no aria-pressed on an action button');
  assert.equal(els['run-btn'].attrs['data-paused'], 'false');
  assert.equal(frames(2), 2);
  click(els, 'run-btn');
  assert.equal(els['run-btn'].textContent, RUN_LABEL.run);
  assert.equal(els['run-btn'].attrs['aria-pressed'], undefined, 'still none while paused');
  assert.equal(els['run-btn'].attrs['data-paused'], 'true', 'the paused look is its own attribute, not a pressed state');
  frames(1);
  assert.equal(frames(3), 0, 'paused: no frames left');
  click(els, 'run-btn');
  assert.equal(els['run-btn'].textContent, RUN_LABEL.pause);
  assert.equal(frames(2), 2);
});

test('speed and scale: groups with aria-labels in the template; a click sets the choice, aria-pressed follows, and the runner uses the speed', async () => {
  const { els, app, frames, clock } = await boot('');
  click(els, 'run-btn');                  // the page loads paused: Run
  assert.deepEqual(['slow', 'medium', 'fast'].map(k => els[`speed-${k}`].attrs['aria-pressed']), ['false', 'true', 'false']);
  assert.deepEqual(['linear', 'log'].map(k => els[`scale-${k}`].attrs['aria-pressed']), ['true', 'false']);
  click(els, 'speed-slow');
  assert.equal(app.state.getState().speed, 'slow');
  assert.deepEqual(['slow', 'medium', 'fast'].map(k => els[`speed-${k}`].attrs['aria-pressed']), ['true', 'false', 'false']);
  frames(1, 1 / 60);                      // pick up the new rate
  const before = app.solid.snapshot();
  const moves0 = before.sweeps * 400;
  frames(60, 1 / 60);
  const moved = app.solid.snapshot().sweeps * 400 - moves0;
  assert.ok(Math.abs(moved - RUN_RATES.slow) <= 400, `${moved} moves in a second at slow`);
  click(els, 'scale-log');
  assert.equal(app.state.getState().scale, 'log');
  assert.deepEqual(['linear', 'log'].map(k => els[`scale-${k}`].attrs['aria-pressed']), ['false', 'true']);
});

test('leaving stage 1 stops the runner; returning restarts it and the measurement continues where it was', async () => {
  const { els, app, frames } = await boot('');
  click(els, 'run-btn');                  // the page loads paused: Run
  frames(30);
  const sweeps = app.solid.snapshot().sweeps;
  assert.ok(sweeps > 0);
  click(els, 'tab-2');
  frames(1);
  assert.equal(frames(5), 0, 'nothing runs on stage 2');
  assert.equal(app.solid.snapshot().sweeps, sweeps, 'the solid did not move');
  click(els, 'tab-1');
  assert.equal(app.solid.snapshot().sweeps, sweeps, 'and nothing was lost');
  assert.equal(frames(10), 10);
  assert.ok(app.solid.snapshot().sweeps > sweeps);
});

test('a user pause survives a trip to another tab: returning does not restart a paused page', async () => {
  const { els, frames } = await boot('');
  click(els, 'run-btn');
  frames(1);
  click(els, 'run-btn');                  // the student pauses
  frames(1);                              // the frame already queued finds the run stopped
  click(els, 'tab-3');
  click(els, 'tab-1');
  assert.equal(frames(3), 0);
  assert.equal(els['run-btn'].textContent, RUN_LABEL.run);
});

test('a hidden document stops the runner and a visible one resumes it (if it was running); the first frame back is clamped', async () => {
  const { els, app, frames, hide, clock } = await boot('');
  click(els, 'run-btn');                  // the page loads paused: Run
  frames(3);
  hide(true);
  frames(1);
  assert.equal(frames(3), 0, 'nothing runs while hidden');
  const sweeps = app.solid.snapshot().sweeps;
  clock.t += 60;
  hide(false);
  assert.equal(frames(1, 0.05), 1);
  const moved = (app.solid.snapshot().sweeps - sweeps) * 400;
  assert.ok(moved <= RUN_RATES.medium * RUN_MAX_DT + 400, `${moved} moves on the first frame back`);
  click(els, 'run-btn');                  // user pauses
  frames(1);
  hide(true);
  hide(false);
  assert.equal(frames(3), 0, 'a paused page stays paused when the window comes back');
});

test('prefers-reduced-motion: the runner does not start, the button says Run, and a click on it runs', async () => {
  const { els, frames } = await boot('', { reduced: true });
  assert.equal(frames(3), 0);
  assert.equal(els['run-btn'].textContent, RUN_LABEL.run);
  click(els, 'run-btn');
  assert.equal(frames(2), 2);
});

test('the runner runs only on stage 1: a page loaded on stage 2 or 3 schedules nothing', async () => {
  for (const q of ['?stage=2', '?stage=3']) {
    const { frames } = await boot(q);
    assert.equal(frames(3), 0, q);
  }
});

test('once ready, over 100 frames the status element is written 0 times, the readout and the calculation at most once per 10 sampled sweeps, the list and badges never; nothing is created; only the animated figure parts are touched (and the ring, when the displayed fit moves)', async () => {
  const { els, app, frames, created } = await boot('?seed=1&sweeps=70');
  click(els, 'run-btn');                  // Run
  assert.equal(els['record-btn'].disabled, false);
  const w = { readout: watch(els['measure-readout'], 'textContent'), calc: watch(els.calc, 'innerHTML'), list: watch(els['points-list'], 'innerHTML'),
    status: watch(els['measure-status'], 'textContent'), subs: [1, 2, 3].map(n => watch(els[`tab-${n}-sub`], 'textContent')), record: watch(els['record-btn'], 'disabled'),
    settle: watch(els['settle-text'], 'textContent') };
  const touched = new Set();
  for (const n of walk(els['fig-1'])) {
    const set = n.setAttribute;
    n.setAttribute = function (k, v) { touched.add(`${this.tag}.${cls(this).filter(c => c !== 'marker').join('.')}[${k}]`); return set.call(this, k, v); };
  }
  const made = created.n, before = app.solid.snapshot().accSweeps;
  const ran = frames(100);
  assert.equal(ran, 100);
  const moved = app.solid.snapshot().accSweeps - before;
  assert.ok(moved > 10, 'the solid really ran');
  const most = Math.floor(moved / SHARE_REFRESH_SWEEPS) + 1;
  assert.equal(w.status.n, 0, 'the status element is not written while it runs');
  assert.ok(w.readout.n >= 1 && w.readout.n <= most, `the readout was written ${w.readout.n} times for ${moved} sampled sweeps (at most ${most})`);
  assert.ok(w.calc.n >= 1 && w.calc.n <= most, `the calculation was written ${w.calc.n} times`);
  assert.deepEqual([w.list.n, ...w.subs.map(x => x.n), w.record.n, w.settle.n], [0, 0, 0, 0, 0, 0], 'no other event-only element is written per frame');
  // A refresh (every 10 sampled sweeps at most) redraws the energy plot: its ring and legend are new elements, about 20. A frame creates none.
  assert.ok(created.n - made <= w.readout.n * 40, `${created.n - made} elements created in ${w.readout.n} refreshes`);
  const allowed = new Set(['rect.[fill]', 'rect.hbar[y]', 'rect.hbar[height]', 'circle.hdot[cy]', 'circle.hdot[visibility]', 'path.hfit[d]', 'path.hfit[visibility]']);
  for (const t of touched) assert.ok(allowed.has(t), `a frame wrote ${t}`);
  assert.ok(touched.has('rect.[fill]'), 'the grid is repainted');
});

test('while settling the progress text and bar follow the sweeps, the readout is written once (not per frame), the status says Settling once and then Ready to record once', async () => {
  const { els, app, frames } = await boot('');
  click(els, 'run-btn');                  // the page loads paused: Run
  const readout = watch(els['measure-readout'], 'textContent');
  const calc = watch(els.calc, 'innerHTML');
  const status = watch(els['measure-status'], 'textContent');
  frames(30, 1 / 60);
  assert.equal(readout.n, 0, 'the settling text was written at load, not again');
  assert.equal(status.n, 0);
  assert.match(els['settle-text'].textContent, /^settling \d+ of 60$/);
  assert.equal(Number(els['settle-bar'].value), app.solid.snapshot().sweeps);
  frames(400, 1 / 60);
  assert.ok(app.solid.snapshot().sweeps >= 60);
  assert.ok(readout.n >= 1 && readout.n <= 1 + Math.floor((app.solid.snapshot().accSweeps) / SHARE_REFRESH_SWEEPS), `readout written ${readout.n} times`);
  assert.equal(status.n, 1, 'one write when the fit became ready');
  assert.equal(els['measure-status'].textContent, 'Ready to record');
  assert.ok(calc.n >= 1);
  assert.match(els['measure-readout'].textContent, /^Each step up multiplies by r = /);
  assert.equal(els['record-btn'].disabled, false);
  frames(100);
  assert.equal(status.n, 1, 'and not again');
});

test('the displayed fit is refreshed every 10 sampled sweeps once ready (a refresh redraws the energy plot, so it creates elements), and not between', () => {
  return boot('').then(({ els, app, frames, created }) => {
    click(els, 'run-btn');
    frames(400);
    assert.equal(els['record-btn'].disabled, false);
    const ring = () => els['fig-1'].children.filter(g => g.tag === 'g' && cls(g).includes('plot')).flatMap(g => g.children).find(n => cls(n).includes('now-fit'));
    assert.ok(ring(), 'the ring is drawn');
    let made = created.n, since = null, refreshes = 0, lastAcc = app.solid.snapshot().accSweeps;
    const start = lastAcc;
    for (let i = 0; i < 400; i++) {
      frames(1);
      const acc = app.solid.snapshot().accSweeps;
      if (created.n !== made) {
        made = created.n;
        refreshes++;
        if (since !== null) assert.ok(acc - since >= SHARE_REFRESH_SWEEPS, `refreshed after only ${acc - since} sampled sweeps`);
        assert.ok(acc - since < SHARE_REFRESH_SWEEPS + 2 || since === null, `a refresh was late: ${acc - since} sampled sweeps`);
        since = acc;
        assert.ok(els.calc.innerHTML.includes(`ln(${ratioText(fitRatio(app.solid.snapshot().counts, acc, app.solid.snapshot().need).r)})`), 'the calculation shows the fit taken at the refresh');
      }
      lastAcc = acc;
    }
    const expected = Math.floor((lastAcc - start) / SHARE_REFRESH_SWEEPS);
    assert.ok(refreshes >= expected - 1 && refreshes <= expected + 1, `${refreshes} refreshes in ${lastAcc - start} sampled sweeps (about ${expected})`);
  });
});

test('Record stores exactly the displayed fit: not a fresher one taken at the click, even while running', async () => {
  const { els, app, frames, created } = await boot('');
  click(els, 'run-btn');                  // the page loads paused: Run
  frames(400);
  let made = created.n;
  for (let i = 0; i < 400; i++) { frames(1); if (created.n !== made) break; }      // a refresh (it redraws the energy plot)
  frames(12);                              // about 3 sampled sweeps after the refresh: the live fit has moved on
  const live = fitRatio(app.solid.snapshot().counts, app.solid.snapshot().accSweeps, app.solid.snapshot().need);
  const shownKT = Number(/kT = ([\d.]+)/.exec(els['measure-readout'].textContent)[1]);
  click(els, 'record-btn');
  const row = app.points.list()[0];
  assert.equal(row.kT.toFixed(2), shownKT.toFixed(2), 'the row says what the readout said');
  assert.notStrictEqual(row.kT, live.kT, 'and not the live fit');
  assert.equal(els['measure-status'].textContent, 'Point recorded');
  assert.match(els['measure-readout'].textContent, /Point recorded\.$/);
});

test('"Point recorded" stays until the displayed fit next refreshes (then the readout and the hidden status both say Ready to record, once); it does not outlive a refresh', async () => {
  const { els, app, frames } = await boot('');
  click(els, 'run-btn');                  // the page loads paused: Run
  frames(400);
  click(els, 'record-btn');
  assert.equal(els['measure-status'].textContent, 'Point recorded');
  assert.match(els['measure-readout'].textContent, /Point recorded\.$/);
  const status = watch(els['measure-status'], 'textContent');
  const acc0 = app.solid.snapshot().accSweeps;
  frames(10);                                                      // a few sampled sweeps, fewer than a refresh takes: still recorded
  assert.ok(app.solid.snapshot().accSweeps - acc0 < SHARE_REFRESH_SWEEPS);
  assert.equal(els['measure-status'].textContent, 'Point recorded');
  assert.match(els['measure-readout'].textContent, /Point recorded\.$/);
  for (let i = 0; i < 200 && /Point recorded/.test(els['measure-status'].textContent); i++) frames(1);
  assert.ok(app.solid.snapshot().accSweeps - acc0 >= SHARE_REFRESH_SWEEPS, 'it took the whole refresh period');
  assert.equal(els['measure-status'].textContent, 'Ready to record');
  assert.ok(!/Point recorded/.test(els['measure-readout'].textContent));
  assert.equal(status.n, 1, 'the status line was rewritten once');
  frames(100);
  assert.equal(status.n, 1, 'and not again at the later refreshes');
});

test('deleting a row clears "Point recorded" from the readout and the hidden status at once', async () => {
  const { els, app } = await boot(READY);
  click(els, 'record-btn');
  assert.equal(els['measure-status'].textContent, 'Point recorded');
  els['points-list'].fire('click', { target: { getAttribute: () => '1', closest() { return this; } } });
  assert.deepEqual(app.points.list(), []);
  assert.equal(els['measure-status'].textContent, 'Ready to record');
  assert.ok(!/Point recorded/.test(els['measure-readout'].textContent));
});

test('a speed or scale click does not clear the "recorded" confirmation or cut the flash; a new e does', async () => {
  const { els, app, frames } = await boot('?seed=1&sweeps=70');
  click(els, 'record-btn');
  assert.ok(cls(els['record-btn']).includes('done'));
  assert.match(els['measure-readout'].textContent, /Point recorded\.$/);
  click(els, 'speed-fast');
  click(els, 'scale-log');
  assert.ok(cls(els['record-btn']).includes('done'), 'the flash stays');
  assert.match(els['measure-readout'].textContent, /Point recorded\.$/, 'and so does the confirmation');
  assert.ok(els['points-list'].innerHTML.includes('row-new'), 'and the new mark');
  setU(els, 2);
  assert.ok(!cls(els['record-btn']).includes('done'), 'a new e restarts the measurement: the flash goes');
  assert.ok(!/Point recorded/.test(els['measure-readout'].textContent));
  assert.equal(app.points.list().length, 1);
});

test('after a delete the focus goes to the next row\'s delete button, else the previous, else Record', async () => {
  const { els, app } = await boot(READY);
  const at = (u) => { window.einsteinSolidTest.settle(1, 400, u); click(els, 'record-btn'); };
  at(0.5); at(1); at(2);
  const asked = [];
  els['points-list'].querySelector = (sel) => ({ focus() { asked.push(sel); } });
  const del = (u) => els['points-list'].fire('click', { target: { getAttribute: () => String(u), closest() { return this; } } });
  del(1);
  assert.deepEqual(asked, ['button[data-u="2"]'], 'the next row');
  del(2);
  assert.deepEqual(asked.slice(1), ['button[data-u="0.5"]'], 'no next row: the previous');
  const before = els['record-btn'].focusCalls;
  del(0.5);
  assert.deepEqual(app.points.list(), []);
  assert.equal(asked.length, 2, 'no row left to ask for');
  assert.equal(els['record-btn'].focusCalls, before + 1, 'Record gets the focus');
});

test('the controls row is sticky only on stage 2: stages 1 and 3 set data-sticky false (their figure or fit readout would be covered in a narrow window)', async () => {
  const { els } = await boot('');
  assert.equal(els.side.attrs['data-sticky'], 'false');
  click(els, 'tab-2');
  assert.equal(els.side.attrs['data-sticky'], 'true');
  click(els, 'tab-3');
  assert.equal(els.side.attrs['data-sticky'], 'false');
  click(els, 'tab-1');
  assert.equal(els.side.attrs['data-sticky'], 'false');
  assert.equal((await boot('?stage=3')).els.side.attrs['data-sticky'], 'false', 'also when the page opens on stage 3');
  assert.equal((await boot('?stage=2')).els.side.attrs['data-sticky'], 'true', 'and on stage 2');
});

test('Reset restores sliders and choices but not the stage, keeps the recorded points, and restarts the measurement when e changed', async () => {
  const { els, app } = await boot(READY);
  click(els, 'speed-fast');
  window.einsteinSolidTest.settle(1, 400, 2);
  click(els, 'record-btn');
  assert.equal(els['record-btn'].disabled, false);
  els.reset.fire('click');                 // e 2 -> 1
  assert.equal(app.state.getState().e, 1);
  assert.equal(app.state.getState().speed, 'medium');
  assert.equal(app.points.list().length, 1, 'the recorded point stays');
  assert.deepEqual(rows(els), [2]);
  assert.equal(els['record-btn'].disabled, true, 'e changed: restart');
  assert.equal(app.solid.snapshot().total, 400);
  click(els, 'tab-2');
  els.reset.fire('click');
  assert.equal(els['stage-2'].hidden, false, 'the stage is kept');
  assert.equal(app.points.list().length, 1);
});

test('Reset with e unchanged does not restart the measurement', async () => {
  const { els, app } = await boot(READY);
  els.reset.fire('click');
  assert.equal(els['record-btn'].disabled, false);
  assert.equal(app.solid.snapshot().sweeps, 70);
});

test('the test hook: window.einsteinSolidTest.settle(seed, sweeps, u) is the only thing the page puts on window; it pauses, reseeds, sets e and steps', async () => {
  const { els, app, frames, win } = await boot('');
  assert.deepEqual(Object.keys(win), ['addEventListener', 'einsteinSolidTest'], 'nothing else on window');
  assert.deepEqual(Object.keys(win.einsteinSolidTest), ['settle']);
  win.einsteinSolidTest.settle(5, 80, 0.3);
  assert.equal(app.state.getState().e, 0.3);
  assert.equal(app.solid.snapshot().sweeps, 80);
  assert.equal(app.solid.snapshot().total, 120);
  assert.equal(els['run-btn'].textContent, RUN_LABEL.run, 'paused');
  frames(1);                              // the frame that was already queued does nothing
  assert.equal(frames(2), 0);
  const a = Array.from(app.solid.snapshot().occ);
  win.einsteinSolidTest.settle(5, 80, 0.3);
  assert.deepEqual(Array.from(app.solid.snapshot().occ), a, 'the same seed gives the same state');
  win.einsteinSolidTest.settle(6, 80, 0.3);
  assert.notDeepEqual(Array.from(app.solid.snapshot().occ), a);
  win.einsteinSolidTest.settle(5, 0, 4.03);
  assert.equal(app.state.getState().e, 4, 'u is snapped as the slider snaps');
  assert.equal(els['record-btn'].disabled, true, 'sweeps = 0 is an unsettled state');
});

test('u = 0.05 (20 units among 400 atoms) and u = 4 render without NaN, and the fit is shown as whatever fitRatio returns', async () => {
  for (const u of [0.05, 4]) {
    const { els, app } = await boot('');
    window.einsteinSolidTest.settle(1, 400, u);
    noNaN(els['fig-1']);
    const snap = app.solid.snapshot();
    const fit = fitRatio(snap.counts, snap.accSweeps, snap.need);
    assert.equal(els['record-btn'].disabled, !fit.ready, `u = ${u}`);
    if (fit.ready) assert.ok(els.calc.innerHTML.includes(`ln(${ratioText(fit.r)})`));
    else assert.ok(els.calc.innerHTML.includes('waiting for the histogram to settle'));
  }
});

test('Record does nothing while the fit is not ready (a click on the disabled button, or a stray call)', async () => {
  const { els, app } = await boot('');
  click(els, 'record-btn');
  assert.deepEqual(app.points.list(), []);
});

test('the stage 1 controls show only on stage 1', async () => {
  const one = await boot('');
  assert.deepEqual(['ctl-run', 'ctl-opts', 'ctl-record'].map(id => one.els[id].hidden), [false, false, false]);
  const two = await boot('?stage=2');
  assert.deepEqual(['ctl-run', 'ctl-opts', 'ctl-record'].map(id => two.els[id].hidden), [true, true, true]);
  click(two.els, 'tab-1');
  assert.deepEqual(['ctl-run', 'ctl-opts', 'ctl-record'].map(id => two.els[id].hidden), [false, false, false]);
});

test('the figure\'s aria-label is real and is not rewritten by frames', async () => {
  const { els, frames } = await boot('');
  const w = watch(els['fig-1'], 'innerHTML');
  frames(20);
  assert.equal(w.n, 0);
});

// ---- final review ------------------------------------------------------------------------------------------------
test('the example links apply their presets in place: the click is prevented (no reload), the state changes as the link says, and the recorded points stay', async () => {
  const { els, app } = await boot(READY);
  const at = (u) => { window.einsteinSolidTest.settle(1, 400, u); click(els, 'record-btn'); };
  at(0.5); at(2);
  assert.equal(app.points.list().length, 2);
  const go = (id) => { const e = { n: 0, preventDefault() { e.n++; } }; els[id].fire('click', e); return e; };
  click(els, 'tab-2');
  assert.equal(els['example-link'].getAttribute('href'), '?stage=2&t=0.3', 'the href is kept, so it can be copied');
  const two = go('example-link');
  assert.equal(two.n, 1, 'preventDefault: the page does not navigate');
  assert.deepEqual([app.state.getState().stage, app.state.getState().t], ['2', 0.3]);
  assert.equal(app.points.list().length, 2, 'the points survive the stage 2 link');
  assert.equal(els['tab-2-sub'].textContent, '2 points');
  click(els, 'tab-3');
  const three = go('example-link');
  assert.equal(three.n, 1);
  const st = app.state.getState();
  assert.deepEqual([st.stage, st.mat, st.thc], ['3', 'c', 240]);
  assert.equal(els['thc-slider'].value, '240', 'the slider shows it');
  assert.equal(app.points.list().length, 2, 'and the stage 3 link');
  assert.equal(els['example-link'].getAttribute('href'), '?stage=3&mat=c&thc=240');
});

test('an example link clicked with a modifier key is the browser\'s (a new tab): the page does nothing', async () => {
  const { els, app } = await boot('?stage=2');
  for (const mod of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) {
    let n = 0;
    els['example-link'].fire('click', { ...mod, preventDefault() { n++; } });
    assert.equal(n, 0);
    assert.equal(app.state.getState().t, 1);
  }
});

test('#calc is a live region on stages 2 and 3 only: stage 1 rewrites its numbers line at every refresh of the fit, and says nothing to a screen reader', async () => {
  const { els } = await boot('');
  assert.equal(els.calc.getAttribute('aria-live'), null, 'stage 1');
  click(els, 'tab-2');
  assert.equal(els.calc.getAttribute('aria-live'), 'polite');
  click(els, 'tab-3');
  assert.equal(els.calc.getAttribute('aria-live'), 'polite');
  click(els, 'tab-1');
  assert.equal(els.calc.getAttribute('aria-live'), null);
  const p2 = await boot('?stage=2');
  assert.equal(p2.els.calc.getAttribute('aria-live'), 'polite');
});

test('"Point recorded" (readout, hidden status, the row\'s "new" tag) is held at least 1.2 s of clock time even when sampled sweeps pile up; the first refresh after that clears it', async () => {
  const { els, app, frames } = await boot('');
  click(els, 'run-btn');                  // the page loads paused: Run
  click(els, 'speed-fast');                                        // 10 sweeps a frame: far more than a refresh needs in a fraction of a second
  frames(30);
  assert.equal(els['record-btn'].disabled, false);
  click(els, 'record-btn');
  const acc0 = app.solid.snapshot().accSweeps;
  const still = (why) => {
    assert.equal(els['measure-status'].textContent, 'Point recorded', why);
    assert.match(els['measure-readout'].textContent, /Point recorded\.$/, why);
    assert.ok(els['points-list'].innerHTML.includes('row-new'), why);
  };
  frames(40);                                                      // 0.67 s
  assert.ok(app.solid.snapshot().accSweeps - acc0 >= 3 * SHARE_REFRESH_SWEEPS, 'several refresh periods of sweeps went by');
  still('at 0.67 s');
  frames(1, 0.5);                                                  // 1.17 s: just under the hold
  still('at 1.17 s');
  frames(1, 0.05);                                                 // 1.22 s
  assert.equal(els['measure-status'].textContent, 'Ready to record');
  assert.ok(!/Point recorded/.test(els['measure-readout'].textContent));
  assert.ok(!els['points-list'].innerHTML.includes('row-new'), 'the "new" tag goes with it');
  assert.equal(app.points.list().length, 1, 'the point itself stays');
});

test('a held confirmation is still cleared at once by a new e or a delete', async () => {
  const a = await boot(READY);
  click(a.els, 'record-btn');
  setU(a.els, 2);
  assert.ok(!/Point recorded/.test(a.els['measure-readout'].textContent));
  assert.ok(!a.els['points-list'].innerHTML.includes('row-new'));
  const b = await boot(READY);
  click(b.els, 'record-btn');
  b.els['points-list'].fire('click', { target: { getAttribute: () => '1', closest() { return this; } } });
  assert.equal(b.els['measure-status'].textContent, 'Ready to record');
  assert.ok(!b.els['points-list'].innerHTML.includes('row-new'));
});

test('Reset is labelled "Reset all sliders" (it resets every slider and choice except the stage, and keeps the points)', async () => {
  const { readFileSync } = await import('node:fs');
  const tpl = readFileSync(new URL('../src/index.template.html', import.meta.url), 'utf8');
  assert.match(tpl, /<button type="button" id="reset" class="btn">Reset all sliders<\/button>/);
  assert.ok(!/Reset to the defaults/.test(tpl));
});

test('at u = 4 Record stays disabled until burn-in plus sampled sweeps are done (188 + 188 = 376), and the bar and its text count to 376', async () => {
  const { els, frames } = await boot('');
  click(els, 'run-btn');                  // the page loads paused: Run
  click(els, 'speed-fast');                                  // 1600 moves a frame: 4 sweeps
  setU(els, 4);
  assert.equal(els['settle-text'].textContent, 'settling 0 of 376');
  assert.equal(els['settle-bar'].max, 376);
  frames(70);                                                // about 280 sweeps
  assert.equal(els['record-btn'].disabled, true);
  assert.match(els['settle-text'].textContent, /^settling \d+ of 376$/);
  frames(40);
  assert.equal(els['record-btn'].disabled, false);
  assert.equal(els['settle-text'].textContent, 'settled');
  const hook = (n) => { window.einsteinSolidTest.settle(2, n, 4); return els['record-btn'].disabled; };
  assert.equal(hook(375), true, '375 sweeps: one short');
  assert.equal(hook(376), false, '376 sweeps: ready');
});
