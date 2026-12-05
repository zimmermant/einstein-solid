import { FIELDS, fieldSnap, fieldShow, fieldText, unitText } from './fields.js';
import { CHOICES, STAGE_NAMES } from './choices.js';
import { MATERIALS } from './data.js';

// Optional URL parameters that preset a setup, one per input in FIELDS, by its key:   ?x=0.2&k=50
// Presets are configuration read once at load, held OUTSIDE the state. Every number goes through the same
// snapping as its slider (fieldSnap) and a change you could see is reported. Notes print the field's SYMBOL
// (R₁), never its URL key (R1): an ASCII digit in a name is a bare number to the unit lint.

// No exponent, no hex, no empty. Written unambiguously (\d+(\.\d*)?, not \d+\.?\d*): the looser form backtracks
// quadratically on a long digit string with a bad last character.
const PRESET_NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;
const PRESET_SHOWN_MAX = 40;                      // characters of a rejected value echoed back

function presetNumber(text) {
  // The page prints a real minus sign (U+2212), so a number pasted from the screen starts with one.
  const s = text.trim().replace(/^−/, '-');
  if (!PRESET_NUMBER.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;           // 400 digits overflow to Infinity
}

// A rejected value is echoed back, but a 2,000-character one would overflow the page.
function presetShown(raw) {
  const chars = Array.from(raw);
  return chars.length > PRESET_SHOWN_MAX ? chars.slice(0, PRESET_SHOWN_MAX).join('') + '…' : raw;
}

// Reads one field's number. Returns the snapped value, or undefined (and an ignored note) when it is not a number.
function presetValue(f, raw, out) {
  const n = presetNumber(raw);
  if (n === null) {
    out.ignored.push(`${f.symbol}=${presetShown(raw)} (use a number of ${f.unit})`);
    return undefined;
  }
  const s = fieldSnap(f, n);
  // Compare what would be PRINTED: a snap too small to show is no news.
  if (fieldShow(f, n) !== fieldShow(f, s)) {
    out.adjusted.push(`${f.symbol} ${unitText(fieldShow(f, n), f.unit)} → ${unitText(fieldShow(f, s), f.unit)}`);
  }
  return s;
}

// A choice (stage, mat, ...): the value must be one of the choice's list, exactly. Otherwise it is ignored with a note.
function presetChoice(c, raw, out) {
  if (c.values.includes(raw)) return raw;
  out.ignored.push(`${c.key}=${presetShown(raw)} (use one of ${c.values.join(', ')})`);
  return undefined;
}

// The test parameters (?seed=12&sweeps=70) are for the browser harness, not for students: whole-number text only,
// never reported. null when absent or malformed.
const PRESET_WHOLE = /^[0-9]+$/;
const PRESET_SWEEPS_MAX = 2000;
function presetWhole(q, key) {
  const raw = q.get(key);
  return raw !== null && PRESET_WHOLE.test(raw) ? Number(raw) : null;
}
function presetTest(q) {
  const seed = presetWhole(q, 'seed'), sweeps = presetWhole(q, 'sweeps');
  return {
    seed: seed !== null && Number.isSafeInteger(seed) ? seed : null,
    sweeps: sweeps === null ? null : Math.min(PRESET_SWEEPS_MAX, sweeps)
  };
}

// `fields` defaults to the real table; a test passes its own, to check a field whose key differs from its symbol (r1, R₁).
// -> { values: { key: value, only for keys the link set, fields snapped and choices checked }, adjusted: [...], ignored: [...],
//      test: { seed, sweeps } }
export function parsePresets(search, fields = FIELDS, choices = CHOICES) {
  const q = new URLSearchParams(search || '');
  const out = { values: {}, adjusted: [], ignored: [], test: presetTest(q) };
  // Choices first (the note names the stage before the sliders), then the fields in the order of FIELDS.
  for (const c of choices) {
    const raw = q.get(c.key);
    if (raw === null) continue;
    const v = presetChoice(c, raw, out);
    if (v !== undefined) out.values[c.key] = v;
  }
  // The first duplicate wins (get); a missing key is null. Notes follow the order of FIELDS.
  for (const f of fields) {
    const raw = q.get(f.key);
    if (raw === null) continue;
    const v = presetValue(f, raw, out);
    if (v !== undefined) out.values[f.key] = v;
  }
  return out;
}

// How a choice's value is said in the note: a stage by number and name, a material by its name (never its URL key).
const PRESET_CHOICE_SAY = {
  stage: (v) => `stage ${v}: ${STAGE_NAMES[v]}`,
  mat: (v) => `material: ${MATERIALS.find(m => m.key === v).name}`,
  all: (v) => `all materials: ${v === '1' ? 'on' : 'off'}`,
  speed: (v) => `speed: ${v}`,
  scale: (v) => `scale: ${v}`
};

// Plain text only: the caller writes it with textContent.
export function describePresets(p, fields = FIELDS, choices = CHOICES) {
  const picked = choices.filter(c => p.values[c.key] !== undefined).map(c => (PRESET_CHOICE_SAY[c.key] ? PRESET_CHOICE_SAY[c.key](p.values[c.key]) : `${c.key}: ${p.values[c.key]}`));      // a choice with no wording says `key: value`
  const set = [...picked, ...fields.filter(f => p.values[f.key] !== undefined).map(f => `${f.symbol} = ${fieldText(f, p.values[f.key])}`)];
  const parts = [];
  if (set.length) parts.push(`From the link: ${set.join(', ')}.`);
  else if (p.adjusted.length || p.ignored.length) parts.push('From the link: nothing set.');
  if (p.adjusted.length) parts.push(`Adjusted: ${p.adjusted.join('; ')}.`);
  if (p.ignored.length) parts.push(`Ignored: ${p.ignored.join('; ')}.`);
  return parts.join(' ');
}
