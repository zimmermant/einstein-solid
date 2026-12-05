import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELDS, fieldSnap, fieldShow } from '../src/fields.js';
import { SCENE_TRACKS } from '../src/scene2.js';
import { createScene3, SCENE3_TRACKS, SCENE3_FRAME } from '../src/scene3.js';
import { createScene1, SCENE1_TRACKS, SCENE1_GRID_N, SCENE1_BINS } from '../src/scene1.js';
import { settleSweeps } from '../src/solid.js';
import { settled, SHARE_SEED } from './share.js';
import { MATERIALS } from '../src/data.js';
import { CHOICES, choiceDefaults } from '../src/choices.js';
import { rmsMiss } from '../src/einstein.js';
import { derive } from '../src/physics.js';
import { DEFAULTS } from '../src/state.js';
import { stubElement, installSvgDocument } from './stub-dom.js';
import { STATES } from './grid.js';

// The browser harness holds its OWN COPY of some source values (viewBox, slider ids and ranges, defaults, what the
// figure tracks). It cannot import them (it is pasted into a page), so a change to the source that is not made in the
// harness would leave the harness checking a figure that no longer exists. This test LOADS the harness file (it only
// defines things; nothing runs against a page) and compares SIM with FIELDS, the template and SCENE_TRACKS.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const harnessSource = readFileSync(join(root, 'tools', 'browser-harness.js'), 'utf8');
const template = readFileSync(join(root, 'src', 'index.template.html'), 'utf8');
const context = { window: {} };
vm.runInNewContext(harnessSource, context, { filename: 'browser-harness.js' });
const H = context.window.H;
const SIM = JSON.parse(JSON.stringify(H.SIM));   // plain data (also strips the other realm's prototypes; functions are dropped: use H.SIM for those)

test('harness: it loads and exposes its API', () => {
  for (const fn of ['install', 'sweep', 'queries', 'sensitivity', 'budget', 'all', 'checkFigure', 'checkPage', 'show']) assert.equal(typeof context.window.H[fn], 'function', fn);
});

test('harness: the viewBox is the template\'s', () => {
  const t = template.match(new RegExp(`<svg id="${SIM.figId}" viewBox="0 0 (\\d+) (\\d+)"`));
  assert.ok(t);
  assert.deepEqual([SIM.viewBox.w, SIM.viewBox.h], [Number(t[1]), Number(t[2])]);
});

test('harness: it names the stage it checks (stage 2 by default), which owns its figure; install takes { stage }, clicks that stage\'s tab when it is not showing, and refuses when that fails; query probes load that stage', () => {
  assert.equal(SIM.stage, '2');
  assert.equal(SIM.figId, `fig-${SIM.stage}`, 'the figure belongs to the stage the harness is configured for');
  assert.ok(template.includes(`<section id="stage-${SIM.stage}"`));
  const install = harnessSource.slice(harnessSource.indexOf('function install('), harnessSource.indexOf('// ---- measuring'));
  assert.match(install, /function install\(opts = \{\}\)/, 'install takes an options object');
  assert.match(install, /opts\.stage === undefined \? DEFAULT_STAGE/, 'and checks the default stage when none is given');
  assert.match(install, /configure\(/, 'it takes the stage\'s configuration');
  assert.match(install, /\.closest\('section'\)/, 'install looks up the figure\'s section');
  assert.match(install, /\.hidden/, 'and checks it is not hidden');
  assert.match(install, /getElementById\(`tab-\$\{SIM\.stage\}`\)/, 'a hidden stage is shown by clicking its own tab');
  assert.match(install, /tab\.click\(\)/);
  assert.match(install, new RegExp('\\?stage=\\$\\{SIM\\.stage\\}'), 'and says how to load the right stage if the click did not show it');
  assert.equal(H.STAGES['2'].stage, '2');
  const load = harnessSource.slice(harnessSource.indexOf('function loadQuery'), harnessSource.indexOf('async function queries'));
  assert.match(load, /SIM\.stage/, 'a query probe\'s iframe is loaded on the stage too');
});

test('harness: every id it looks up exists in the template', () => {
  const ids = [SIM.figId, SIM.controlsId, SIM.calcId, SIM.resetId, ...SIM.sliders.flatMap(s => [`${s.id}-slider`, `${s.id}-readout`])];
  assert.ok(ids.length >= 7, `only ${ids.length} ids in the harness SIM block`);
  for (const id of ids) assert.ok(template.includes(`id="${id}"`), `#${id} is in the harness but not in the template`);
});

test('harness: SIM.sliders is FIELDS, entry for entry (key, id stem, range, step, decimals)', () => {
  assert.deepEqual(SIM.sliders.map(s => s.key), FIELDS.map(f => f.key), 'the sliders must be the fields, in the same order');
  for (const f of FIELDS) {
    const s = SIM.sliders.find(g => g.key === f.key);
    assert.deepEqual([s.id, s.min, s.max, s.step, s.decimals], [f.id, f.min, f.max, f.step, f.decimals], f.key);
    const t = template.match(new RegExp(`<input type="range" id="${s.id}-slider" min="(-?[\\d.]+)" max="(-?[\\d.]+)" step="([\\d.]+)"`));
    assert.ok(t, `no template input #${s.id}-slider`);
    assert.deepEqual([s.min, s.max, s.step], [t[1], t[2], t[3]].map(Number), `${f.key}: harness range vs template`);
  }
});

test('harness: defaults are the table\'s, and the sweep grid has an in-range value list for every input, with both ends', () => {
  assert.deepEqual(SIM.defaults, Object.fromEntries(FIELDS.map(f => [f.key, f.default])));
  assert.deepEqual(Object.keys(SIM.grid).sort(), FIELDS.map(f => f.key).sort(), 'one grid list per input');
  for (const f of FIELDS) {
    const g = SIM.grid[f.key];
    assert.ok(g.length >= 2 && g.includes(f.min) && g.includes(f.max), `${f.key}: the grid should include both ends`);
    for (const v of g) assert.equal(fieldSnap(f, v), v, `${f.key}: grid value ${v} is not on the slider's grid`);
    if (f.snap) assert.ok(g.includes(0) && g.includes(f.snap.jump) && g.includes(-f.snap.jump), `${f.key}: the grid should include 0 and ±jump`);
  }
});

test('harness: every probe expects what the source\'s own snapping gives (a missing key means the default)', () => {
  const asks = SIM.probes.filter(p => p.ask);
  assert.ok(asks.length >= 3, 'too few ask probes');
  for (const p of asks) {
    for (const f of FIELDS) {
      const raw = p.ask[f.key] === undefined ? f.default : p.ask[f.key];
      const want = p.expect[f.key] === undefined ? f.default : p.expect[f.key];
      assert.equal(fieldSnap(f, raw), want, `probe ${JSON.stringify(p.ask)}: ${f.key}`);
    }
  }
  for (const f of FIELDS.filter(g => g.snap)) {      // probes on both sides of the zone's edge
    const at = (v) => asks.find(p => p.ask[f.key] === v);
    assert.ok(at(f.snap.zone) && at(f.snap.zone).expect[f.key] === 0, `${f.key}: a probe at the zone edge ${f.snap.zone} expecting 0`);
    assert.ok(at(f.snap.jump) && at(f.snap.jump).expect[f.key] === f.snap.jump, `${f.key}: a probe at the jump ${f.snap.jump} expecting itself`);
  }
});

test('harness: query probes expect what a link of that query produces, through the real preset parser', async () => {
  const { parsePresets } = await import('../src/presets.js');
  const queries = SIM.probes.filter(p => p.query);
  assert.ok(queries.length >= 2, 'at least a rejected-echo and an adjusted probe');
  for (const p of queries) {
    const { values } = parsePresets(p.query);
    for (const f of FIELDS) {
      const want = p.expect[f.key] === undefined ? f.default : p.expect[f.key];
      assert.equal(values[f.key] === undefined ? f.default : values[f.key], want, `${p.query.slice(0, 40)}: ${f.key}`);
    }
  }
});

// What a track says the painted element should measure in `state`: want(state), or the linear rule. null means absent.
const trackValue = (t, state) => (t.want ? t.want(state) : (t.origin || 0) + state[t.key] * t.pxPerUnit);

test('harness: SIM.tracks is scene2.js SCENE_TRACKS: same elements and measures, same expected value on every state of the grid', () => {
  assert.equal(H.SIM.tracks.length, SCENE_TRACKS.length);
  H.SIM.tracks.forEach((t, i) => {
    const s = SCENE_TRACKS[i];
    assert.deepEqual([t.sel, t.measure], [s.sel, s.measure], `track ${i}`);
    for (const state of STATES) {
      assert.equal(trackValue(t, state), trackValue(s, state), `track ${t.sel} (${t.measure}) at ${JSON.stringify(state)}`);
    }
  });
});

test('harness: every track is complete: a measure, and either a key with pxPerUnit or a want function; a key names a real input', () => {
  for (const t of H.SIM.tracks) {
    assert.ok(['cx', 'cy', 'width', 'height'].includes(t.measure), `${t.sel}: measure ${t.measure}`);
    if (t.want) assert.equal(typeof t.want, 'function');
    else {
      assert.ok(FIELDS.some(f => f.key === t.key), `track ${t.sel} names no input`);
      assert.ok(Number.isFinite(t.pxPerUnit), `track ${t.sel}: pxPerUnit`);
    }
  }
});

test('harness: a track\'s want() returns null (absent) or a finite number on every state, and linear tracks are not silently missing', () => {
  for (const t of H.SIM.tracks) for (const state of STATES) {
    const v = trackValue(t, state);
    assert.ok(v === null || Number.isFinite(v), `${t.sel} at ${JSON.stringify(state)}: ${v}`);
  }
});

test('harness: the minimum text size is 12 px, the minimum figure width 600 px, and the budgets are windows that fit the 740 px column', () => {
  assert.equal(SIM.minTextPx, 12);
  assert.equal(SIM.minFigPx, 600);
  assert.ok(Array.isArray(SIM.viewport) && SIM.viewport.length >= 1);
  for (const v of SIM.viewport) assert.ok(v.width >= 800 && v.height >= 600 && typeof v.note === 'string', JSON.stringify(v));
  assert.ok(SIM.floors.texts >= 4 && SIM.floors.graphics >= 4, 'the non-vacuity floors must be real: at least 4, and no more than your figure always has');
});

test('harness: the readout text it expects (the harness\'s own H.show, not a copy) is what the page prints', () => {
  assert.equal(typeof H.show, 'function');
  for (const f of FIELDS) {
    const s = SIM.sliders.find(g => g.key === f.key);
    for (const v of [f.min, f.max, f.default, 0, -f.step]) assert.equal(H.show(s, v), fieldShow(f, v), `${f.key} ${v}`);
  }
});

test('harness: it offers the page checks and the rule texts name them', () => {
  assert.equal(typeof H.checkPage, 'function');
  assert.match(harnessSource, /THE RULES/);
  for (const word of ['TOP-LEVEL', 'BLIND SPOT', 'tracks', 'floors', 'clearSpot']) assert.ok(harnessSource.includes(word), word);
});

test('harness: the page checks and the planted scale-label fault use only rendered elements, and checkPage is not vacuous', () => {
  assert.match(harnessSource, /const rendered = \(el\) => el\.getClientRects\(\)\.length > 0;/);
  assert.ok(!/querySelector\('\.zl'\)/.test(harnessSource), 'the plant target must not be a bare querySelector(".zl"): the first one may be in a hidden block');
  assert.match(harnessSource, /querySelectorAll\('\.zl'\)\)\.find\(rendered\)/, 'the plant goes into the first rendered .zl');
  assert.match(harnessSource, /querySelectorAll\('\.zl, \.ctl-head'\)\)\.filter\(rendered\)/, 'checkPage groups: rendered only');
  assert.match(harnessSource, /querySelectorAll\('#calc \*, #controls \*'\)\)\.filter\(rendered\)/, 'checkPage 12 px floor: rendered only');
  assert.match(harnessSource, /if \(groups === 0\) out\.push\(/, 'zero rendered groups is a violation');
  assert.match(harnessSource, /out\.groups = groups;/, 'the count is part of the result');
  assert.ok(/<div class="ctl" id="ctl-e" data-stage="1"[^>]*>/.test(template) && SIM.stage !== '1',
    'the premise: with the stage the harness runs on showing, the first slider block (stage 1) is hidden, so the first .zl is not rendered');
});

// ---- stage 3's configuration ----------------------------------------------------------------------------
// A fresh copy of the harness, switched to stage 3 (configure only swaps data in: nothing runs against a page).
function loadStage3() {
  const ctx = { window: {} };
  vm.runInNewContext(harnessSource, ctx, { filename: 'browser-harness.js' });
  ctx.window.H.configure('3');
  return ctx.window.H;
}
const H3 = loadStage3();
const SIM3 = JSON.parse(JSON.stringify(H3.SIM));
const STATES3 = MATERIALS.flatMap(m => ['0', '1'].flatMap(all => (SIM3.grid[`th${m.key}`] || []).map(th => ({ ...Object.fromEntries(FIELDS.map(f => [f.key, f.default])), mat: m.key, all, [`th${m.key}`]: th }))));

test('harness stage 3: configure(\'3\') swaps the stage in, configure of an unknown stage throws, and the default copy stays on stage 2', () => {
  assert.equal(SIM3.stage, '3');
  assert.equal(SIM3.figId, 'fig-3');
  assert.equal(SIM3.figId, `fig-${SIM3.stage}`);
  assert.equal(H.SIM.stage, '2', 'loading the harness never switches stage');
  assert.throws(() => context.window.H.configure('9'), /no configuration for stage 9/);
  assert.equal(H.SIM.stage, '2', 'a failed configure changes nothing');
  assert.deepEqual(Object.keys(H3.STAGES), ['1', '2', '3']);
});

test('harness stage 3: the page parts are the template\'s (figure, viewBox, tab, material buttons, checkbox, readout, shared sliders)', () => {
  const t = template.match(new RegExp(`<svg id="${SIM3.figId}" viewBox="0 0 (\\d+) (\\d+)"`));
  assert.ok(t);
  assert.deepEqual([SIM3.viewBox.w, SIM3.viewBox.h], [Number(t[1]), Number(t[2])]);
  assert.ok(template.includes(`<section id="stage-${SIM3.stage}"`));
  const ids = [SIM3.figId, SIM3.controlsId, SIM3.calcId, SIM3.resetId, `tab-${SIM3.stage}`, SIM.figId, 'tab-2',
    ...MATERIALS.map(m => H3.STAGES['3'].choiceUi.matId(m.key)), H3.STAGES['3'].choiceUi.allId, H3.STAGES['3'].choiceUi.readoutId,
    ...SIM3.sliders.flatMap(s => [`${s.id}-slider`, `${s.id}-readout`])];
  for (const id of ids) assert.ok(template.includes(`id="${id}"`), `#${id} is in the harness but not in the template`);
  assert.ok(template.includes('<input type="checkbox" id="all-check">'), 'the checkbox is a real checkbox');
  assert.deepEqual(SIM3.sliders, SIM.sliders, 'the sliders are the page\'s, whatever the stage');
  assert.deepEqual(SIM3.defaults, SIM.defaults);
  assert.deepEqual(SIM3.choiceDefaults, { mat: choiceDefaults().mat, all: choiceDefaults().all });
  assert.deepEqual(SIM.choiceDefaults, SIM3.choiceDefaults, 'both stages know the choice defaults (reset restores them)');
});

test('harness stage 3: its data copy is data.js (tmax, every temperature in order) and its best theta is the slider\'s best', () => {
  assert.deepEqual(Object.keys(SIM3.materials), MATERIALS.map(m => m.key));
  for (const m of MATERIALS) {
    const c = SIM3.materials[m.key];
    assert.equal(c.tmax, m.tmax, `${m.name}: tmax`);
    assert.equal(c.pressure, m.pressure === true, `${m.name}: the constant-pressure flag (the harness demands the "Measured at constant pressure" line from it)`);
    assert.deepEqual(c.T, m.points.map(p => p[0]), `${m.name}: the data temperatures`);
    let best = 40;
    for (let th = 40; th <= 2000; th += 5) if (rmsMiss(m.points, th) < rmsMiss(m.points, best)) best = th;
    assert.equal(c.best, best, `${m.name}: best theta`);
  }
});

test('harness stage 3: verify takes the constant-pressure line from the material\'s flag (both ways), not from a hard-coded demand', () => {
  assert.match(harnessSource, /const wantPressure = SIM\.materials\[wantMat\]\.pressure === true;/);
  assert.match(harnessSource, /\.test\(fit\) !== wantPressure\) probs\.push\(/);
  assert.ok(MATERIALS.every(m => SIM3.materials[m.key].pressure === (m.pressure === true)));
});

test('harness stage 3: it sweeps every material x both views, each material\'s own theta over a list with 40, 295, its best, 2000 and some between', () => {
  assert.equal(SIM3.vary, 'selected');
  assert.deepEqual(SIM3.combos.map(c => `${c.mat}${c.all}`).sort(), MATERIALS.flatMap(m => ['0', '1'].map(a => `${m.key}${a}`)).sort());
  assert.deepEqual(Object.keys(SIM3.grid).sort(), FIELDS.map(f => f.key).sort(), 'one grid list per input');
  for (const f of FIELDS) for (const v of SIM3.grid[f.key]) assert.equal(fieldSnap(f, v), v, `${f.key}: ${v} is not on the slider\'s grid`);
  assert.deepEqual([SIM3.grid.e, SIM3.grid.t], [[1], [1]], 'the stage 1 and 2 sliders are not swept here');
  for (const m of MATERIALS) {
    const g = SIM3.grid[`th${m.key}`];
    for (const v of [40, 295, SIM3.materials[m.key].best, 2000]) assert.ok(g.includes(v), `${m.name}: the list lacks ${v}`);
    assert.ok(g.length >= 7, `${m.name}: only ${g.length} values`);
    assert.deepEqual(g, [...g].sort((a, b) => a - b));
  }
});

test('harness stage 3: every ask probe expects the source\'s own snapping; choices are listed values; query probes expect what the preset parser makes of the link', async () => {
  const { parsePresets } = await import('../src/presets.js');
  const asks = SIM3.probes.filter(p => p.ask), queries = SIM3.probes.filter(p => p.query);
  assert.ok(asks.length >= 3 && queries.length >= 4);
  for (const p of asks) {
    for (const f of FIELDS) {
      const raw = p.ask[f.key] === undefined ? f.default : p.ask[f.key];
      const want = p.expect[f.key] === undefined ? f.default : p.expect[f.key];
      assert.equal(fieldSnap(f, raw), want, `probe ${JSON.stringify(p.ask)}: ${f.key}`);
    }
    for (const c of CHOICES.filter(x => ['mat', 'all'].includes(x.key))) {
      for (const o of [p.ask, p.expect]) assert.ok(o[c.key] === undefined || c.values.includes(o[c.key]), `${c.key}: ${o[c.key]}`);
    }
  }
  assert.ok(asks.some(p => p.ask.all === '1' && ['thd', 'tha', 'thc', 'thp'].every(k => p.ask[k] !== undefined && p.ask[k] !== 500)), 'a probe gives every material its own theta in the all view');
  for (const p of queries) {
    const { values } = parsePresets(p.query);
    for (const f of FIELDS) assert.equal(values[f.key] === undefined ? f.default : values[f.key], p.expect[f.key] === undefined ? f.default : p.expect[f.key], `${p.query}: ${f.key}`);
    for (const k of ['mat', 'all']) assert.equal(values[k] === undefined ? choiceDefaults()[k] : values[k], p.expect[k] === undefined ? choiceDefaults()[k] : p.expect[k], `${p.query}: ${k}`);
    assert.ok(p.query.includes('stage=3'), 'the probe loads stage 3');
  }
  assert.ok(queries.some(p => p.query.includes('mat=d')), 'diamond (the longest source line) is probed');
});

test('harness stage 3: SIM.tracks is scene3.js SCENE3_TRACKS: same selectors and measures, same expected value on every state (including those that draw nothing)', () => {
  assert.equal(H3.SIM.tracks.length, SCENE3_TRACKS.length);
  let absent = 0, present = 0;
  H3.SIM.tracks.forEach((t, i) => {
    const s = SCENE3_TRACKS[i];
    assert.equal(t.measure, s.measure, `track ${i}`);
    for (const state of STATES3) {
      assert.equal(t.sel(state), s.sel(state), `track ${i} selector at ${state.mat} ${state.all}`);
      const a = t.want(state), b = s.want(state);
      assert.ok(a === b || Math.abs(a - b) < 1e-9, `track ${i} at ${JSON.stringify(state)}: harness ${a}, source ${b}`);
      if (a === null) absent++; else present++;
    }
  });
  assert.ok(absent > 0 && present > 0, `the states must cover both an absent and a present marker (absent ${absent}, present ${present})`);
});

test('harness stage 3: the floors are real but never more than the figure always draws, and the clear spot is empty in the default state', () => {
  installSvgDocument();
  const cls = (n) => (n.attrs.class || '').split(/\s+/);
  let minTexts = Infinity, minG = Infinity;
  for (const m of MATERIALS) for (const all of ['0', '1']) for (const pairs of [[], [{ kT: 1, C: 0.9 }]]) {
    const svg = stubElement('svg');
    const s = { ...DEFAULTS, stage: '3', mat: m.key, all };
    createScene3(svg).render(s, derive(s), pairs);
    minTexts = Math.min(minTexts, svg.children.filter(n => n.tag === 'text' && cls(n).includes('t')).length);
    minG = Math.min(minG, svg.children.filter(n => n.tag === 'g' && cls(n).includes('g')).length);
  }
  assert.ok(SIM3.floors.texts >= 4 && SIM3.floors.graphics >= 4);
  assert.ok(SIM3.floors.texts <= minTexts && SIM3.floors.texts >= minTexts - 8, `texts floor ${SIM3.floors.texts}, the figure always has at least ${minTexts}`);
  assert.ok(SIM3.floors.graphics <= minG && SIM3.floors.graphics >= minG - 2, `graphics floor ${SIM3.floors.graphics}, the figure always has at least ${minG}`);
  const spot = SIM3.clearSpot, f = SCENE3_FRAME;
  assert.ok(spot.x < f.x - 60 && spot.y > f.y + f.h + 40 && spot.x >= 0 && spot.y < SIM3.viewBox.h, 'bottom left, outside the frame and its tick labels');
  const svg = stubElement('svg');
  const s = { ...DEFAULTS, stage: '3' };
  createScene3(svg).render(s, derive(s), []);
  for (const n of svg.children.filter(x => x.tag === 'text')) {
    assert.ok(!(Math.abs(Number(n.attrs.x) - spot.x) < 60 && Math.abs(Number(n.attrs.y) - spot.y) < 25), `text "${n.textContent}" near the clear spot`);
  }
});


// ---- stage 1's configuration ----------------------------------------------------------------------------
function loadStage1() {
  const ctx = { window: {} };
  vm.runInNewContext(harnessSource, ctx, { filename: 'browser-harness.js' });
  ctx.window.H.configure('1');
  return ctx.window.H;
}
const H1 = loadStage1();
const SIM1 = JSON.parse(JSON.stringify(H1.SIM));
const appSource = readFileSync(join(root, 'src', 'app.js'), 'utf8');

test('harness stage 1: configure(\'1\') swaps the stage in; the figure, viewBox, tab and every id of the stage\'s own controls are the template\'s', () => {
  assert.equal(SIM1.stage, '1');
  assert.equal(SIM1.figId, 'fig-1');
  const t = template.match(new RegExp(`<svg id="${SIM1.figId}" viewBox="0 0 (\\d+) (\\d+)"`));
  assert.ok(t);
  assert.deepEqual([SIM1.viewBox.w, SIM1.viewBox.h], [Number(t[1]), Number(t[2])]);
  const ui = SIM1.shareUi;
  const ids = [ui.recordId, ui.runId, ui.restartId, ui.listId, ui.readoutId, ui.barId, ui.scaleIds.linear, ui.scaleIds.log, 'tab-1', ...SIM1.sliders.flatMap(s => [`${s.id}-slider`, `${s.id}-readout`])];
  for (const id of ids) assert.ok(template.includes(`id="${id}"`), `#${id} is in the harness but not in the template`);
  assert.ok(appSource.includes(ui.hook), `the page exposes window.${ui.hook}`);
  assert.deepEqual(SIM1.sliders, SIM.sliders);
  assert.deepEqual(SIM1.defaults, SIM.defaults);
});

test('harness stage 1: the states are solid states on the real slider grid, with both scales, 0, 1 and 5 recorded points, u = 0.05, 1 and 4, and one unsettled state', () => {
  assert.equal(SIM1.vary, 'solid');
  const sts = SIM1.solidStates;
  assert.ok(sts.length >= 12, `${sts.length} states`);
  const e = FIELDS.find(f => f.key === 'e');
  for (const st of sts) {
    assert.equal(fieldSnap(e, st.u), st.u, `u = ${st.u} is on the slider's grid`);
    assert.ok(['linear', 'log'].includes(st.scale));
    assert.ok(Number.isInteger(st.sweeps) && st.sweeps >= 0 && st.sweeps <= 2000);
    assert.ok([0, 1, 5].includes(st.points));
    assert.equal(st.ready, st.sweeps >= 2 * settleSweeps(st.u), 'ready is what burn-in plus sampled sweeps at this u give (the harness holds its own copy of the rule)');
    if (st.sweeps > 0) assert.ok(st.ready, `u = ${st.u}: a settled state must be ready (400 sweeps cover u = 4, which needs 376)`);
  }
  for (const u of [0.05, 1, 4]) for (const scale of ['linear', 'log']) assert.ok(sts.some(x => x.u === u && x.scale === scale && x.sweeps >= 376), `u = ${u}, ${scale}, settled`);
  for (const n of [0, 1, 5]) assert.ok(sts.some(x => x.points === n && x.sweeps >= 376), `${n} points`);
  assert.ok(sts.some(x => x.sweeps === 0), 'an unsettled state');
  assert.deepEqual(SIM1.pointUs, [0.5, 1, 1.5, 2, 3], 'where the harness records its points (through the real Record button)');
  for (const u of SIM1.pointUs) assert.equal(fieldSnap(e, u), u);
  assert.equal(SIM1.expectedCombosNote, undefined);
});

test('harness stage 1: the probes are queries the real preset parser reads (seed, sweeps, e, scale), all stage 1', async () => {
  const { parsePresets } = await import('../src/presets.js');
  const qs = SIM1.probes.filter(p => p.query);
  assert.ok(qs.length >= 3);
  for (const p of qs) {
    const { values, test: t } = parsePresets(p.query);
    assert.equal(values.e === undefined ? 1 : values.e, p.expect.e === undefined ? 1 : p.expect.e, p.query);
    assert.ok(t.seed !== null && t.sweeps !== null, `${p.query}: seed and sweeps`);
  }
  assert.ok(qs.some(p => p.query.includes('e=0.05')) && qs.some(p => p.query.includes('e=4')) && qs.some(p => p.query.includes('sweeps=0')));
});

test('harness stage 1: SIM.tracks is scene1.js SCENE1_TRACKS (same selectors, measures and expected values), and the shareFloors are the figure\'s own counts', () => {
  assert.equal(H1.SIM.tracks.length, SCENE1_TRACKS.length);
  H1.SIM.tracks.forEach((t, i) => {
    const s = SCENE1_TRACKS[i];
    assert.deepEqual([t.sel, t.measure], [s.sel, s.measure], `track ${i}`);
    for (const e of [0.05, 1, 4]) for (const ready of [true, false]) {
      const a = t.want({ e, ready }), b = s.want({ e, ready });
      assert.ok(a === b || Math.abs(a - b) < 1e-9, `track ${i} at u = ${e} ready = ${ready}: harness ${a}, source ${b}`);
    }
  });
  installSvgDocument();
  const svg = stubElement('svg');
  const snap = settled(SHARE_SEED, 70, 1);
  const st = { ...DEFAULTS, stage: '1' };
  createScene1(svg).render(st, derive(st, { snapshot: snap, points: [] }), snap);
  const cls = (n) => (n.attrs.class || '').split(/\s+/);
  const grid = svg.children.find(n => cls(n).includes('grid'));
  const hist = svg.children.find(n => cls(n).includes('hist'));
  assert.deepEqual(SIM1.shareFloors, { gridRects: grid.children.length, bars: hist.children.filter(n => n.tag === 'rect').length, dots: hist.children.filter(n => n.tag === 'circle').length });
  assert.equal(SIM1.shareFloors.gridRects, SCENE1_GRID_N * SCENE1_GRID_N);
  assert.equal(SIM1.shareFloors.bars, SCENE1_BINS);
});

test('harness stage 1: the floors are real but never more than the figure always draws; the clear spot is empty', () => {
  installSvgDocument();
  const cls = (n) => (n.attrs.class || '').split(/\s+/);
  let minTexts = Infinity, minG = Infinity;
  for (const u of [0.05, 1, 4]) for (const sweeps of [0, 400]) for (const scale of ['linear', 'log']) for (const points of [[], [{ u: 1, kT: 1.4 }]]) {
    const svg = stubElement('svg');
    const snap = settled(SHARE_SEED, sweeps, u);
    const st = { ...DEFAULTS, stage: '1', e: u, scale };
    createScene1(svg).render(st, derive(st, { snapshot: snap, points }), snap);
    minTexts = Math.min(minTexts, svg.children.filter(n => n.tag === 'text' && cls(n).includes('t')).length);
    minG = Math.min(minG, svg.children.filter(n => n.tag === 'g' && cls(n).includes('g')).length);
  }
  assert.ok(SIM1.floors.texts >= 4 && SIM1.floors.graphics >= 4);
  assert.ok(SIM1.floors.texts <= minTexts && SIM1.floors.texts >= minTexts - 10, `texts floor ${SIM1.floors.texts}, the figure always has at least ${minTexts}`);
  assert.ok(SIM1.floors.graphics <= minG && SIM1.floors.graphics >= minG - 4, `graphics floor ${SIM1.floors.graphics}, the figure always has at least ${minG}`);
  const spot = SIM1.clearSpot;
  const svg = stubElement('svg');
  const snap = settled(SHARE_SEED, 0, 1);
  const st = { ...DEFAULTS, stage: '1' };
  createScene1(svg).render(st, derive(st, { snapshot: snap, points: [] }), snap);
  for (const n of svg.children.filter(x => x.tag === 'text')) {
    assert.ok(!(Math.abs(Number(n.attrs.x) - spot.x) < 80 && Math.abs(Number(n.attrs.y) - spot.y) < 25), `text "${n.textContent}" near the clear spot`);
  }
  for (const g of svg.children.filter(x => x.tag === 'g' && cls(x).includes('grid'))) assert.ok(Number(g.children[399].attrs.y) + 20 < spot.y - 30);
});

test('harness: stages 2 and 3 can be run with the student\'s recorded points (H.all({ stage, points: n })), recorded through the real stage 1 Record button', () => {
  assert.match(harnessSource, /async function seedPoints|function seedPoints/);
  assert.match(harnessSource, /opts\.points/);
  assert.equal(typeof context.window.H.seedPoints, 'function');
  const all = harnessSource.slice(harnessSource.indexOf('function all('), harnessSource.indexOf('window.H = {'));
  assert.match(all, /seedPoints\(/);
  assert.match(harnessSource, /tab-1/, 'it goes to stage 1 to record');
  assert.match(harnessSource, /recordId/);
});

test('harness stage 1: stage 2 and stage 3 keep their configuration (not weakened by the new stage)', () => {
  assert.equal(H.STAGES['2'].stage, '2');
  assert.ok(H.STAGES['2'].floors.texts >= 12 && H.STAGES['2'].floors.graphics >= 8);
  assert.ok(H.STAGES['3'].floors.texts >= 14 && H.STAGES['3'].floors.graphics >= 5);
  assert.equal(H.STAGES['2'].vary, 'all');
  assert.equal(H.STAGES['3'].vary, 'selected');
  assert.equal(SIM.stage, '2', 'the default copy stays on stage 2');
});

test('harness: the controls row may never cover the figure, in any state of any stage, in every budget, and the pass is its own condition (not inside budget.ok, which is false at 800 wide)', () => {
  assert.match(harnessSource, /function overlapOf\(c\)/);
  assert.match(harnessSource, /overlapOk: sideOverlap === 0/, 'budgetOf reports it on its own');
  assert.match(harnessSource, /const covered = overlapOf\(c\);\s*\/\/[^\n]*\n\s*if \(covered !== 0\) probs\.push\(/, 'every state of the sweep checks it (verify)');
  assert.match(harnessSource, /overlapOk: budget\(\)\.overlapOk/, 'H.all reports it at the top level');
  assert.match(harnessSource, /else if \(!b\.overlapOk\) violations\.push\(/, 'the query probes check it too');
  assert.match(harnessSource, /overlapOk true at EVERY size/, 'and the header says it is a pass condition at every viewport');
  assert.ok(SIM.viewport.some(v => v.width === 800), 'the narrow budget (where stage 1 used to be covered) is listed');
});
