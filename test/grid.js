import { FIELDS, fieldSnap } from '../src/fields.js';

// A test helper (not a test file): the grid of states the lints and the rounding test walk through. Built from FIELDS,
// so a new input or a new range needs no edit here.
//
// Per input: every slider position if there are at most GRID_MAX of them, otherwise GRID_MAX positions spread over
// the range, always including both ends, the default and (for a field with `snap`) zero and the two jump values, and (for a field with `mark`) the marked value.
// Positions inside a snap zone collapse to 0 (the slider cannot stop there). The states are the cartesian product, so
// the count multiplies: the toy's 17 and 10 values give 170 states; three inputs with 21 values each give 9,261. Lower GRID_MAX if the suite becomes slow.
export const GRID_MAX = 21;

// Per-input override of GRID_MAX, by key. The Einstein page has six inputs, and only kT matters to the stage that is built:
// 21 positions each would make 21^6 states. kT keeps its full GRID_MAX; the others (not drawn by stage 2) keep their ends, their
// default and their mark (GRID_MAX 2 = just the two ends). A later task that draws them raises their entries.
export const GRID_MAX_BY_KEY = { e: 2, thd: 2, tha: 2, thc: 2, thp: 2 };

export function gridValues(f) {
  const n = Math.round((f.max - f.min) / f.step);
  const at = (i) => Number((f.min + i * f.step).toFixed(f.decimals));
  const idx = [];
  const gridMax = Object.hasOwn(GRID_MAX_BY_KEY, f.key) ? GRID_MAX_BY_KEY[f.key] : GRID_MAX;
  if (n + 1 <= gridMax) for (let i = 0; i <= n; i++) idx.push(i);
  else for (let j = 0; j < gridMax; j++) idx.push(Math.round(j * n / (gridMax - 1)));
  const values = new Set(idx.map(i => fieldSnap(f, at(i))));      // a position inside a snap zone IS 0: the slider cannot stop there
  values.add(f.default);
  if (f.snap) for (const v of [0, f.snap.jump, -f.snap.jump]) values.add(v);      // only values the slider can really reach
  if (f.mark) values.add(f.mark.value);                                          // and the marked value
  return [...values].sort((a, b) => a - b);
}

export const VALUES = Object.fromEntries(FIELDS.map(f => [f.key, gridValues(f)]));

// The cartesian product: [{ x: -0.5, k: 10 }, ...]
export const STATES = FIELDS.reduce(
  (acc, f) => acc.flatMap(s => VALUES[f.key].map(v => ({ ...s, [f.key]: v }))), [{}]);
