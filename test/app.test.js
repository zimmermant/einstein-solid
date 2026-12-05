import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELDS, fieldShow, fieldText, fieldSnap } from '../src/fields.js';
import { nb } from './nb.js';
import { J } from './join.js';
import { MATERIALS } from '../src/data.js';
import { TABS_EXAMPLE } from '../src/tabs.js';
import { THREE_R } from '../src/einstein.js';
import { SCENE3_Y_MAX } from '../src/scene3.js';
import { NEEDS_SNAP, NEEDS_MARK } from './snap.js';

const template = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'index.template.html'), 'utf8');
import { boot } from './boot.js';
const query = (pairs) => '?' + pairs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
const other = (f) => (f.default === f.max ? f.min : f.max);

test('page load with no parameters: titled like the template, drawn, defaults in the controls, link note hidden, stage 1 showing', async () => {
  const { els, texts, readout } = await boot('');
  assert.equal(document.title, template.match(/<title>([^<]*)<\/title>/)[1], 'APP_TITLE and the template <title> must agree');
  assert.ok(els['fig-1'].children.filter(n => n.tag === 'text').length >= 12, 'stage 1\'s figure has texts');
  assert.equal(texts().length, 0, 'only the stage showing is drawn');
  assert.ok(els.calc.innerHTML.includes('sym-r'), 'stage 1 has its calculation: how the temperature is measured');
  for (const f of FIELDS) {
    assert.equal(readout(f), fieldShow(f, f.default), f.key);
    assert.equal(els[`${f.id}-slider`].value, String(f.default), f.key);
    assert.equal(els[`${f.id}-slider`].attrs['aria-valuetext'], nb(`${fieldShow(f, f.default)}~${f.unitWord}`));
  }
  assert.equal(els['from-link'].hidden, true);
  assert.equal(els['from-link'].textContent, '');
});

test('loading with no query shows stage 1: its tab and section, its slider block, an empty calculation and no example link', async () => {
  const { els } = await boot('');
  assert.deepEqual(['1', '2', '3'].map(n => els[`stage-${n}`].hidden), [false, true, true]);
  assert.deepEqual(['1', '2', '3'].map(n => els[`tab-${n}`].getAttribute('aria-selected')), ['true', 'false', 'false']);
  assert.deepEqual(['1', '2', '3'].map(n => els[`tab-${n}`].getAttribute('tabindex')), ['0', '-1', '-1']);
  assert.deepEqual(FIELDS.filter(f => !els[`ctl-${f.id}`].hidden).map(f => f.key), ['e']);
  assert.ok(els.calc.innerHTML.includes('num-kt'));
  assert.equal(els['calc-title'].textContent, 'How the temperature is measured');
  assert.equal(els['example-link'].hidden, true);
});

test('loading with ?stage=2 shows stage 2: its tab and section, the kT slider only, its calculation and its example link', async () => {
  const { els } = await boot('?stage=2');
  assert.deepEqual(['1', '2', '3'].map(n => els[`stage-${n}`].hidden), [true, false, true]);
  assert.deepEqual(['1', '2', '3'].map(n => els[`tab-${n}`].getAttribute('aria-selected')), ['false', 'true', 'false']);
  assert.deepEqual(FIELDS.filter(f => !els[`ctl-${f.id}`].hidden).map(f => f.key), ['t']);
  assert.ok(els.calc.innerHTML.includes('num-e'), 'the calculation is written');
  assert.equal(els['calc-title'].textContent, 'How the average energy and the heat capacity are calculated');
  assert.equal(els['example-link'].hidden, false);
  assert.equal(els['from-link'].textContent, 'From the link: stage 2: One oscillator.');
});

test('loading with ?stage=3&mat=c shows stage 3 with the copper slider only, its calculation and its example link', async () => {
  const { els } = await boot('?stage=3&mat=c');
  assert.deepEqual(['1', '2', '3'].map(n => els[`stage-${n}`].hidden), [true, true, false]);
  assert.deepEqual(FIELDS.filter(f => !els[`ctl-${f.id}`].hidden).map(f => f.key), ['thc']);
  assert.deepEqual([els['ctl-mat'].hidden, els['ctl-all'].hidden], [false, false], 'the material buttons and the checkbox show on stage 3');
  assert.ok(els.calc.innerHTML.includes('num-c3'));
  assert.equal(els['calc-title'].textContent, 'How the model heat capacity is calculated');
  assert.equal(els['example-link'].hidden, false);
  assert.equal(els['example-link'].getAttribute('href'), TABS_EXAMPLE[3].href);
});

test('the material buttons and the checkbox are hidden on stages 1 and 2', async () => {
  for (const q of ['', '?stage=2']) {
    const { els } = await boot(q);
    assert.deepEqual([els['ctl-mat'].hidden, els['ctl-all'].hidden], [true, true], q);
  }
});

test('loading with ?stage=3&mat=c&thc=240: stage 3 on copper with that theta, in the slider, the readout, the fit and the calculation', async () => {
  const { els } = await boot('?stage=3&mat=c&thc=240');
  assert.equal(els['thc-slider'].value, '240');
  assert.equal(els['thc-readout'].textContent, '240');
  assert.deepEqual(MATERIALS.map(m => els[`mat-${m.key}`].getAttribute('aria-pressed')), ['false', 'false', 'true', 'false']);
  assert.equal(els['all-check'].checked, false);
  assert.ok(els['fit-readout'].textContent.startsWith(nb('Typical miss (rms): 0.90~J/(mol·K)')), els['fit-readout'].textContent);
  assert.ok(els['fit-readout'].textContent.includes('Corruccini and Gniewek'));
  assert.equal(els['fit-readout'].classList.contains('good'), true, 'copper at 240 K is 1.64 times the best miss: within 2 times');
  assert.ok(els.calc.innerHTML.includes(nb('((240~K)/(40~K))²')), els.calc.innerHTML);
  assert.ok(els['fig-3'].children.length > 20, 'stage 3\'s figure is drawn');
  assert.match(els['fig-3'].attrs['aria-label'], /Copper/);
  assert.equal(els['from-link'].textContent, nb('From the link: stage 3: Real solids, material: Copper, θ = 240~K.'));
});

test('a good fit lights the readout (class good and the words "closest this model gets"); moving the slider away turns it off', async () => {
  const { els } = await boot('?stage=3&mat=c&thc=225');
  assert.equal(els['fit-readout'].classList.contains('good'), true);
  assert.ok(els['fit-readout'].textContent.includes('closest this model gets'));
  assert.ok(!els['fit-readout'].textContent.includes('good fit'), 'the words that overclaimed are gone');
  els['thc-slider'].value = '500';
  els['thc-slider'].fire('input');
  assert.equal(els['fit-readout'].classList.contains('good'), false);
  assert.ok(!els['fit-readout'].textContent.includes('closest this model gets'));
  assert.ok(els['fit-readout'].textContent.includes('Einstein curve falls too fast at low T'), 'the model\'s limit is always shown');
});

test('clicking a material button on stage 3 switches material: pressed state, slider block, figure, fit readout and calculation', async () => {
  const { els } = await boot('?stage=3');
  assert.deepEqual(FIELDS.filter(f => !els[`ctl-${f.id}`].hidden).map(f => f.key), ['thd']);
  els['mat-p'].fire('click');
  assert.deepEqual(MATERIALS.map(m => els[`mat-${m.key}`].getAttribute('aria-pressed')), ['false', 'false', 'false', 'true']);
  assert.deepEqual(FIELDS.filter(f => !els[`ctl-${f.id}`].hidden).map(f => f.key), ['thp']);
  assert.ok(els['fit-readout'].textContent.includes('Corruccini'));
  assert.match(els['fig-3'].attrs['aria-label'], /Lead/);
  assert.ok(els.calc.innerHTML.includes('num-c3'));
});

test('the checkbox switches the view and a preset ?all=1 shows it checked', async () => {
  const off = await boot('?stage=3');
  assert.equal(off.els['all-check'].checked, false);
  assert.ok(!off.els['fig-3'].attrs['aria-label'].includes('T/θ'));
  off.els['all-check'].checked = true;
  off.els['all-check'].fire('change');
  assert.match(off.els['fig-3'].attrs['aria-label'], /T\/θ/);
  const on = await boot('?stage=3&all=1');
  assert.equal(on.els['all-check'].checked, true);
  assert.match(on.els['fig-3'].attrs['aria-label'], /T\/θ/);
  assert.deepEqual(FIELDS.filter(f => !on.els[`ctl-${f.id}`].hidden).map(f => f.key), ['thd'], 'still only the selected material\'s slider');
});

const squares = (els) => els['fig-3'].children.filter(n => n.tag === 'g' && (n.attrs.class || '').includes('plot'))[0].children
  .filter(n => n.tag === 'rect' && (n.attrs.class || '').split(/\s+/).includes('student'));

test('recording into the points store re-renders the all view with squares at (kT, 3R x C); clearing removes them', async () => {
  const { els, app } = await boot('?stage=3&all=1');
  assert.equal(squares(els).length, 0);
  assert.ok(els['fig-3'].children.some(n => n.textContent === 'record points in stage 1 to see your solid here'));
  app.points.record(0.5, 0.9102);
  assert.equal(squares(els).length, 0, 'one point is no pair yet');
  app.points.record(1, 1.4427);
  const sq = squares(els);
  assert.equal(sq.length, 1);
  const C = (1 - 0.5) / (1.4427 - 0.9102);
  const plotG = els['fig-3'].children.find(n => n.tag === 'g' && (n.attrs.class || '').includes('plot'));
  const frame = plotG.children.find(n => (n.attrs.class || '') === 'plot-frame');
  const cy = Number(sq[0].attrs.y) + Number(sq[0].attrs.width) / 2;
  const h = Number(frame.attrs.height), top = Number(frame.attrs.y);
  const yMax = (top + h - cy) / h;        // fraction of the frame height
  assert.ok(Math.abs(yMax - THREE_R * C / SCENE3_Y_MAX) < 0.002, `square at ${yMax} of the frame height, 3R x C is ${THREE_R * C / SCENE3_Y_MAX}`);
  assert.ok(els['fig-3'].children.some(n => n.textContent === 'your solid (stage 1, × 3R)'));
  assert.ok(!els['fig-3'].children.some(n => n.textContent === 'record points in stage 1 to see your solid here'));
  app.points.clear();
  assert.equal(squares(els).length, 0);
});

test('stage 3 is not redrawn for a points change on another view, and recording on the single view draws no squares', async () => {
  const { els, app } = await boot('?stage=3&all=0');
  app.points.record(0.5, 0.9102);
  app.points.record(1, 1.4427);
  assert.equal(squares(els).length, 0);
});

test('clicking a tab changes the stage, the calculation and the example link; Reset leaves the stage alone', async () => {
  const { els } = await boot('');
  els['tab-2'].fire('click');
  assert.deepEqual(['1', '2', '3'].map(n => els[`stage-${n}`].hidden), [true, false, true]);
  assert.ok(els.calc.innerHTML.includes('num-e'));
  assert.equal(els['example-link'].hidden, false);
  els.reset.fire('click');
  assert.equal(els['stage-2'].hidden, false, 'reset keeps the stage');
  els['tab-3'].fire('click');
  assert.ok(els.calc.innerHTML.includes('num-c3'), 'stage 3 has its own calculation');
  assert.equal(els['example-link'].hidden, false);
  assert.equal(els['example-link'].getAttribute('href'), TABS_EXAMPLE[3].href);
  els['tab-1'].fire('click');
  assert.ok(els.calc.innerHTML.includes('sym-r'), 'stage 1 has its own calculation');
  assert.equal(els['example-link'].hidden, true);
  els['tab-3'].fire('click');
  els['tab-1'].fire('click');
  assert.equal(els['stage-1'].hidden, false);
});

test('a hostile stage value reaches the page only as text in the note, never as markup', async () => {
  const bad = '<script>alert(1)</script>';
  const { els } = await boot(query([['stage', bad], ['mat', bad]]));
  assert.equal(els['from-link'].innerHTML, '');
  assert.ok(els['from-link'].textContent.includes(bad));
  for (const id of Object.keys(els)) assert.ok(!els[id].innerHTML.includes('<script>'), `#${id} holds markup from the link`);
  assert.equal(els['stage-1'].hidden, false, 'the rejected stage leaves the default');
});

test('page load with parameters: applied before the first draw, described in the note as text', async () => {
  const [a, b] = FIELDS;
  const pairs = [[a.key, String(other(a))]];
  if (b) pairs.push([b.key, 'abc']);
  const { els, readout } = await boot(query(pairs));
  assert.equal(readout(a), fieldShow(a, other(a)));
  if (b) assert.equal(readout(b), fieldShow(b, b.default), 'a rejected parameter leaves the default');
  assert.equal(els['from-link'].hidden, false);
  assert.equal(els['from-link'].textContent, nb(`From the link: ${a.symbol} = ${fieldShow(a, other(a))}${J(a.unit)}${a.unit}.`) +
    (b ? ` Ignored: ${b.symbol}=abc (use a number of ${b.unit}).` : ''));
  assert.equal(els['from-link'].innerHTML, '', 'the note is written as text, never as markup');
});

test('a field with snap lights its zero label when a link sets it to 0, and only then', NEEDS_SNAP, async () => {
  for (const f of FIELDS.filter(g => g.snap)) {
    const lit = await boot(query([[f.key, '0']]));
    assert.equal(lit.els[`${f.id}-zero`].classList.contains('on'), true, f.key);
    const unlit = await boot('');
    assert.equal(unlit.els[`${f.id}-zero`].classList.contains('on'), f.default === 0, f.key);
  }
});

test('a field with mark lights its mark label when the slider sits on the marked value, and only then', NEEDS_MARK, async () => {
  for (const f of FIELDS.filter(g => g.mark)) {
    const on = await boot(query([[f.key, String(f.mark.value)]]));
    assert.equal(on.els[`${f.id}-mark`].classList.contains('on'), true, f.key);
    const off = await boot(query([[f.key, String(f.mark.value === f.max ? f.min : f.max)]]));
    assert.equal(off.els[`${f.id}-mark`].classList.contains('on'), false, f.key);
  }
});

test('a hostile parameter reaches the page only as text, capped at 40 characters', async () => {
  const bad = '<img src=x onerror=alert(1)>' + 'z'.repeat(60);
  const { els } = await boot(query([[FIELDS[0].key, bad]]));
  assert.equal(els['from-link'].innerHTML, '');
  assert.ok(els['from-link'].textContent.includes('<img src=x onerror=alert(1)>zzzzzzzzzzzz…'), els['from-link'].textContent);
  assert.ok(!els.calc.innerHTML.includes('<img'));
});

test('each parameter on its own is applied, the others keep their defaults; unknown keys leave the note hidden', async () => {
  for (const f of FIELDS) {
    const b = await boot(query([[f.key, String(other(f))]]));
    for (const g of FIELDS) assert.equal(b.readout(g), fieldShow(g, g === f ? other(f) : g.default), `${f.key} -> ${g.key}`);
  }
  const f0 = FIELDS[0];
  const near = f0.min + f0.step * 0.4;
  const off = fieldShow(f0, near) !== fieldShow(f0, f0.min) ? near : f0.max + 5 * f0.step;   // off-grid, by an amount the decimals show
  const adj = await boot(query([[f0.key, String(off)]]));
  assert.ok(adj.els['from-link'].textContent.includes('Adjusted: '), adj.els['from-link'].textContent);
  assert.equal(adj.readout(FIELDS[0]), fieldShow(FIELDS[0], fieldSnap(FIELDS[0], off)));
  const none = await boot('?unknown=1');
  assert.equal(none.els['from-link'].hidden, true);
});

test('moving a slider or pressing reset redraws the figure, the calculation and the controls', async () => {
  const { els, texts, readout } = await boot('?stage=2');
  const before = { texts: texts().join('|'), calc: els.calc.innerHTML };
  for (const f of FIELDS) {
    els[`${f.id}-slider`].value = String(other(f));
    els[`${f.id}-slider`].fire('input');
    assert.equal(readout(f), fieldShow(f, other(f)), f.key);
  }
  assert.notEqual(texts().join('|'), before.texts, 'the figure changed');
  assert.notEqual(els.calc.innerHTML, before.calc, 'the calculation changed');
  els.reset.fire('click');
  for (const f of FIELDS) assert.equal(readout(f), fieldShow(f, f.default), f.key);
  assert.equal(texts().join('|'), before.texts, 'reset redraws the default figure');
  assert.equal(els.calc.innerHTML, before.calc);
});

test('the example link text in the template names the values its URL sets, and its URL lands on the right tab', () => {
  const m = template.match(/<a id="example-link"[^>]*href="\?([^"]*)"[^>]*>([^<]*)</);
  assert.ok(m, 'no <a id="example-link" href="?...">');
  const params = new URLSearchParams(m[1].replace(/&amp;/g, '&'));
  const shown = m[2].replace(/&nbsp;/g, nb('~'));
  assert.equal(params.get('stage'), '2', 'the example is a stage 2 link');
  for (const f of FIELDS) {
    if (params.get(f.key) === null) continue;
    const v = fieldSnap(f, Number(params.get(f.key)));
    assert.ok(shown.includes(`${f.symbol} = ` + fieldText(f, v)), `the link text lacks "${f.symbol} = ${fieldText(f, v)}": ${shown}`);
  }
});

test('the readout under the figure shows the lowest level, <E> and C with units, and follows kT', async () => {
  const { els } = await boot('?stage=2');
  assert.equal(els['stage-2-readout'].textContent, nb('Lowest level: 63.2~%. Average energy ⟨E⟩ = 0.582~ε (classical 1.00~ε). Heat capacity C = 0.921~k (classical 1~k). Each level up: chance × r = e^(−ε/kT) ≈ 0.368, the same fall-off you measured in stage 1'));
  els['t-slider'].value = '4';
  els['t-slider'].fire('input');
  assert.ok(els['stage-2-readout'].textContent.startsWith(nb('Lowest level: 22.1~%.')));
  assert.ok(els.calc.innerHTML.includes('num-e'));
});
