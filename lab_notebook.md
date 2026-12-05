# Lab notebook: Einstein solid simulation

## 2026-12-05 (stage 2: show which pair each heat-capacity square comes from)

**Summary.** The instructor read the bottom plot's squares on stage 2 as the recorded points and thought the two plots disagreed. They do not: the top plot draws the points (kT, u); the bottom draws C = du/dkT for each pair of neighbouring points, at the pair's midpoint kT (points closer than 0.15 epsilon in kT are skipped; a noisy pair above 1.1 k is off the plot). Checked with the worksheet's seven u values, noise-free: the six pair values match the curve within 0.01 k. Commit 1a6fbcf makes the picture say so. NOT yet merged to main or published.

**Decisions.**
- Pairs carry their two points (`lo`, `hi`). Top plot: a thin green chord joins each pair, with an open circle at its midpoint; the bottom square sits directly below that circle (same kT axis).
- Bottom legend: "slope of each pair" ("slope between two points" did not fit beside the off-plot note). Top plot: "pair used below" on the x-axis label's line, right of the label (no room in the legend rows), only when a chord is drawn.
- No hover behaviour: static cues only.

**Checks.** Suite 493 tests, 485 pass, 0 fail, 8 skipped; build exit 0 (148,115 bytes); `--dry` exit 0 (516 rows); 17 new rows each caught with `--only`. Browser, local page: 1280x720 all stages with points 0 violations, fits; 800x750 stage 2 with points 0 violations, overlap 0. With seven recorded points: 6 chords, 6 midpoint marks, 6 squares below them; "pair used below" ends 15 px inside the figure's right edge.

**Open / next.** Ask before republishing. The chords lie almost on the quantized curve (they are its secants), so they are subtle; the midpoint circles carry the cue. The full strict audit running today covers the paused-start code (source ecce0f0), not this change.

## 2026-12-05 (starts paused; answer key; republished)

**Summary.** On the instructor's request: stage 1 now loads paused (1adbdb8: `paused = true` in `src/app.js`; the template's first paint says "Run"); an answer key was written for the worksheet; the page was republished (public commit cbf8f78, source ecce0f0, guarded method, no deletions). Live: https://zimmermant.github.io/einstein-solid/dist/einstein_solid.html

**Decisions.**
- Paused applies to the first load only. Moving the u slider or pressing Restart before the first Run stays paused; after Run everything behaves as before. The reduced-motion check was removed as redundant (every load is paused).
- The worksheet and the answer key stay local (instructor decision). `.gitattributes` marks them `export-ignore`, so `git archive` (the publish export) leaves them out even though they are on `main`. Checked: neither is in the export or the public repo.

**Checks.** Suite 483 tests, 475 pass, 0 fail, 8 skipped; build exit 0 (146,138 bytes); `--dry` exit 0 (499 rows); the 5 new rows each caught with `--only`. Local page in a browser at 1280x720 and 800x750, stages 1, 2, 3 with points: 0 violations, loads showing "Run". Live file byte-identical; on the live page the button reads Run on load and Pause after a click; no console errors.

**Open / next.** While paused before the first Run the progress text reads "settling 0 of 60" (true, but may look stuck; clearer copy would be a one-line change). The full strict audit has not been re-run since this change. Not tried: Firefox, Safari, a real Canvas frame, animation smoothness.

## 2026-12-05 (full strict audit after the consistency fixes; student worksheet)

**Summary.** `tools/mutations.mjs --coverage --strict` re-run on the published code (source a27acfe): exit 0, all 494 rows caught, 479 of 479 tests failed by at least one row. This closes the "audit not re-run" item of the entry below. Added `student_worksheet.md` (instructions and 30 questions over the three stages, no stat mech assumed, links to the live page).

**Decisions.** The worksheet sits in the project folder (the instructor said "same folder as the simulation"; read as the project folder, not `dist/`). It is committed on `build/einstein-solid` only: not on `main`, not published.

**Open / next.** Instructor to say whether the worksheet goes to `main` and the public repo. Still not tried: Firefox, Safari, a real Canvas frame, animation smoothness.

## 2026-12-05 (six consistency fixes checked in a browser, merged, republished)

**Summary.** On the instructor's "Fix the open minors" and "Republish when the browser check passes": the six fixes of the entry below were verified, `main` fast-forwarded to a27acfe, and the public repo https://github.com/zimmermant/einstein-solid updated by the guarded method (clone, export, rsync, deletion guard: no deletions; added commit d49d46c, no force). Live: https://zimmermant.github.io/einstein-solid/dist/einstein_solid.html

**Checks.** Suite 479 tests, 471 pass, 0 fail, 8 skipped; build exit 0 (146,254 bytes); `--dry` exit 0 (494 rows). Local page in a browser at 1280x720 (fits, no scroll) and 800x750 (scrolls, side overlap 0), stages 1, 2, 3 with recorded points: 15, 164, 59 states, 0 violations, sensitivity flagged, no console errors. Live file byte-identical to the local build; harness from the live site, all three stages with points: 0 violations.

**Not done / not tried.** The full mutation audit was NOT re-run after these fixes (about 2.5 hours); the 30 new or edited rows were each run with `--only` and caught. Firefox, Safari, a real Canvas frame, animation smoothness.

**Next.** Run the full strict audit before the next release.

## 2026-12-05 (six consistency fixes after publication; branch build/einstein-solid, not republished)

**Summary.** The six "open minors" of the build entry, done test first: (1) same axes on stages 1 and 2; (2) "Percent of atoms" on stage 1; (3) hollow square for the unrecorded measurement; (4) one name for the Einstein temperature; (5) no sticky row on stage 3 below 1100 px; (6) one-sentence zero-point note. Commits 8c05d16 (1 and 2), 7d0ebd8 (3), 3dcc2db (4, 5, 6 and the rebuilt dist). Not merged, not published.

**Decisions (made by the instructor, applied as given).**
1. `AXIS_KT_MAX = 5` and `AXIS_E_MAX = 5` in `src/physics.js`, used by stage 1's energy plot and stage 2's two plots (capacity keeps y 0 to 1.1). Stage 2's "N of your points off this plot (kT above 5 ε)" now fires only beyond 5. Sliders unchanged. Harness: stage 2 `pxPerUnit` 94 (470 / 5), stage 1 `want` height uses u / 5.
2. Stage 1 histogram: axis "Percent of atoms", ticks 0, 20 ... 100 (linear) and 0.1, 1, 10, 100 (log); same data range as before (0.1 percent = the old 0.001). `derive` still returns fractions; the scene multiplies by 100. The ratio line now reads "r = (share of atoms one level up) / (share on this level)"; r stays a plain ratio.
3. Stage 1's current measurement is `rect.pending.now-fit`: hollow, green stroke #2f855a (the recorded squares' fill), radius 6 against 5. The ring (`.marker.ring`, orange) is stage 3's "largest miss" only. Legend text "this measurement" unchanged.
4. Variants of the Einstein temperature found: plain θ (template slider heads "θ = 500 K", the "Plot all against T/θ" box, axis "T/θ", panel formulas, README), the words "Einstein temperature" (slider labels, aria, README) and the code identifier `theta`. No θ_E, θ<sub>E</sub> or visible "theta" existed. Only change: the stage 3 bridge line starts "Einstein temperature θ = ε/k ..." (the one introduction in the calculation); a test scans src/, the template and the README for the variants.
5. `tabsView.stickyRow` is `s.stage === '2'`. The existing rule `.side[data-sticky=false]` in the 700 to 1099.98 px media query makes stages 1 and 3 flow; at 1100 px and wider `.side` is static on every stage (unchanged).
6. Note: "Zero-point energy (half of ε) is left out, which is why the quantized curve sits half of ε below the classical line at high T." (one sentence; "half of ε" kept, no digit in the note).

**Problems.**
- Unit lint: the new y ticks 40, 60, 80 of the histogram needed whole-text exemptions (20 and 100 are already covered); `MEASURED_PER_STATE.scene.exempt` went 27 to 32 (more ticks on stage 2).
- A mutation row ("fitted line forgets the percent factor") was missed at first: no test read the fit line's height. Test added.
- The mutation tool copies the repo at the start of each run: editing files while a `--only` loop is running corrupts the later runs. Run the loop, wait, then edit.
- The audit's temporary copy has no README, so the README scan skips when it is absent.

**Checks.** Suite, build and `tools/mutations.mjs --dry` all exit 0 (see the commit messages); every new or edited row was run with `--only` and caught. The full audit was NOT run (2.5 hours).

**Open / next.** Browser check by the controller (layout moved: stage 1 and 2 plot ticks, stage 1 legend swatch, stage 1 histogram tick widths, the shorter stage 2 note, stage 3 sticky row at 800 px); harness run at 1280 x 720 and 800 x 750 with 0 and 5 points; run the full audit before the next publish; republish by the guarded method.

Sources: Einstein, Ann. Phys. 22, 180 (1907): https://doi.org/10.1002/andp.19063270110 ; NBS Monograph 21 (1960): https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph21.pdf

## 2026-12-05 (merged to main and published to GitHub Pages)

**Summary.** On the instructor's explicit "Merge to main" and "Publish it to GitHub Pages": `main` fast-forwarded to the build branch; first publish to the new public repo https://github.com/zimmermant/einstein-solid (public commit 9758bb7, built from source commit 32c69de). Live: https://zimmermant.github.io/einstein-solid/ ; page: https://zimmermant.github.io/einstein-solid/dist/einstein_solid.html

**Decisions.** `LICENSE` (MIT), the root `index.html` redirect and the README's live address were committed in the source repo first (32c69de), then exported, so a later `rsync --delete` republish cannot remove them. Public history starts clean (one commit from `git archive main`); `docs/`, `.superpowers/`, `.claude/` are not in it.

**Checks.** In the export: suite exit 0, build exit 0, dist byte-identical to the source repo, no local paths or private files. Live file byte-identical to the local build; root returns 200. Live page with `?stage=3&mat=c&thc=240`: stage 3 selected, harness from the live site 59 states, 0 violations, sensitivity flagged, no console errors.

**Not tried.** Firefox, Safari, a real Canvas frame; harness stages 1 and 2 on the live site (same bytes as the local page that passed); animation smoothness.

**Next.** Republish by the guarded method (clone, export, rsync, deletion guard, add a commit, never force).

## 2026-12-05 (build complete; waiting on the instructor before merge or publish)

**Summary.** All 11 plan tasks done on branch `build/einstein-solid` (HEAD 74e2ab1 before this entry). Page: `dist/einstein_solid.html`, 145,584 bytes, offline, byte-reproducible. Suite: 470 tests, 462 pass, 0 fail, 8 skipped. Mutation audit strict: exit 0 (entry below).

**Decisions.** Nothing merged, nothing published: the instructor asked to be consulted first.

**Verified in a browser (at 24d165b; since then src changed by one HTML comment only).** Stages 1, 2, 3 at 1280x720 (fits, no scroll) and 800x750 (scrolls, no overlap), with and without recorded points: 0 layout or unit violations.

**Not verified, needs the instructor's eyes.** Animation smoothness at Fast; the roughly 25 s wait at Medium for u = 4; the page inside the real LMS iframe at 800 px; whether students read the log histogram as "straight line = constant ratio".

**Open minors.** Axis ranges differ across stages; stage 1 "Fraction" vs stage 2 percent; the orange ring means different things on stages 1 and 3; theta vs theta_E naming; at 800 px the sticky row covers the stage 3 readout until scrolled.

Sources: Einstein, Ann. Phys. 22, 180 (1907): https://doi.org/10.1002/andp.19063270110 ; NBS Monograph 21 (1960): https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph21.pdf

## 2026-12-05 (mutation audit passes in strict coverage mode)

**Summary.** `node tools/mutations.mjs --coverage --strict` now exits 0: 470 rows caught, 0 missed, 0 too blunt, and all 470 tests are failed by at least one row (log kept outside the repo; the run takes about 2.5 hours). Before: 344 rows caught, 5 too blunt, 112 tests failed by no row.

**Decisions.**
- Five rows were caught but too blunt (withUnit x2, the store x2, the fit using diamond's theta): their `max` was raised (60, 60, 55 to 60 and 50, 16), each with a comment saying why that many tests really use the mutated thing.
- 121 rows were added to `tools/rows-sim.mjs` (one small realistic fault each, grouped by file) for the 112 tests; some rows catch several tests that guard one table or helper. Rows that hit no previously unfailed test were dropped.
- No test was weakened. No src/ behaviour changed.

**Problems and how they were resolved.**
- A real test hole: `test/runner.test.js` "after stop and start ..." measured only the live frame, so a runner that let the stale frame step the solid (`if (!going) return;` instead of the epoch check) still passed. The test now also asserts the stale frame moves nothing and is not reported.
- The row that renamed the stage choice made `tabs.test.js` fail to load, which the audit rejects ("BREAKS LOADING"). The final row renames the entry and patches the lookup by key too, so the files load and 64 tests fail (`max: 80`).
- Redundant guards found while writing rows (not changed, as asked): `scene3Kept`'s T/theta filter is redundant for drawing because `plot.marker` clips to the axis (only the harness's expected values use it; a row on `SCENE3_X_ALL` reaches both); in `plot.js` the `v > 0` test for a log axis is redundant while `yRange[0] > 0`; `if (!pts.length) return` in `pairCapacities` and `dkT > 0` are redundant with the gap test.
- Leftovers: `<progress max="60">` in the template is the default u = 1 value (30 + 30) and now carries a comment saying app.js rewrites it; README and this notebook now say the high-energy kT bias was about 7 % measured before the longer settling and about 1.4 % after; the u = 4 statistical test now states its margin (1.44 % measured, 40 seeds 1 to 40, bound 2 % kept).

**Open questions / next steps.** None for the audit. Run it before a release (about 2.5 hours; use `--only=TEXT` while editing). Source: tools/mutations.mjs, tools/rows-sim.mjs, tools/rows-generic.mjs.

## 2026-12-04 (build, instructor decisions: settling time and the closest-fit window)

**Summary.** Two instructor decisions of 2026-12-04, made after the final review and applied on top of the review fixes. They supersede the design spec's call 15 timing ("ready about 4 s at Medium" now holds only for u up to 1) and its 10 % rule for a good fit.

**13. Settling time scales with energy per atom.** Reason: near u = 4 the relaxation time is about 90 sweeps, so 30 + 30 sweeps read kT about 7 % high (measured; the first estimate said 5 %). After the longer settling the measured bias is about 1.4 %. Burn-in and the sampled sweeps a fit needs are both `settleSweeps(u) = round(30 max(1, (1 + u)^2 / 4))`, u = total / 400 when the measurement (re)starts: 30 up to u = 1, 68 at 2, 120 at 3, 188 at 4. One pure function in `src/solid.js` (no exp, log, pow or kT: the source guard stays green); `SOLID_BURN` and `SOLID_NEED` are gone. The snapshot carries `burn` and `need`; `fitRatio(counts, accSweeps, need)` and `shareDerive` take them from it; `derive` adds `progressMax = burn + need`; the bar and "settling 23 of 376" use it. The refresh cadence stays 10 sampled sweeps; the `?sweeps=` clamp (2000) is unchanged (376 are needed at u = 4). Wait: about 25 s at Medium and under 2 s at Fast at u = 4. Tests: the function at u = 0.05, 1, 2, 3, 4; burn and need fixed at setTotal and equalize; burn-in lasts 188 sweeps at u = 4; Record disabled until 376 sweeps at u = 4 (app level); a statistical test (40 seeds, u = 4: mean kT at first-ready within 2 % of a long-run value of the same simulation; closed form only as a cross-check in the test; about 0.3 s). Test helpers and the harness stage 1 states now use 400 sweeps (ready at every u). README states the rule and the waits.

**14. `GOOD_FIT_SHARE` is 2** (the readout says "closest this model gets" when the miss is within 2 times the best reachable miss). Reason: at 1.1 lead lit at one slider step only. Window sizes on the 5 K grid: diamond 34 steps, aluminium 12, copper 9, lead 5. Test: for every material the window holds at least 5 slider steps and contains the best theta. Copper at 240 K (0.90 J/(mol K), 1.64 times the best) now lights; 250 K (2.27 times) does not.

**Problems.** Fourteen existing tests passed a hard-coded 70 or 80 sweeps at u up to 4; they now use 400 or the burn-in of their u. Two rows were too blunt after the review-round tests and got higher limits.

**Open / next.** A browser check at u = 4 (the bar to 376, about 25 s at Medium) and the harness stage 1 states at 400 sweeps.

Sources: Einstein, Ann. Phys. 22, 180 (1907): https://doi.org/10.1002/andp.19063270110 ; Corruccini and Gniewek, NBS Monograph 21 (1960), Table 4: https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph21.pdf ; Schroeder, An Introduction to Thermal Physics, section 6.1.

## 2026-12-04 (build, final-review fixes)

**Summary.** The 12 findings of the final whole-branch review, each test first. Branch `build/einstein-solid`. Sampling lengths (30 + 30 sweeps), `PAIR_MIN_GAP`, `GOOD_FIT_SHARE`, slider and axis ranges untouched (instructor decisions, asked separately).

**What changed (and why).**
1. Example link under the calculation: the `href` stays (copyable) but a plain click is intercepted in `createTabs` (`tabs.js`): `preventDefault`, `parsePresets` on the link's query, `state.set`. A reload had wiped the recorded points. ctrl/meta/shift/alt or a non-main button are left to the browser.
2. Temperature is shown as a definition. Stage 1 panel: "Define temperature by r = e^(−ε/kT), so kT = −ε / ln r". Readout: "Each step up multiplies by r = 0.501. Define kT by r = e^(−ε/kT): kT = 1.45 ε" (then ". Point recorded." when recorded). The unit lint's r exemption now reads `r = 0.501.` (the full stop is part of the entry: the rule treats a digit or a full stop glued to an entry as more digits, and I did not loosen the rule).
3. Stage 2 readout ends "Each level up: chance × r = e^(−ε/kT) ≈ 0.368, the same fall-off you measured in stage 1" (r to 3 decimals; "<" below 0.001; "=" only if exact). FALLBACK: the "same fall-off" wording is in the readout, not under the ladder: I cannot measure the figure text in a browser, and the caption line (x 6, y 584) has about 590 units to the capacity plot's x label by estimate, which the 66-character sentence would nearly use.
4. Stage 3 calculation starts with the bridge line (θ = ε/k; one mole = 3 N<sub>A</sub> oscillators; C = 3R × (stage 2's C/k); T/θ = kT/ε). Legend entry is now "your solid (stage 1, × 3R)" (row 1, x 556: about 800 at the 9.5-unit estimate, inside the frame at 936).
5. "good fit" replaced by "closest this model gets" (class `good` unchanged); "Typical miss (rms):"; a fixed line "Einstein curve falls too fast at low T" is the second line of the fit readout (always). `.fit-readout` min-height 4.7em to 6.3em (four lines).
6. No-pair cases say why. List row: "too close in kT: need 0.15 ε apart". Stage 2 capacity plot: "need two points 0.15 ε apart in kT" (2 or more points, no pair) or "record 2 points in stage 1" (0 or 1 point), at x 600 in the second legend row. Stage 3 all view: same gap sentence with points but no pair; "N off this plot" under the legend entry (row 2, x 556) when some pairs are drawn and some are off. The 0.15 is `PAIR_GAP_TEXT` (physics.js), built from `PAIR_MIN_GAP`. `scene3.render(s, d, pairs, nPoints)` takes the point count.
7. Tab badges: "N points" and "N C values" ("1 point", "1 C value" in the singular); sub-text unchanged at 0.
8. "Point recorded" (readout, hidden status, the row's "new" tag) is held 1.2 s of the injected clock (`RECORDED_HOLD_S`, `recordedAt` in `app.js`): a fresher fit waits until then; the first displayed-fit refresh after it clears all three (the "new" tag used to survive that refresh; now it goes). An `e` change or a delete still clears at once.
9. `#calc` has no `aria-live` while stage 1 shows (`tabsView.calcLive`, applied by `createTabs`); stages 2 and 3 have `polite`. The template keeps `aria-live="polite"` so the generic row is unchanged.
10. "Reset to the defaults" is now "Reset all sliders" (behaviour unchanged).
11. README: "undergraduate solid state physics course", the absolute Node path replaced by `NODE=node`, embed width 800, Reset row. Task 9 entry below: the Run button has no aria-pressed (removed in fix round 1); corrected.
12. Mutation rows: see the report; the new and retargeted rows are each killed (`--only=`), `--dry` applies all.

**Decisions.** Singular badge wording ("1 point") over the literal "1 points". Stage 2's "stage 1" and the bridge line's "stage 2" and "3 NA" are named pure-number entries in the unit lint (stage names and a count). Stale entry removed: the whole-string entry for `SCENE3_RECORD_LINE` (the general "stage 1" entry covers it).

**Problems.** `build.js` failed once because my edit swallowed the end of a comment line ("d is derive(s) with a material."); `node --check` per file found it. The unit lint's "glued full stop" rule rejected "r = 0.501." as an exemption; fixed in the entry, not the rule. One new row (parse the link from after the "?") was an equivalent mutant (URLSearchParams accepts both) and was deleted.

**Open / next.** Needs a browser (not run here): the stage 1 panel line, readout (about 80 characters, one line at 740 px?), stage 2 readout (about 200 characters, three lines, `#stage-2-readout` min-height 4em), stage 3 bridge line in the side panel (about two lines at 13 px; check calcBottom), the fit readout with four lines (readout bottom was 614 of 720; about +22 px expected), the legend "your solid (stage 1, × 3R)" and the "N off this plot" note under it, "need two points 0.15 ε apart in kT" at x 600 on the capacity plot (about 34 characters, ends near x 880 by estimate), at 1280 x 720 and 800 x 750.

Sources: Einstein, Ann. Phys. 22, 180 (1907): https://doi.org/10.1002/andp.19063270110 ; Corruccini and Gniewek, NBS Monograph 21 (1960), Table 4: https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph21.pdf ; Schroeder, An Introduction to Thermal Physics, section 6.1.

## 2026-12-04 (build, Tasks 10–11: cleanup, README, mutation rows)

**Summary.** Pre-audit cleanup so the tests stop changing before the full mutation audit. Three commits: review leftovers (A1–A10), README, mutation rows.

**Fixes (each test first).**
- A1 `app.js`: "Point recorded" now clears when the displayed fit next refreshes (the 10-sweep refresh in `frame`) and when a row is deleted; the hidden status is rewritten once (`statusReady = null`). A speed/scale click still keeps it (ruling F: only a new e or restart clears flash and confirmation).
- A2 stage 2 capacity note: "N of your points off this plot". A3 `.sr-only` has `top: 0; left: 0`. A4 stage 1 comments no longer quote a closed-form kT ("measured kT reaches about 4.6 ε at the top of the slider"); a test scans the stage 1 files.
- A5 stage 2: a strictly positive value that rounds to 0.000 prints `< 0.001` with its unit (`printedResult` in `panel.js`); readout says `⟨E⟩ < 0.001 ε`, the calculation line uses `&lt;` (a bare `<` would be eaten by the tests' tag stripper and is wrong HTML style). Rounding test now allows `<` only where the value rounds to zero and requires at least one such state.
- A6 `worstPoint([])` returns null (callers already handled null; tests added for fitOf, scene3 ring, calcLines3). A7 `describePresets` falls back to `key: value`. A8 harness copy of materials carries `pressure`; `verify` takes the constant-pressure line from it (both ways); drift assertion in `test/harness.test.js`.
- A9 units test: the "can never fail" assertion was the exemption guard `!/ε|k|K|%/.test(...) || text === '− 1'` (the second clause is dead and the guard was redundant with an earlier assertion); it is now a function with its own test that it rejects texts with a unit symbol. The count: `MEASURED_PER_STATE` DID count exempted texts (tick labels, "− 1", level numbers). Now two counts per source, `units` (judged by the rule) and `exempt`, each with a floor and a ceiling. Finding: stage 1's figure has no unit-bearing number at all (0 judged per state); its floor rests on exempt counts only. Also removed an assertion implied by the per-source floors.
- A10 stage 1 rounding bound: the bound holds, with the existing 4-decimal printing, up to r = 0.9 (first break 0.90285, gap 0.01015); the skip past 0.83 was conservative. Now a sweep of r from 0.01 to 0.9 (every 0.0001, jittered) asserts one last digit, and a check at 0.90285 shows the bound is not vacuous. The sample test asserts r <= 0.9 instead of skipping.

**Mutation rows.** 71 added to `tools/rows-sim.mjs` (now 303 rows apply in `--dry`): move rule (3), sampling, burn-in and need, fit weight/levels/readiness/n0, four closed forms, THREE_R, pairing gap/boundary/start/next-start/sort/sign, Record handler guard, every printed unit of stages 1–3 (readouts, calculation lines, axis labels, example links, field units), and one or more rows per Part A change. Four old rows re-pointed (units counting x2, stage 2 energy denominator, harness copper). One old equivalent row (cache "shared by all materials" only added an unread key) replaced by a real one. First run: 7 rows too blunt (core solid and formula rows legitimately fail 13–31 tests: `{ max: 35 }`), 2 stage 1 axis-label rows and the u-ordering row MISSED: tests added (stage 1 axis label test, pairCapacities ordering test). All new rows now caught. Existing runner cap/clamp, Record disabled and good-fit rows re-checked: caught. The full audit (`--coverage --strict`) has NOT been run.

**Problems.** macOS `sed -i` needs `''`; a first test I wrote ended in `|| true` (vacuous), caught on re-read and replaced.

**Open / next.** Controller runs the full audit; then final review; browser re-check not needed for these changes except the stage 2 readout at kT < 0.15 ("< 0.001 ε" length) at 800 px.

Sources: Einstein, Ann. Phys. 22, 180 (1907): https://doi.org/10.1002/andp.19063270110 ; Corruccini and Gniewek, NBS Monograph 21 (1960), Table 4: https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph21.pdf ; design spec `docs/superpowers/specs/2026-12-04-einstein-solid-design.md`.

## 2026-12-04 (build, Task 9: energy-sharing stage and hand-off)

**Summary.** Stage 1 ("Share the energy") is built. 400 atoms share energy units by a random rule; the histogram of atoms holding n units settles to a geometric fall-off; the page fits it (`fitRatio` on the sampled histogram only) and computes kT = -epsilon / ln r. The student records (u, kT) points; they appear as squares on stage 1's energy plot, on stage 2's plot ("N of your points" tab badge) and as heat-capacity pairs on stage 3 ("N from your points"). New: `src/runner.js` (fixed-rate runner with injected clock and scheduler, dt clamp, move cap, carry, stale-frame epoch), `src/scene1.js` (grid, histogram, kT plot), `src/controls1.js` (Run/Pause, restart, speed and scale, Record with progress bar, points list), `shareDerive` in `physics.js`, `calcLines1` and `measureText` in `panel.js`, tab badges in `tabs.js`, `n0` added to `fitRatio`. `app.js` now owns one solid and exposes `window.einsteinSolidTest.settle(seed, sweeps, u)`; `?seed=` and `?sweeps=` give a paused, pre-run start.

**Decisions.**
- The temperature is never computed from u: only from the fitted r. No exponential in `solid.js`, no stage 1 theory curve; the classical line u = kT is the only reference, plus a hollow marker at the current fit.
- Record stores the slider's snapped e and a fresh `fitRatio`; the on-screen fit refreshes on events only (frames write bars, dots, fit line, grid, progress), so shown and recorded values agree.
- Only the active stage's figure is rendered. Nothing is created per frame; per-frame writes are cached. The runner runs only on stage 1, unpaused, page visible.
- The energy plot x axis stays 0 to 4 per the ruling; u = 4 has kT about 4.48 (off the axis), so the hollow marker is dropped for e above 3 and an off-plot note appears.
- r exemption in the unit lint is a named per-state entry (two uses per state), not a loosened rule.
- Stage 1 relation test: with r printed to 3 decimals the kit's one-last-digit bound cannot hold for kT at u of 3 or more, so the bound is the one rounding of r explains (slope 1/(r ln^2 r) x 0.0005 + 0.005). Deliberate.
- Run button label is the action it will do (a glyph and the word); it has no aria-pressed (an action, not a choice: removed in fix round 1), `data-paused` only changes its colour.

**Kit generic files and tests edited, and why.** `tools/rows-generic.mjs` (harness export-line rows now include `seedPoints`; module-list row now names `scene1.js`); `test/units.test.js` (`lint()` takes an exempt list; new exemptions for legend, ticks, progress text, badges, `pureR`); `test/harness.test.js` (STAGES keys now 1, 2, 3; stage 1 drift block); `test/app.test.js` (shared `boot.js`; stage 1 now has a calculation and figure); `test/rounding.test.js`, `test/tabs.test.js`, `test/panel.test.js`, `test/physics.test.js`, `test/scene2.test.js`, `test/template.test.js` (additions and stage 1 expectations); `src/scene2.js` (student squares validated, legend entries only when drawn).

**Problems.** (1) The Write tool turns the nbsp escape into a literal character, which the nbsp test forbids; fixed with a replace back to the escape. (2) The hollow marker is off the plot at u = 4; see above. (3) A derive test passed an empty snapshot; share data is built only when a snapshot has `occ`. (4) Plot order changed after the histogram rebuild; tests sort plots by y.

**Verified.** Whole suite green (418 tests, 8 skipped: the kit's snap tests). `node tools/mutations.mjs --dry` applies all 211 rows (13 new for the runner, Record, restart, stage gating, Run label, hollow marker; 9 existing rows re-pointed at moved code). u = 0.05 (seeds 1 to 5): the fit is ready at 60 sweeps, kT about 0.329 against 0.328. Not checked: any browser, layout at 1280 x 720 (estimate: figure ends near y 547, readout near 590, right column near 553), touch, reduced-motion look.

**Open / next.** Browser pass on stage 1 (harness `H.all({ stage: '1' })`, and the "with student points" variants for stages 2 and 3); the mutation audit has not been run on the new rows; Task 10.

**Fix round 1 (review and browser findings).** (A) Below 1100 px the controls row is no longer sticky on stage 1 (`tabsView.stickyRow`, written as `data-sticky` on `#side` by `createTabs`; the browser at 800 x 750 had the row covering 104,548 px squared of the taller figure); the harness now checks `overlapOf(c) === 0` in every sweep state, in the query probes and as `H.all().overlapOk`, at every listed viewport. (B) The energy plot's kT axis is 0 to 5 epsilon, the hollow marker is drawn whenever the fit is ready, the "Off the plot at right" note is gone; points outside (noise) are counted in one note beside the legend. (C) Stage 2 says how many of the student's points each plot left out ("N off this plot", or the full sentence when nothing was drawn); short because the legend rows leave about 130 units, so the "(kT above 4 epsilon)" detail is only in the full energy-plot sentence. (D) Mutation rows for ruling 13 added and each checked with `--only=`; two earlier rows were equivalent mutants (carry guard under the cap; total / 400 equals the snapped e) and were replaced by real ones. (E) The displayed fit (panel numbers, readout, ring) is one fit taken by `refresh()` and renewed every 10 sampled sweeps while running; Record stores exactly it; the readout lost `aria-live`, a hidden `role="status"` element says Settling / Ready to record / Point recorded. (F) Only a new e clears the recorded confirmation and the flash. (G) Focus after a delete: next row, else previous, else Record (Run while Record is disabled). (H) Histogram linear axis fixed 0 to 1 (`scene1YMax` removed). (I) Settling text "Settling: waiting for a steady histogram"; ready text "Each step up multiplies by r = 0.500, so kT = 1.44 epsilon". (J) Run/Pause has a glyph and the action word, no aria-pressed, its own colours (amber while paused). (K) r is printed to 4 decimals above r = 0.6 (not 0.7: at 0.7 with 3 decimals the student's own -1/ln r can be 0.0106 from the printed kT, just over a last digit; at 0.6 the worst is 0.0082, at 0.82 with 4 decimals 0.0066): the rounding test now asserts the student's own calculation is within one last digit (0.01) of the printed kT up to r = 0.83. Kit files touched: `tools/browser-harness.js` (overlap checks), `test/boot.js` (new ids), `test/units.test.js` (note entries).

Sources: fit and kT = -epsilon / ln r from the Boltzmann factor (Schroeder, An Introduction to Thermal Physics, section 6.1: https://en.wikipedia.org/wiki/Boltzmann_distribution); Einstein, Ann. Phys. 22, 180 (1907): https://doi.org/10.1002/andp.19063270110 ; design spec `docs/superpowers/specs/2026-12-04-einstein-solid-design.md` (stage 1).

## 2026-12-04 (build, Task 8: real-solids stage)

**Summary.** Stage 3 ("Real solids") is built. A student picks a material (four buttons, each with a swatch of its marker shape and colour), drags that material's Einstein temperature theta, and sees the model curve against published data, a one-line fit readout under the figure ("Typical miss: 0.55 J/(mol·K), good fit", the source, "Measured at constant pressure"), and a worked calculation at the point the curve misses most. The checkbox "Plot all against T/θ" overlays all four materials, each with its own stored theta, on one axis (0 to 2.5) with the universal curve, the selected material larger, and the student's stage 1 heat capacities as squares at (kT, 3R x C). New: `src/scene3.js` (figure, `SCENE3_TRACKS`), `src/picker.js` (buttons and checkbox), `fitOf`, `MOLAR_DP`, `MOLAR_UNIT` in `physics.js`, `calcLines3`, `fitReadoutLines`, `createFitReadout` in `panel.js`, `TABS_EXAMPLE` and `TABS_CHOICE_BLOCKS` in `tabs.js`, the points store in `app.js` (exported as `APP`). The browser harness is now stage-selectable: `H.install({ stage: '3' })`.

**Decisions.**
- `derive(s)` adds `theta, miss, good, worst, source, pressure, matName` only for the selected material and its own theta field, only when the state has a known `mat` (the stage 2 tests pass states without one). `good` is `isGoodFit` on the slider's own min/max/step (40, 2000, 5, read from the field). `bestMiss` is not computed for the other materials at all, so nothing needs caching.
- The numbers line keeps `3R` as a symbol, as stage 2 keeps `k`; its value is printed beside the dashed line in the figure. The line is evaluated at `d.worst.T`, which is also the ringed point. With an exponential the sign is "≈" in every state of the rounding grid (every material, theta 125 K apart from 40 K, plus 295 K and 2000 K), as in stage 2.
- Fit readout: one element, its lines separated by line feeds (CSS `white-space: pre-line`), class `good` AND the words "good fit" when the fit is within 10 % of the best the slider reaches. Its height is reserved (`min-height`), written only when its text changed (live region).
- Axes: the y range is 0 to 28 for every material and both views (lead's constant-pressure value at 300 K, 26.9 J/(mol·K), is above 3R, so a top at 25 would clip it). Single view x from 0 to the material's `tmax`; all view 0 to 2.5. Points beyond 2.5 are filtered, not clipped. The 3R label sits in the legend above the plot.
- Material colours live in `data.js`; the stylesheet repeats them (`.mat-d` ...) so markers, legend swatches and button swatches share one class, and a template test compares the two.
- "Marker group per material" in the brief is implemented as markers carrying a class `mat-<key>` inside the one plot group (the harness measures only top-level groups).
- The student pairs come from a points store created in `app.js`; recording redraws only stage 3. `APP` is exported (it is `const APP` in the built page) so a test can record points; Task 9's stage 1 records into the same store.
- The example link on stage 3 is `?stage=3&mat=c&thc=240` (copper, theta 240 K: a miss of 0.90 against 0.55 at the best, so it is a start, not the answer). `tabsView` now gives `exampleHref` and `exampleText`; `createTabs` writes them.
- Harness: per-stage configuration `STAGES` (figure id, tracks, sweep lists, probes, floors, clear spot, choice combinations); `configure(stage)` swaps it into `SIM`; `install({ stage })` clicks the stage's tab when it is not showing (a `data:` page has no `?stage=`), then checks. Stage 3 sweeps every material x both views with the selected material's own theta over 40, 295, its best fit, 2000 and others; the choices are set by clicking the real buttons and checkbox.

**Kit generic files and tests edited, and why.** `tools/rows-generic.mjs` (the "calculation is no longer a polite live region" row now names `<div id="calc" aria-live="polite">`, because the fit readout also has an `aria-live` attribute); `test/unit-rule.js` untouched; `test/units.test.js` (new `PURE_NUMBERS_OK` entries: `3R`, the stage 3 axis ticks, the legend line "record points in stage 1 ...", and the data sources as citations; the guard that no exempted text carries a unit symbol now skips citation entries, which instead must equal a `data.js` source: "Gniewek" has a k); `test/harness.test.js` (the install test now expects `install(opts)`, the default stage, and the tab click instead of a refusal alone; its refusal text is kept); `test/tabs.test.js` (stage 3 now has a heading and an example link); `test/panel.test.js` (stage 3 now writes a calculation for a state with a material); `test/app.test.js` (stub page ids; stage 3 now has a calculation); `test/template.test.js` and `test/physics.test.js` (additions only); `src/styles.css`, `src/index.template.html`, `build.js` (module list).

**Problems.** (1) My first hand-check of the worst point for copper at 240 K said 100 K; the real one is 40 K (model 2.24, measured 3.81), found when the test failed, and rechecked by hand. (2) The unit lint rejected the citation strings and the legend line; fixed with narrow whole-string entries, not by loosening the rule. (3) A test measured marker radii from rounded path corners and saw two sizes; it now rounds to 0.1. (4) At 800 px wide the material buttons wrapped to two rows and the sticky row covered the bottom of the figure by 9 px; button text is now 13 px with tighter padding, one row, and the overlap is 0. (5) The generic mutation rows pointed at the `window.H = {...}` line, so the new exports (`configure`, `STAGES`) are added in separate statements.

**Checked in a browser (the pane, page served over http).** Harness at 1280 x 720: stage 3 sweep 59 states, 0 violations, sensitivity flagged, budget ok (page height 720), 4 query probes clean; stage 2 on the same page still 164 states, 0 violations, budget ok. At 800 x 750: stage 3 sweep clean, sensitivity flagged; `fits` is false (the page may scroll at that width, as for stage 2) and the sticky row no longer overlaps the figure. Not checked: touch, Safari/Firefox, the long source line at a narrower figure.

**Fix round 1.** The best reachable miss is now scanned once per material (lazy `Map` in `physics.js`, counter `physicsBestScans()`), and `good` uses the shared rule `isGoodMiss`/`GOOD_FIT_SHARE` in `einstein.js` (also behind `isGoodFit`); a test pins `good` equal to `isGoodFit` over a theta grid and no rescan on later calls.
**Fix round 1 (legend).** In the all view only pairs inside the axes are drawn and counted: pairs that are all off the plot give the legend line "your points are off this plot", not "your solid".

**Open / next.** Task 9 (stage 1: grid, Run/Pause, recording into the `APP.points` store, tab badges). The mutation audit has not been run on the 41 new rows (`node tools/mutations.mjs --dry` applies all 195). The stage 3 readout and the unit lint treat all four materials as constant-pressure data; a material without `pressure` would lose the third line and the harness check for it (`verify` in the harness hard-codes that line).

Sources: data and citations in `src/data.js` (Einstein, Ann. Phys. 22, 180 (1907), p. 190: https://doi.org/10.1002/andp.19063270110 ; Corruccini and Gniewek, NBS Monograph 21 (1960), Table 4: https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph21.pdf); the design spec, `docs/superpowers/specs/2026-12-04-einstein-solid-design.md` (stage 3, rules 6 and 16).

## 2026-12-04 (build, Task 7: tabs, choices and link presets)

**Summary.** The page now has three stage tabs ("1. Share the energy", "2. One oscillator", "3. Real solids") and the inputs that are not sliders. `src/choices.js` holds `CHOICES` (stage, mat, all, speed, scale; string values, the first value of `mat` from `MATERIALS`), `choiceSnap` (an unknown value becomes the default), `STAGE_NAMES`. State stores FIELDS and CHOICES keys, adds `setChoice`, and `set()` takes both. Links accept every choice key and the two test parameters `seed` and `sweeps`. `src/tabs.js` has the pure `tabsView(s)` and `tabsBlockShown(block, s)` plus `createTabs(parts, state)`. Only `stage` has a control (the tabs); mat, all, speed and scale are stored and preset-able, their buttons come later. Stages 1 and 3 have no figure or calculation yet and stay empty (no placeholder text).

**Decisions.**
- Default `stage` is '1' as the brief says, so the template starts on stage 1 (its section and tab shown, example link hidden) and the harness and any stage 2 test load `?stage=2`.
- `reset()` keeps `stage` and restores every field and every other choice, one notification only if something changed.
- A choice value not in its list is rejected with the kit's echo-and-note treatment (capped at 40 characters, listed in `ignored`, e.g. `stage=7 (use one of 1, 2, 3)`), so the brief's "rejected" list is the kit's existing `ignored` array. `seed` and `sweeps` come back as `test: { seed, sweeps }`, whole-number text only, `sweeps` clamped to 0..2000, never in notes or in `ignored`.
- The "From the link" note names a stage in words ("stage 2: One oscillator") and a material by its `MATERIALS` name, never by its URL key; all link text reaches the DOM through `textContent` only.
- Each FIELDS entry now says its `stage` (strings) and, for the four theta sliders, its `mat`. One source for the template's `data-stage` / `data-mat`, the visibility function and the tests; the template test checks the markup against FIELDS.
- Slider blocks got ids `ctl-<id>`, the heading `calc-title`. The calculation heading is "Calculation" for stages 1 and 3 and the old long heading for stage 2. The example link now reads `?stage=2&t=0.3` and shows for stage 2 only. `.more[hidden]` needed its own CSS rule (`.more` sets display).
- Tab keys: Enter and Space select (preventDefault, so the button's own click is not a second change); ArrowRight/ArrowLeft move selection and focus and wrap; Home and End go to the ends. Tabs have hover, active, focus-visible and selected styles.
- Harness: `SIM.stage = '2'`; `install` refuses with a clear message when the figure's section is hidden; the query-probe iframes get `stage=2` added when the probe's query has none.

**Kit generic files edited, and why.** `src/state.js` (the store now holds choices), `src/presets.js` (choices and test parameters), `src/fields.js` (table entries gain `stage`/`mat`; doc comment), `test/state.test.js`, `test/presets.test.js` (the generic "only FIELDS" checks now say FIELDS and CHOICES, same assertions kept plus choice cases; `EMPTY` gains `test`), `test/stub-dom.js` (`focus()` records calls), `test/units.test.js` (three `PURE_NUMBERS_OK` entries: the stage numbers in the tab labels), `test/template.test.js` (the two stage-2-is-default tests now derive what is shown from the default choice instead of hard-coding stage 2), `test/harness.test.js` (the "first .zl is hidden" premise now says the first block belongs to a stage other than the harness's; new stage test), `tools/rows-generic.mjs` rows whose find text changed (state.js notify-on-change, compare-first-field, batch notify-once, reset restores nothing; presets.js "From the link" line) and `tools/rows-sim.mjs` (two template rows). New rows (not run: the audit is the controller's): state.js choice rows, presets.js choice/seed/sweeps rows, tabs.js rows.

**Problems.** First template edit script used `str.rindex(sub, at)` (the second argument is a start, not an end) and found the wrong block; fixed with `rindex(sub, 0, at)`. The unit lint saw the stage number in a tab label as a bare number; the entries in `PURE_NUMBERS_OK` match the fragment, not the whole string (the lint prefixes `text: `).

**Open / next.** Material buttons, all-materials toggle, speed and scale buttons, Run/Pause, stage 1 and 3 figures and calculations, point counts in `tab-N-sub`. The harness and a visual check of the tab row at 800 x 750 and 1280 x 720 need a browser (not run here). The mutation audit was not run (a dry run applies all 154 rows).

Source for the physics is in the design spec, `docs/superpowers/specs/2026-12-04-einstein-solid-design.md` ("Moving between stages", rule 9 on URL presets, rule 14 on `seed` and `sweeps`).

## 2026-12-04 (build, Task 6: one-oscillator stage replaces the toy)

**Summary.** The kit's toy (block on a spring) is gone; the built page `dist/einstein_solid.html` is stage 2 (one oscillator): a ladder n = 0 to 8 with bars and percentages and a dashed kT marker, plots of average energy and heat capacity against kT, a readout line, and the worked calculation. New: `src/scene2.js`, `derive` in `src/physics.js`, stage 2 in `src/panel.js`, six slider blocks in the template (`e` stage 1, `t` stage 2, four theta blocks stage 3; blocks of other stages are `hidden` but wired), three figure sections `#stage-1/2/3` with `#fig-1/2/3` (only `#fig-2` filled). Old `dist/block_on_spring.html` removed. Suite 214 tests green; two builds byte-identical, 63 775 bytes.

**Precision script** (every kT 0.05 to 4 in steps of 0.05, 80 values; error = |exact value of the line, from the printed kT, minus the printed result|):
- 2 decimals: largest error 4.85e-3 for <E> (kT 1.5 epsilon), 4.95e-3 for C (kT 2.35).
- 3 decimals: 4.95e-4 for <E> (kT 3.7), 4.97e-4 for C (kT 1.35).
- 4 decimals: 4.97e-5 for <E> (kT 0.85), 4.98e-5 for C (kT 2.9).
Every error is below half the last digit, so the kit's "off by at most one last digit" criterion holds at kT everywhere at any of the three; the sign is always the approximate one (no kT gives an exact match with an exponential). **Chosen: 3 decimals** for <E> and C (`MEAN_DP`, `CAP_DP`), 1 decimal for percentages. Reason: the brief's hand values (0.582, 0.921), and 3 decimals show <E> down to kT about 0.15 epsilon. Below that <E> prints 0.000 (true value 2e-9 at kT = 0.05); that is honest, shown with the approximate sign. `test/rounding.test.js` RELATIONS `expect: '≈'` for both lines.

**Label placement** (also in the header of `src/scene2.js`): level labels `n = j` right-aligned at x = 78, left of the ladder; the ladder is ONE top-level `g` (rungs and bars) spanning x 88 to 264, and the kT marker is a top-level dashed `line` in the same span; the `kT` label sits at x = 270 (its own gutter, follows the marker's height); percentages left-aligned at x = 300; plot y labels at x 396 to 412, tick labels to x 464, frames from x = 470 (470 wide, two 190 high frames at y = 54 and 354); legends in two rows above each frame, placed one entry at a time; headings top left; the note under the ladder at y = 584. Harness clear spot (380, 590). Not yet checked in a browser.

**Decisions.**
- Pure-number exemption: `blankPureNumbers`/`bareNumbers(str, exempt)` in `test/unit-rule.js` plus `PURE_NUMBERS_OK` (entries `{ text, whole, why }`) in `test/units.test.js`: the denominator's "- 1", the nine level labels `n = 0..8` (fragment entries), and axis tick labels 0, 0.5, 1, 2, 3, 4 (`whole: true`, their unit is in the axis label). An entry never applies when a unit follows its number; a test checks every entry is used and that removing any makes the lint fail. `NON_ASCII_NUMERIC_OK` kept only for the square.
- Units added: epsilon, k, K, percent, kelvin, J/(mol K) and aria words (UNITS, UNIT_WORDS); the toy units are gone. k has no aria word (no input uses it).
- Mark labels on the sliders start at their value (CSS `transform: none` by id) instead of being centred: at 24 % of the scale a centred label would run into the left end label.
- Two-column layout from 1100 px (figure left, controls and calculation right) so a 1280 x 720 window shows figure, kT slider and calculation together; narrower keeps the kit's sticky bottom row. At 800 wide the page scrolls.
- Harness tracks: both plot markers' x follow kT (linear), the ladder marker's y follows kT (linear); the markers' heights on the plots are not tracked (an independently written exp formula could not equal scene2.js exactly).
- Harness grid: `test/harness.test.js` requires both ends of every input, so the five inputs stage 2 does not draw get their two ends only (not just their defaults); kT gets 0.05, 0.3, 1, 2.5, 4.

**Kit generic files edited.** `test/grid.js`: added `GRID_MAX_BY_KEY` (the five undrawn inputs sample 2 positions) because the cartesian product of six inputs at 21 values is 85 million states; now 16 896. `test/unit-rule.js`: UNITS, UNIT_WORDS, exemption mechanism. `test/units.test.js`, `rounding`, `physics`, `panel`, `app`, `harness`, `template` tests: ids `fig-2`, `stage-2-readout`, scene2, sample units in the rule's self-tests (m replaced by epsilon). `tools/rows-generic.mjs`: one row's module name `scene.js` to `scene2.js`. `tools/rows-sim.mjs`: toy rows replaced by 24 stage 2 rows (all find strings occur once; the audit itself was not run). `src/svg.js` palette replaced.

**Problems.** The session restarted mid-task with the tests half-updated; resumed from the uncommitted tree. Tests were written after the implementation here (heavy kit rewiring); each new test's teeth were checked by three deliberate mutations (ladder scale, squared term, percent floor), each failing the suite.

**Fix round 1.** The browser run showed `sensitivity.flagged` false: the harness planted its span in the first `.zl`, which is in the hidden stage 1 block (no layout box), so `padCaught` was false. `tools/browser-harness.js` now plants into the first rendered `.zl`, `checkPage` checks only rendered groups and elements, and reports a violation (and a `groups` count) when no rendered group exists; `test/harness.test.js` pins this in the source.

**Open.** Run the browser harness at 800 x 750 and 1280 x 720 and calibrate; check the layout by eye. Later tasks: tabs, stage 1 and 3 figures, recording, full mutation audit.

## 2026-12-04 (build, Task 5: SVG plot helper)

**Summary.** Added `src/plot.js` (`createPlot`, `plotTick`, layout constants) and `test/plot.test.js`; `build.js` MODULES lists `plot.js` right after `svg.js`; default plot rules appended to `src/styles.css`. Nothing in the page uses it yet.

**Decisions.**
- The harness measures only top-level `g` and `text.t`, so a plot is ONE top-level `g.g.plot` (frame, grid, curves, lines, markers) and every text (ticks, axis labels, legend labels) is a direct child of the svg, outside the frame. Legend swatches are separate top-level `g.g.legend`.
- Curves drop samples that are non-finite or outside `yRange` (and values <= 0 for logY), splitting the path at each gap; no `clipPath`. Lines are clipped to the frame geometrically; markers outside the ranges return null.
- `PLOT_MARGIN_LEFT` and `PLOT_MARGIN_BOTTOM` tell callers how much room to leave round the frame. `legend(items, x, y, stacked)` takes a position (the brief omitted it).
- `plotTick` prints 3 significant digits, U+2212 minus, never negative zero.

**Fix round 1.** `clear()` now uses `parentNode` (real DOM); the stub maintains `parentNode`; a test poisons `.parent` to guard it; minus sign written as an escape.

**Problems.** One test selected x tick labels by y position and caught the y tick labels too; it now selects by text anchor.

**Open.** Later tasks draw the real graphs; the browser harness check of text and frame overlap happens once a figure uses the helper.

## 2026-12-04 (build, Task 4: recorded points and pairing)

**Summary.** Added `src/points.js` (pure module) and `test/points.test.js`; `build.js` MODULES now lists `points.js` right after `einstein.js`.

**Decisions.**
- `createPoints()` keeps one kT per u (recording at an existing u replaces it); `list()` returns fresh copies sorted by u; `record` ignores a non-finite u or kT silently (no entry, no notification); `remove` of an absent u and `clear` of an empty store do not notify.
- `pairCapacities` sorts by kT, pairs the lowest point with the first point at least `PAIR_MIN_GAP` (0.15) above it, then continues from that upper point. Passed-over points and any unpaired tail go in `skipped` (as u values). C = du / dkT, reported at the midpoint kT.
- The gap is compared with a 1e-9 tolerance so points exactly 0.15 apart pair; equal-kT points never pair (no division by zero).

**Checks.** The brief's five-point example gives skipped [0.1] and three pairs at the stated values. Full suite and build green.

**Open.** Later tasks wire the store into the page and plot the pairs.

## 2026-12-04 (build, Task 3: random solid and fit)

**Summary.** Added `src/solid.js` (seeded mulberry32 `createRng`; `createSolid` with `setTotal`, `equalize`, `step`, `snapshot`; 400 oscillators) and `fitRatio` / `FIT_LEVELS` in `src/einstein.js`, with `test/solid.test.js` and new cases in `test/einstein.test.js`.

**Decisions.**
- `solid.js` models energy sharing only (no exponential, logarithm, power or temperature; a source-guard test enforces it). All fitting is in `einstein.js`.
- Move rule: donor and recipient drawn independently (same index allowed); a donor with nothing is a rejected move, which still counts. A sweep is 400 moves; the level histogram is added once at the end of each completed sweep, from sweep 31 after any `setTotal` or `equalize`, so `step()` over many sweeps samples at every sweep boundary.
- `fitRatio`: weighted (by count) least squares of ln(count) on n for n < 16 with count > 0; `r = e^slope`, `kT = -1/slope`. Not ready if fewer than 30 sampled sweeps, fewer than two occupied levels, or slope >= 0.
- `build.js` MODULES puts `solid.js` before `einstein.js` because `einstein.js` imports `SOLID_NEED` and the bundle is one concatenated scope.

**Checks.** Seed 12345, 330 sweeps, fitted kT within 0.7 % of exact at all eight energies (0.05 to 4 units per oscillator), inside the 2 % bound. Full suite 192 tests green, build green.

**Open.** Later tasks wire the solid into the page and the ratio read-out.

## 2026-12-04 (build, Task 1: published data)

**Summary.** Added `src/data.js` with cited heat capacity tables for all four materials, and `test/data.test.js`.

**Where each value was read.**
- Diamond: the table on p. 190 of A. Einstein, Ann. Phys. 22, 180-190 (1907), read from a scan of the paper. Twelve rows, T = 222.4 to 1258.0 K, c in cal per gram-atom per degree; these are H. F. Weber's measurements, which Einstein says he took from the Landolt-Boernstein tables. Converted with 1 cal = 4.184 J.
- Aluminium, copper, lead: Table 4 (pp. 7, 8, 9) of Corruccini and Gniewek, NBS Monograph 21 (1960), read from the page images of the NIST scan and cross-checked against the scan's embedded text. c_p in J/(g K), multiplied by molar mass (26.982, 63.546, 207.2 g/mol). The monograph states about 0.2 percent accuracy above 40 K.
- Values are stored as printed with one factor per material, so each can be checked against its page.

**Decisions.** Diamond uses Einstein's 1907 table and not the monograph's modern diamond table (10 to 300 K), because the monograph stops at T/θ of about 0.23 and never shows the approach to 3R. All four are constant-pressure data. A subset of the monograph's rows was taken for each metal (12 to 14 points, about 0.1 θ to past θ); no row was altered.

**Problems.** The Princeton Einstein Papers site and Wikisource did not serve the paper to an automated fetch; the Annalen scan from a university mirror did. The mockup's diamond numbers turned out to match the paper; its Al, Cu, Pb placeholders were not used.

**Problem found after the first commit.** The first data commit was made with the build red: `build.js` rejects any external URL in the page, and the materials carried a `url` field; a shell pipe hid the failing exit status. Fixed in the following commit by dropping `url` (the page prints the citation text; links live here and in the README). Build and all 174 tests green after the fix.

**Checks.** Sanity against JANAF values found by search: Cu 100 K 16.01 vs 16.14 here, Al 298 K 24.2 vs 24.34 at 300 K, Pb 200 K 25.87 vs 25.90.

**Sources.**
- https://doi.org/10.1002/andp.19063270110
- https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph21.pdf
- https://janaf.nist.gov/tables/Cu-001.html

## 2026-12-04

**Task 2 (closed-form physics).** Added `src/einstein.js` (THREE_R, meanEnergy, heatCapacity, levelProb, molarC, rmsMiss, bestMiss, isGoodFit, worstPoint) with `test/einstein.test.js`, and listed it in `build.js` MODULES after `format.js` (data.js does not exist yet; whoever adds it slots it in). Decisions: `meanEnergy` uses `expm1`; `heatCapacity` and `levelProb` are written with e^(-1/t) so tiny t underflows to 0 rather than overflowing. Points are `[[T, C], ...]` as in the plan's data format. `rmsMiss` of an empty list is 0.

**Summary.** Brainstormed simulations for the Einstein calculation of specific heat (first topic of the undergraduate solid state course) and built a working three-stage mockup, `einstein_solid_mockup.html`.

**Decisions.**
- Students have had no stat mech, so the Boltzmann factor cannot be assumed. Stage 1 lets it emerge: 400 oscillators, random one-quantum transfers (random donor, random recipient, move only if donor has a quantum; this chain is symmetric so it samples microstates uniformly). Temperature is defined from the fitted ratio between successive occupation fractions, ratio = e^(-ε/kT).
- Students drive the simulation themselves in class.
- Todd chose a single page with three stages (option B) over three separate pages or editable code. Stages: (1) share the energy and measure kT, (2) one-oscillator level ladder with <E> and C curves, (3) fit θ_E to measured C(T) and collapse onto T/θ_E.
- My calls, not yet confirmed by Todd: tabs are freely navigable rather than locked; guiding questions live on a paper worksheet, not in the page; 740 px column for a Canvas iframe; zero-point energy omitted (noted on page); recorded stage 1 points carry forward, and C comes from finite differences between adjacent points.
- Energy slider runs 0.05 to 4 ε per atom. The original minimum of 0.25 only reached kT = 0.62 ε, where C is still 0.87 k, so students would never have seen freeze-out in their own data.

**Checks run.** Fitted kT against exact 1/ln(1+1/n̄) for n̄ = 0.05 to 4, 300 sweeps each: all within 0.6 %. Finite-difference C within about 1.5 % of the Einstein formula. All three stages render with no console errors.

**Problems.** A first test showed 5 to 9 % bias in fitted kT; cause was the test calling step() with 400 sweeps at once, so one snapshot was averaged 370 times. Not a fault in normal running (at most 4 sweeps per frame).

**Open questions / next steps.**
- Todd to review the mockup.
- Stage 3 data for Al, Cu, Pb are PLACEHOLDER values from memory and must be replaced with sourced tables. Diamond values are Weber's data as tabulated by Einstein (1907), converted from cal to J, also from memory: verify against the paper.
- The mockup is throwaway. The real build should follow the building-physics-simulations kit (derive-only state, SVG fixed viewBox, harness, mutation audit) in `teaching_physics/apps/`, after a spec Todd approves.
- Not done: layout harness, unit lint, viewport checks at 1280×720, keyboard/aria review.

**Later the same day: spec written.** Todd approved the three-stage flow from the mockup. Spec: `docs/superpowers/specs/2026-12-04-einstein-solid-design.md`, mockup moved beside it. A builder-check subagent returned seven questions; six settled as calls 13 to 18 (kit fit, seeded testing, timing and defaults, good-fit rule, histogram storage, minimum data set), one left for Todd (may stage 3 data come from a cited secondary compilation). Problem: moving the session into the teaching_physics folder was denied by the permission classifier, so the spec lives in the session folder for now; the real app folder `apps/einstein_solid/` is not created. Note that teaching_physics is a shared checkout on branch `sim/joint-explode` with other uncommitted work; each app is its own repo, so the new app must `git init` in its own folder and leave the parent tree alone. Todd then answered: cited secondary compilations are acceptable for stage 3 data; spec updated (physics rule 6). Todd approved the spec and granted access to `teaching_physics/apps`. Created `apps/einstein_solid/` from the kit as its own repository (the parent checkout was not touched); spec, mockup and this notebook copied in. Kit toy verified green before any edit: 157 tests pass, built with Node 22.23.2 (the default `node` on this Mac is 26, which the kit does not pin; use the Homebrew node@22 binary). Build plan written: `docs/superpowers/plans/2026-12-04-einstein-solid.md` (11 tasks; local only, ignored by git like the spec). Two rulings made while planning: the θ_E mark is 295 K, not the spec's 293 K, because the 5 K slider step cannot reach 293; each material gets its own θ_E field so the kit's generic slider and preset code stays unedited. Next: Todd reviews the plan; Task 1 (sourcing the data) gates the rest.

**Sources.**
- A. Einstein, "Die Plancksche Theorie der Strahlung und die Theorie der spezifischen Wärme", Ann. Phys. 22, 180 (1907): https://doi.org/10.1002/andp.19063270110
- T. A. Moore and D. V. Schroeder, "A different approach to introducing statistical mechanics", Am. J. Phys. 65, 26 (1997): https://doi.org/10.1119/1.18490
