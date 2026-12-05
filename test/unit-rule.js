// The unit lint's rule (a helper, not a test file): shared by test/units.test.js, and mutated by tools/rows-generic.mjs
// (rows for 'test/unit-rule.js') so the tests of the rule itself are shown to fail when the rule is broken.
import { NBSP } from './nb.js';

// >>> The Einstein solid's units (replace these for another simulation). <<<
// It lists three kinds of thing, longest first (a test enforces the order):
//   - unit symbols: 'N/m', 'N·m', 'N', 'm', 'J', 'Ω', '°', 'V', 's', 'm/s', ...
//   - the words your aria text uses (a FIELDS entry's unitWord, e.g. 'newtons per metre' starts with 'newtons'):
//     'newtons', 'metres', 'joules', 'volts', 'ohms'. A number in aria text still needs a listed unit after it.
//   - prefixed forms ('mA') BEFORE the unit they contain ('A'). Or avoid prefixes: see the README, "Symbols,
//     subscripts and units".
// The regex below is built from this list; nothing else needs to change. Any BMP symbol works ('Ω', '°'). The
// whole-word lookahead only looks at ASCII letters, digits and '/', so '40 Ωm' is still rejected (the m is).
// A single-letter unit (V, A) cannot be told from a variable: "2 V" passes whether it means volts or 2 times V.
// UNIT_WORDS: each FIELDS unit symbol and the word(s) its aria text uses (a test ties every field's unit to its unitWord,
// so "m" cannot quietly be announced as "kilograms"). Words starting with a listed word are accepted by the lint.
// ε is the level spacing (the energy unit), k the Boltzmann constant (the heat capacity unit of one oscillator), K the kelvin,
// J/(mol·K) the molar heat capacity of stage 3, % a chance. k has no aria word: no input is measured in it.
export const UNIT_WORDS = { 'ε': 'epsilon', 'K': 'kelvin', '%': 'percent', 'J/(mol·K)': 'joules per mole kelvin' };
export const UNITS = ['J/(mol·K)', 'epsilon', 'percent', 'kelvin', 'joules', 'ε', 'K', 'k', '%'];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');

// A number: optional sign (U+2212 or hyphen-minus), digits with optional decimals, or '.5'. A full stop after digits
// ends a sentence ('→ 0.'), it is not a decimal point. An exponent belongs to its number: fmt prints a pasted
// 1e60 as '1e+60' (a quirk of Number.toFixed beyond 1e21), and the unit follows the whole token.
export const NUMBER = /[−-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/g;
export { NBSP };
// Its unit: optionally one space, then a unit from UNITS as a whole word (so "4 metre" is NOT a unit).
// The space between a number and its unit must be a NO-BREAK SPACE (U+00A0), so a line break can never separate
// them: a plain space there is its own offence (plainSpaceNumbers), checked by every source.
export const UNIT_AFTER = new RegExp(`^[ \\u00a0]?(?:${UNITS.map(escapeRe).join('|')})(?![A-Za-z0-9\\/])`);

// PURE NUMBERS. A few numbers on the page genuinely have no unit: the 1 in a formula's denominator, a level's number n = 3.
// They are exempted ONE way: a list of entries { text, whole, why } kept next to the lint (PURE_NUMBERS_OK in
// test/units.test.js), each with its written reason. An entry blanks its exact text before the numbers are looked for:
//   whole: false (default)  every place the text occurs inside a string; the text must stand alone (no digit or '.' glued to
//                           its end, no letter or digit glued before a word-like start) and must NOT be followed by a unit,
//                           so a number that has a unit can never be exempted by an entry;
//   whole: true             only a string that IS the text (an axis tick label such as "0.5": its unit is in the axis label).
// Returns the text with each exempted fragment turned into '#' (same length), and the entries that were used.
export function blankPureNumbers(str, exempt = []) {
  const used = [];
  let out = str;
  for (const e of exempt) {
    if (e.whole) {
      if (str === e.text) { out = '#'.repeat(str.length); used.push(e); }
      continue;
    }
    let from = 0, at;
    while ((at = out.indexOf(e.text, from)) >= 0) {
      const end = at + e.text.length;
      const after = out.slice(end);
      const glued = /[0-9.]/.test(after.charAt(0)) || (/\w/.test(e.text.charAt(0)) && /[\w.]/.test(out.charAt(at - 1)));
      if (!glued && !UNIT_AFTER.test(after)) {
        out = out.slice(0, at) + '#'.repeat(e.text.length) + after;
        used.push(e);
      }
      from = end;
    }
  }
  return { text: out, used };
}

// Returns the numbers in `str` that are not followed by a unit (and are not exempted by `exempt`, see above).
export function bareNumbers(str, exempt = []) {
  const bad = [];
  const { text } = blankPureNumbers(str, exempt);
  for (const m of text.matchAll(NUMBER)) {
    const after = text.slice(m.index + m[0].length);
    if (!UNIT_AFTER.test(after)) bad.push(`${m[0]} in "${str}"`);
  }
  return bad;
}

// Returns the numbers whose unit follows a PLAIN space (a line break could fall between them).
export function plainSpaceNumbers(str) {
  const bad = [];
  for (const m of str.matchAll(NUMBER)) {
    const after = str.slice(m.index + m[0].length);
    if (UNIT_AFTER.test(after) && after.startsWith(' ')) bad.push(`${m[0]} in "${str}"`);
  }
  return bad;
}

// Returns the characters of `str` that are numeric but not ASCII digits (½, ², ₀, ...) and not in `allow`. Each allowed
// character needs a reason in the allow-list (test/units.test.js): a name's subscript (x₀, R₁), a dimensionless
// fraction (½), an exponent (²). Anything else is a number the digit lint cannot see.
export function unlistedNumerals(str, allow) {
  const bad = [];
  for (const ch of str) {
    if (/\p{N}/u.test(ch) && !/[0-9]/.test(ch) && !allow.has(ch)) bad.push(ch);
  }
  return bad;
}
