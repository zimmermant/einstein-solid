import { MATERIALS } from './data.js';

// THE CHOICES TABLE: the inputs that are one of a short list, not a slider. Values are strings (they travel in a
// link as ?stage=2). state.js stores them beside FIELDS, presets.js reads them, tabs.js shows the stage.
//   key       name in the state and in a URL preset
//   values    the allowed values; anything else becomes `default`
//   default   the starting value (one of `values`)
// In this build only `stage` has a control (the tabs); mat, all, speed and scale are stored and preset-able and get
// their buttons in a later task.
export const CHOICES = [
  { key: 'stage', values: ['1', '2', '3'], default: '1' },
  { key: 'mat', values: MATERIALS.map(m => m.key), default: 'd' },
  { key: 'all', values: ['0', '1'], default: '0' },
  { key: 'speed', values: ['slow', 'medium', 'fast'], default: 'medium' },
  { key: 'scale', values: ['linear', 'log'], default: 'linear' }
];

// The stages by name (the tab labels and the "From the link" note say them).
export const STAGE_NAMES = { 1: 'Share the energy', 2: 'One oscillator', 3: 'Real solids' };

export function choiceByKey(key) {
  const c = CHOICES.find(d => d.key === key);
  if (!c) throw new Error(`no choice called "${key}"`);
  return c;
}

export function choiceDefaults() {
  return Object.fromEntries(CHOICES.map(c => [c.key, c.default]));
}

// Raw value -> allowed value: a listed string stays, anything else becomes the default.
export function choiceSnap(c, raw) {
  return c.values.includes(raw) ? raw : c.default;
}
