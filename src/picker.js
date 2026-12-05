import { MATERIALS } from './data.js';

// Stage 3's two choices: the material (one button each) and the checkbox "Plot all against T/θ". Their visibility is the tabs'
// business (tabs.js: TABS_CHOICE_BLOCKS); this file only binds them to the state and shows the state in them.

// Pure: what the controls show for state s. mat[key] says whether that material's button is pressed; all whether the box is checked.
export function pickerView(s) {
  return { mat: Object.fromEntries(MATERIALS.map(m => [m.key, m.key === s.mat])), all: s.all === '1' };
}

// parts: { mats: { key: button }, all: checkbox } -- the page's elements, one button per material in data.js.
// A button click chooses its material (a pressed button stays pressed: there is always one material); the checkbox chooses the
// view. render(s) shows state s in them (aria-pressed on every button, the checkbox's checked).
export function createPicker(parts, state) {
  function render(s) {
    const v = pickerView(s);
    for (const m of MATERIALS) parts.mats[m.key].setAttribute('aria-pressed', String(v.mat[m.key]));
    if (parts.all.checked !== v.all) parts.all.checked = v.all;
  }

  for (const m of MATERIALS) parts.mats[m.key].addEventListener('click', () => state.setChoice('mat', m.key));
  parts.all.addEventListener('change', () => state.setChoice('all', parts.all.checked ? '1' : '0'));

  return { render };
}
