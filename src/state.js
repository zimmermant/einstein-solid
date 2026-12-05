import { FIELDS, fieldByKey, fieldDefaults, fieldNext, fieldSnap } from './fields.js';
import { CHOICES, choiceByKey, choiceDefaults, choiceSnap } from './choices.js';

export const DEFAULTS = { ...fieldDefaults(), ...choiceDefaults() };
const STATE_KEYS = Object.keys(DEFAULTS);

// Pure store: no DOM. Only the inputs in FIELDS (sliders) and CHOICES (one of a list) are stored; everything else is
// derived (physics.js), never stored, so it can never disagree. Subscribers get a copy of the new state, and only
// when a stored value changed.
export function createState() {
  let cur = { ...DEFAULTS };
  const subs = new Set();

  function commit(next) {
    if (STATE_KEYS.every(k => next[k] === cur[k])) return;
    cur = next;
    const snapshot = { ...cur };
    for (const fn of [...subs]) fn(snapshot);
  }

  return {
    getState: () => ({ ...cur }),
    // One field, snapped as its slider snaps (the keyboard jump only for a field with `snap`).
    setField: (key, raw, viaKeyboard) => {
      const f = fieldByKey(key);
      commit({ ...cur, [key]: fieldNext(f, cur[key], raw, viaKeyboard) });
    },
    // One choice: a value that is not in its list becomes the choice's default.
    setChoice: (key, value) => {
      const c = choiceByKey(key);
      commit({ ...cur, [key]: choiceSnap(c, value) });
    },
    // A batch (presets): each input is snapped, missing inputs are kept, one notification.
    set: (p = {}) => commit({
      ...Object.fromEntries(
        FIELDS.map(f => [f.key, p[f.key] === undefined ? cur[f.key] : fieldSnap(f, p[f.key])])),
      ...Object.fromEntries(
        CHOICES.map(c => [c.key, p[c.key] === undefined ? cur[c.key] : choiceSnap(c, p[c.key])]))
    }),
    subscribe: (fn) => { subs.add(fn); return () => { subs.delete(fn); }; },
    // Every field and every choice goes back to its default EXCEPT the stage: Reset does not change the tab.
    reset: () => commit({ ...DEFAULTS, stage: cur.stage })
  };
}
