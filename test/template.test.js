import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELDS, UNIT_JOIN, fieldShow } from '../src/fields.js';
import { parsePresets } from '../src/presets.js';
import { NEEDS_MARK } from './snap.js';
import { CHOICES, choiceDefaults, STAGE_NAMES } from '../src/choices.js';
import { tabsView, tabsBlockShown, TABS_CALC_TITLE, TABS_CHOICE_BLOCKS } from '../src/tabs.js';
import { MATERIALS } from '../src/data.js';

// The template and the stylesheet are text, so their conventions are pinned as text. The markup of the sliders is
// written by hand (it is the part you lay out); these tests make sure every entry of FIELDS has all its parts.
const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const html = readFileSync(join(src, 'index.template.html'), 'utf8');
const css = readFileSync(join(src, 'styles.css'), 'utf8');
const count = (s, re) => (s.match(re) || []).length;
// What the template writes between a number and its unit: &nbsp;, or nothing for a unit in UNIT_JOIN ("40°").
const sepHtml = (unit) => (Object.hasOwn(UNIT_JOIN, unit) ? UNIT_JOIN[unit] : '&nbsp;');

test('the template has each inline marker exactly once', () => {
  assert.equal(count(html, /<!--INLINE_CSS-->/g), 1);
  assert.equal(count(html, /<!--INLINE_JS-->/g), 1);
});

test('every id app.js looks up literally exists in the template', () => {
  const app = readFileSync(join(src, 'app.js'), 'utf8');
  const ids = [...app.matchAll(/getElementById\('([\w-]+)'\)/g)].map(m => m[1]);
  assert.ok(ids.length >= 4, `only ${ids.length} ids found in app.js`);
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), `#${id} is missing from the template`);
});

test('every FIELDS entry has its slider with the table\'s range and default, a labelled readout, and a unit after it', () => {
  for (const f of FIELDS) {
    const slider = html.match(new RegExp(`<input type="range" id="${f.id}-slider" min="([^"]*)" max="([^"]*)" step="([^"]*)" value="([^"]*)"`));
    assert.ok(slider, `${f.key}: no <input type="range" id="${f.id}-slider" min max step value> in the template`);
    assert.deepEqual(slider.slice(1).map(Number), [f.min, f.max, f.step, f.default], `${f.key}: the template's range differs from FIELDS`);
    assert.ok(html.includes(`<label for="${f.id}-slider"><b>${f.label}</b></label> ${f.symbol} = <b id="${f.id}-readout" class="readout">${fieldShow(f, f.default)}</b>${sepHtml(f.unit)}${f.unit}`),
      `${f.key}: the heading line must read <label for="${f.id}-slider"><b>${f.label}</b></label> ${f.symbol} = <b id="${f.id}-readout" class="readout">${fieldShow(f, f.default)}</b>${sepHtml(f.unit)}${f.unit}`);
  }
});

test('every FIELDS entry\'s scale labels show its two ends with the unit', () => {
  for (const f of FIELDS) {
    for (const end of [f.min, f.max]) {
      const shown = (end > 0 && f.snap ? '+' : '') + fieldShow(f, end);
      assert.ok(html.includes(`<span>${shown}${sepHtml(f.unit)}${f.unit}`), `${f.key}: no scale label "${shown}${sepHtml(f.unit)}${f.unit}"`);
    }
  }
});

test('the marked zero: a tick and a lit label for each field with snap, and for no other', () => {
  const snapFields = FIELDS.filter(f => f.snap);
  assert.equal(count(html, /<i class="zt"><\/i>/g), snapFields.length, 'one zero tick per snap field');
  assert.equal(count(html, /class="zero-label"/g), snapFields.length, 'one zero label per snap field');
  for (const f of snapFields) {
    assert.ok(html.includes(`id="${f.id}-zero" class="zero-label"`), `${f.key}: no #${f.id}-zero label`);
    const block = html.slice(html.indexOf(`id="${f.id}-slider"`) - 400, html.indexOf(`id="${f.id}-slider"`) + 600);
    assert.ok(block.includes('<i class="zt"></i>'), `${f.key}: the zero tick is not in the same block as its slider`);
  }
  for (const f of FIELDS.filter(g => !g.snap)) {
    assert.ok(!html.includes(`id="${f.id}-zero"`), `${f.key} has no snap, so it has no zero label`);
  }
});

test('every field with mark has its label at the marked value\'s place on the scale, with the value and unit, and no other field has one', NEEDS_MARK, () => {
  const marked = FIELDS.filter(f => f.mark);
  assert.equal(count(html, /class="mark-label"/g), marked.length, 'one mark label per mark field');
  for (const f of marked) {
    const m = html.match(new RegExp(`<span id="${f.id}-mark" class="mark-label" style="left:([\\d.]+)%">([^<]*)</span>`));
    assert.ok(m, `${f.key}: no <span id="${f.id}-mark" class="mark-label" style="left:P%">...</span>`);
    const pct = 100 * (f.mark.value - f.min) / (f.max - f.min);
    assert.ok(Math.abs(Number(m[1]) - pct) < 0.01, `${f.key}: the mark sits at ${m[1]}% but ${f.mark.value} is at ${pct.toFixed(2)}% of the scale`);
    assert.equal(m[2], `${fieldShow(f, f.mark.value)}${sepHtml(f.unit)}${f.unit} (${f.mark.label})`, `${f.key}: the mark's text`);
  }
  for (const f of FIELDS.filter(g => !g.mark)) assert.ok(!html.includes(`id="${f.id}-mark"`), `${f.key} has no mark`);
});

test('the stage 2 figure has a viewBox and a label; the calculation panel is a polite live region; the title matches the heading', () => {
  assert.match(html, /<svg id="fig-2" viewBox="0 0 960 600" role="img" aria-label="[^"]{40,}"/);
  assert.match(html, /<div id="calc" aria-live="polite">/);
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  assert.equal(html.match(/<h1>([^<]*)<\/h1>/)[1], title, '<title> and <h1> differ');
});

test('the example link is a valid preset: every value is on the grid, nothing is adjusted or ignored', () => {
  const m = html.match(/<a id="example-link"[^>]*href="\?([^"]*)"/);
  assert.ok(m, 'no <a id="example-link" href="?...">');
  const p = parsePresets('?' + m[1].replace(/&amp;/g, '&'));
  assert.deepEqual(p.adjusted, []);
  assert.deepEqual(p.ignored, []);
  assert.ok(Object.keys(p.values).length >= 1, 'the link sets nothing');
});

test('the page is one 740 px centred column, side by side from 700 px', () => {
  assert.match(css, /\.page \{ max-width: 740px; margin: 0 auto; \}/);
  assert.match(css, /\.fig-col \{ max-width: 740px;/);
  assert.match(css, /@media \(min-width: 700px\)/);
});

test('every interactive element visibly responds: hover, active and focus-visible rules exist', () => {
  for (const sel of ['.btn', '.more']) {
    for (const state of [':hover', ':active', ':focus-visible']) {
      assert.ok(css.includes(`${sel}${state} {`), `${sel}${state} has no rule`);
    }
  }
  for (const state of [':hover', ':active', ':focus-visible']) {
    assert.ok(css.includes(`input[type=range]${state}::-webkit-slider-thumb`), `slider thumb ${state}`);
    assert.ok(css.includes(`input[type=range]${state}::-moz-range-thumb`), `slider thumb ${state} (Firefox)`);
  }
  assert.ok(css.includes('.zero-label.on'), 'the zero label lights up');
  assert.ok(css.includes('.mark-label.on'), 'the mark label lights up');
});

test('a subscript in the calculation or the controls keeps the 12 px floor (the browser default is 83% of the parent)', () => {
  assert.match(css, /#calc sub, #controls sub \{ font-size: 12px;/);
});

const DEF = { ...choiceDefaults() };

test('three stage sections with one figure each; the template starts on the default stage; one shared controls and calc', () => {
  for (const n of [1, 2, 3]) {
    const m = html.match(new RegExp(`<section id="stage-${n}" class="stage"( hidden)?[^>]*>\\s*<svg id="fig-${n}" viewBox="0 0 960 600"[^>]*></svg>`));
    assert.ok(m, `stage ${n}: section with its svg`);
    assert.equal(Boolean(m[1]), !tabsView(DEF).sections[String(n)], `stage ${n} hidden exactly when it is not the default stage`);
    assert.match(m[0], new RegExp(`role="tabpanel" aria-labelledby="tab-${n}"`), `stage ${n}: a tab panel labelled by its tab`);
  }
  assert.equal(count(html, /id="controls"/g), 1);
  assert.equal(count(html, /id="calc"/g), 1);
  assert.match(html, /<p id="stage-2-readout"[^>]*><\/p>/);
  assert.ok(!/id="stage-2-readout"[^>]*aria-live/.test(html), 'the readout is not a live region');
  const note = /<p class="note">([^<]*[Zz]ero-point[^<]*)<\/p>/.exec(html);
  assert.ok(note, 'the zero-point note');
  assert.equal((note[1].match(/[.!?](\s|$)/g) || []).length, 1, 'ONE sentence');
  assert.ok(note[1].length < 140, `short (${note[1].length} characters)`);
  assert.match(note[1], /[Zz]ero-point energy \(half of ε\) is left out/, 'fact one: the zero-point energy, half of ε, is left out');
  assert.match(note[1], /quantized curve sits half of ε below the classical line at high T/, 'fact two: why the curve sits half of ε below the classical line at high T');
});

test('each slider block has its stage and material from FIELDS and is hidden unless the default state shows it', () => {
  for (const f of FIELDS) {
    const at = html.indexOf(`id="${f.id}-slider"`);
    const head = html.slice(html.lastIndexOf('<div class="ctl"', at), html.indexOf('>', html.lastIndexOf('<div class="ctl"', at)) + 1);
    const shown = tabsBlockShown(f, DEF);
    assert.equal(head, `<div class="ctl" id="ctl-${f.id}" data-stage="${f.stage}"${f.mat ? ` data-mat="${f.mat}"` : ''}${shown ? '' : ' hidden'}>`, f.key);
  }
  assert.equal(FIELDS.filter(f => f.symbol === 'θ').length, 4);
  assert.ok(FIELDS.some(f => f.label === 'Einstein temperature (diamond)'));
});

test('the tabs: a tablist right under the heading, three tab buttons with ids, controls, one selected and tabbable, and the stage names', () => {
  assert.match(html, /<\/h1>\s*<div class="tabs" role="tablist"[^>]*>/, 'the tablist sits directly under the h1');
  const subs = ['measure temperature', 'levels and kT', 'fit the data'];
  for (const n of ['1', '2', '3']) {
    const sel = n === DEF.stage;
    const m = html.match(new RegExp(`<button type="button" role="tab" id="tab-${n}" class="tab" aria-selected="(true|false)" aria-controls="stage-${n}" tabindex="(0|-1)">([^<]*)<span class="tab-sub" id="tab-${n}-sub">([^<]*)</span></button>`));
    assert.ok(m, `tab ${n}`);
    assert.equal(m[1], String(sel), `tab ${n} aria-selected`);
    assert.equal(m[2], sel ? '0' : '-1', `tab ${n} tabindex`);
    assert.equal(m[3], `${n}. ${STAGE_NAMES[n]}`, `tab ${n} label`);
    assert.equal(m[4], subs[Number(n) - 1], `tab ${n} sub line`);
  }
  assert.equal(count(html, /role="tab"/g), 3);
});

test('the heading of the calculation and the example link match the default stage', () => {
  assert.match(html, new RegExp(`<h2 id="calc-title">${TABS_CALC_TITLE[DEF.stage]}</h2>`));
  assert.ok(/<a id="example-link"[^>]*href="\?stage=2&amp;t=0.3"[^>]*>/.test(html));
  assert.ok(/<a id="example-link"[^>]*\bhidden\b[^>]*>/.test(html) === !tabsView(DEF).example, 'hidden exactly when the default stage has no example');
});

test('the tabs look interactive: every tab has hover, active and focus-visible rules, and the selected one differs', () => {
  for (const state of [':hover', ':active', ':focus-visible']) assert.ok(css.includes(`.tab${state} {`), `.tab${state} has no rule`);
  assert.ok(css.includes('.tab[aria-selected=true] {'), 'the selected tab is styled');
  assert.ok(css.includes('.tab[aria-selected=true]:hover {'), 'and still responds to hover');
  assert.ok(css.includes('.more[hidden] { display: none; }'), 'a hidden example link really is hidden');
});

test('the choices used by the template exist', () => {
  assert.deepEqual(CHOICES.map(c => c.key).slice(0, 2), ['stage', 'mat']);
});

// ---- stage 3's markup -------------------------------------------------------------------------------
test('stage 3: the figure has a real label, and under it the fit readout, a polite live region that is not yet filled', () => {
  const m = html.match(/<svg id="fig-3" viewBox="0 0 960 600" role="img" aria-label="([^"]*)"><\/svg>/);
  assert.ok(m, 'fig-3 with its label');
  assert.ok(m[1].length >= 60 && !/not built yet/.test(m[1]), m[1]);
  assert.match(html, /<div id="fit-readout" class="fit-readout" aria-live="polite"><\/div>/);
  const stage3 = html.slice(html.indexOf('<section id="stage-3"'), html.indexOf('</section>', html.indexOf('<section id="stage-3"')));
  assert.ok(stage3.indexOf('id="fig-3"') < stage3.indexOf('id="fit-readout"'), 'the readout is under the figure');
});

test('stage 3 controls: a Material group of four buttons (name, swatch, aria-pressed), and a real checkbox, in #controls, hidden by default', () => {
  const controls = html.slice(html.indexOf('<section id="controls"'), html.indexOf('</section>', html.indexOf('<section id="controls"')));
  for (const b of TABS_CHOICE_BLOCKS) {
    const head = controls.match(new RegExp(`<div class="[^"]*" id="${b.id}" data-stage="${b.stage}"( hidden)?>`));
    assert.ok(head, `${b.id}: a block with its data-stage`);
    assert.equal(Boolean(head[1]), !tabsBlockShown(b, DEF), `${b.id} hidden exactly when the default stage does not show it`);
  }
  assert.match(controls, /<div class="mat-group" role="group" aria-label="Material">/);
  const buttons = [...controls.matchAll(/<button type="button" id="mat-(\w)" class="mat-btn" aria-pressed="(true|false)">(<svg[\s\S]*?<\/svg>)([^<]*)<\/button>/g)];
  assert.deepEqual(buttons.map(b => b[1]), MATERIALS.map(m => m.key), 'one button per material, in order');
  for (const [i, b] of buttons.entries()) {
    assert.equal(b[2], String(MATERIALS[i].key === DEF.mat), `${b[1]} aria-pressed at the default`);
    assert.equal(b[4], MATERIALS[i].name, 'the button shows the material\'s name');
    assert.ok(b[3].includes('aria-hidden="true"') && b[3].includes(`mat-${b[1]}`), 'a decorative swatch in the material\'s class');
  }
  assert.match(controls, /<label class="all-row" for="all-check"><input type="checkbox" id="all-check"> Plot all against T\/θ<\/label>/);
  assert.ok(controls.indexOf('id="ctl-mat"') < controls.indexOf('id="ctl-thd"'), 'the choices come before the sliders');
});

test('stage 3 look: material buttons and the checkbox respond to hover, active, focus-visible and pressed; the readout shows good', () => {
  for (const state of [':hover', ':active', ':focus-visible']) assert.ok(css.includes(`.mat-btn${state} {`), `.mat-btn${state}`);
  assert.ok(css.includes('.mat-btn[aria-pressed=true] {') && css.includes('.mat-btn[aria-pressed=true]:hover {') && css.includes('.mat-btn[aria-pressed=true]:active {'), 'pressed, and still responding');
  for (const state of [':hover', ':active']) assert.ok(css.includes(`.all-row${state} {`), `.all-row${state}`);
  assert.ok(css.includes('.all-row input:focus-visible {') && css.includes('.all-row input:checked'), 'the checkbox focus and checked look');
  assert.ok(css.includes('.fit-readout.good {'), 'a good fit looks different (the words say it too)');
  assert.match(css, /\.fit-readout \{[^}]*min-height:/, 'the readout reserves its height');
  // four lines at 14 px x 1.35 line height (the miss, the model's limit, the source, constant pressure) plus its padding, and stage 2's readout three lines at 15 px x 1.3
  const fitMin = Number(/\.fit-readout \{[^}]*min-height: ([\d.]+)em/.exec(css)[1]), padEm = 6 / 14;
  assert.ok(fitMin >= 4 * 1.35 + padEm, `the fit readout reserves ${fitMin}em, under four lines`);
  assert.ok(Number(/#stage-2-readout \{ min-height: ([\d.]+)em/.exec(css)[1]) >= 3 * 1.3, 'stage 2\'s readout reserves its three lines');
  assert.match(css, /\.fit-readout \{[^}]*white-space: pre-line;/, 'its lines break where the text says');
});

test('every material has its colour in the stylesheet, the same as data.js, for markers, legend swatches and the button swatch', () => {
  for (const m of MATERIALS) {
    const rule = css.match(new RegExp(`\\.plot \\.marker\\.mat-${m.key}, \\.legend \\.marker\\.mat-${m.key}, \\.mat-btn \\.mat-${m.key} \\{([^}]*)\\}`));
    assert.ok(rule, `${m.name}: no colour rule`);
    assert.ok(rule[1].includes(`fill: ${m.color}`) && rule[1].includes(`stroke: ${m.color}`), `${m.name}: ${rule[1]} vs ${m.color}`);
  }
  assert.match(css, /\.plot \.marker\.ring, \.legend \.marker\.ring \{[^}]*fill: none;/);
});

// ---- stage 1's markup and look ---------------------------------------------------------------------
test('stage 1: the figure has a real label with no digits (a number in aria text needs a unit), and under it the readout (not a live region) and a visually hidden status element (the one live region)', () => {
  const m = html.match(/<svg id="fig-1" viewBox="0 0 960 600" role="img" aria-label="([^"]*)"><\/svg>/);
  assert.ok(m, 'fig-1 with its label');
  assert.ok(m[1].length >= 120 && !/not built yet/.test(m[1]), m[1]);
  for (const word of ['atoms', 'histogram', 'temperature']) assert.ok(m[1].includes(word), `the label names the ${word}`);
  assert.ok(!/\d/.test(m[1]), 'no bare number in the label');
  assert.match(html, /<p id="measure-readout" class="readout-line"><\/p>/, 'no aria-live on the readout: the frames never talk to a screen reader');
  assert.match(html, /<span id="measure-status" class="sr-only" role="status"><\/span>/, 'the status element: written only when ready changes and on Record');
  assert.match(css, /\.sr-only \{[^}]*position: absolute;[^}]*top: 0;[^}]*left: 0;[^}]*width: 1px;[^}]*height: 1px;[^}]*overflow: hidden;[^}]*clip: rect\(0 0 0 0\);/, 'visually hidden');
  const stage1 = html.slice(html.indexOf('<section id="stage-1"'), html.indexOf('</section>', html.indexOf('<section id="stage-1"')));
  assert.ok(stage1.indexOf('id="fig-1"') < stage1.indexOf('id="measure-readout"'), 'the readout is under the figure');
});

test('stage 1 controls: Run/Pause and restart, the speed and scale groups, Record with its progress, the list; all in #controls, shown by default, each group labelled', () => {
  const controls = html.slice(html.indexOf('<section id="controls"'), html.indexOf('</section>', html.indexOf('<section id="controls"')));
  for (const b of TABS_CHOICE_BLOCKS.filter(x => x.stage === '1')) {
    const head = controls.match(new RegExp(`<div class="ctl" id="${b.id}" data-stage="${b.stage}"( hidden)?>`));
    assert.ok(head, `${b.id}: a block with its data-stage`);
    assert.equal(Boolean(head[1]), !tabsBlockShown(b, DEF), `${b.id} hidden exactly when the default stage does not show it`);
  }
  assert.deepEqual(TABS_CHOICE_BLOCKS.filter(x => x.stage === '1').map(x => x.id), ['ctl-run', 'ctl-opts', 'ctl-record']);
  assert.match(controls, /<button type="button" id="run-btn" class="sbtn runbtn" data-paused="true">▶ Run<\/button>/, 'an action button: a glyph and the word, no aria-pressed');
  assert.ok(!/id="run-btn"[^>]*aria-pressed/.test(controls));
  assert.match(controls, /<button type="button" id="restart-btn" class="sbtn">Restart with equal shares<\/button>/);
  assert.match(controls, /<div class="opt-group" role="group" aria-label="Speed">/);
  assert.match(controls, /<div class="opt-group" role="group" aria-label="Histogram scale">/);
  for (const [id, label, on] of [['speed-slow', 'Slow', false], ['speed-medium', 'Medium', true], ['speed-fast', 'Fast', false], ['scale-linear', 'Linear', true], ['scale-log', 'Log', false]]) {
    assert.match(controls, new RegExp(`<button type="button" id="${id}" class="sbtn opt" aria-pressed="${on}">${label}</button>`), id);
  }
  assert.match(controls, /<button type="button" id="record-btn" class="sbtn rec" disabled>Record this point<\/button>/);
  assert.match(controls, /<progress id="settle-bar" max="60" value="0"><\/progress>/);
  assert.match(controls, /<span id="settle-text"><\/span>/);
  assert.match(controls, /<ul id="points-list" class="points-list" aria-label="Your recorded points"><\/ul>/);
  assert.ok(controls.indexOf('id="ctl-e"') < controls.indexOf('id="ctl-run"') && controls.indexOf('id="ctl-record"') < controls.indexOf('id="reset"'));
});

test('stage 1 buttons look interactive: hover, active, focus-visible, pressed (and still responding), disabled and "done" each have a rule; the list scrolls and has a fixed height', () => {
  for (const st of [':hover:not(:disabled)', ':active:not(:disabled)', ':focus-visible']) assert.ok(css.includes(`.sbtn${st} {`), `.sbtn${st}`);
  for (const rule of ['.sbtn:disabled {', '.sbtn[aria-pressed=true] {', '.sbtn[aria-pressed=true]:hover:not(:disabled) {', '.sbtn[aria-pressed=true]:active:not(:disabled) {', '.sbtn.done {',
    '.pt-del:hover {', '.pt-del:active {', '.pt-del:focus-visible {']) assert.ok(css.includes(rule), rule);
  for (const rule of ['.sbtn.runbtn {', '.sbtn.runbtn[data-paused=true] {', '.sbtn.runbtn:hover:not(:disabled) {', '.sbtn.runbtn:active:not(:disabled) {',
    '.sbtn.runbtn[data-paused=true]:hover:not(:disabled) {', '.sbtn.runbtn[data-paused=true]:active:not(:disabled) {']) assert.ok(css.includes(rule), `the Run/Pause look: ${rule}`);
  assert.ok(!/runbtn[^{]*aria-pressed/.test(css), 'the paused state is not styled as a pressed option');
  assert.match(css, /\.points-list \{[^}]*max-height: \d+px;[^}]*overflow-y: auto;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.pt\.new \{[^}]*animation: none;/, 'no animation under reduced motion');
  assert.match(css, /\.pt\.new \{[^}]*animation: [^;]*;/, 'the new row is highlighted by a short animation');
});

import { readdirSync, existsSync } from 'node:fs';
test('one name for the Einstein temperature: plain θ in every file a student can read (no θ_E, θ<sub>E</sub>, θE, "theta"); the words "Einstein temperature" stay as the name', () => {
  const dir = new URL('../src/', import.meta.url);
  const files = readdirSync(dir).filter(f => /\.(js|html)$/.test(f));
  for (const f of files) {
    const src = readFileSync(new URL(f, dir), 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '');
    assert.ok(!/θ_E|θ<sub>|θ\u2091|θE|Θ|T_E\b|T<sub>E/.test(src), `${f}: a variant of θ`);
    if (f.endsWith('.html')) assert.ok(!/theta/i.test(src), `${f}: the word theta in the page`);
  }
  const readmeUrl = new URL('../README.md', import.meta.url);
  if (existsSync(readmeUrl)) {         // the mutation audit's temporary copy has no README
    const readme = readFileSync(readmeUrl, 'utf8');
    assert.ok(!/θ_E|θ<sub>|θE|Θ/.test(readme) && !/theta/i.test(readme), 'README');
  }
});

test('the stage 2 figure label says what a heat-capacity square is: a slope between neighbouring recorded points, drawn midway; and it names the chord', () => {
  const m = html.match(/<svg id="fig-2" viewBox="0 0 960 600" role="img" aria-label="([^"]*)"><\/svg>/);
  assert.ok(m, 'fig-2 with its label');
  assert.ok(m[1].includes('Heat capacity squares are slopes between neighbouring recorded points, drawn midway.'), m[1]);
  assert.ok(m[1].includes('a line joins the two points'), 'the chord on the energy plot');
});
