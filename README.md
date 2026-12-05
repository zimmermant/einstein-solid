# Why do cold solids stop absorbing heat? The Einstein solid

A teaching simulation for an undergraduate solid state physics course. The student shares energy among 400 atoms, watches one oscillator, then fits real solids.

Live: https://zimmermant.github.io/einstein-solid/ (the root page redirects to the simulation and drops any `?...` parameters, so a preset link must point at `https://zimmermant.github.io/einstein-solid/dist/einstein_solid.html?...`). Source: https://github.com/zimmermant/einstein-solid

Or open `dist/einstein_solid.html` in any browser. It is one self-contained file (about 140 KB): no server, no network, no external URL.

## The three stages

1. **Share the energy.** 400 atoms pass energy units at random; the page fits the settled histogram, measures kT, and the student records (u, kT) points.
2. **One oscillator.** Energy ladder, chance of each level, and the quantized curves for ⟨E⟩ and C against kT, with the recorded points drawn on them. Each heat-capacity square is the slope between two neighbouring points, shown as a chord on the energy plot, midpoint above the square.
3. **Real solids.** Pick diamond, aluminium, copper or lead, drag its Einstein temperature θ, and compare the curve with published data.

**How long the measurement takes.** A new u starts the solid from equal shares. It discards a burn-in, then samples the same number of sweeps (one sweep is 400 moves) before the first fit: each is `round(30 × max(1, (1 + u)² / 4))` sweeps with u = total energy / 400 when the measurement starts. That is 30 each (60 in all) up to u = 1, 68 each at u = 2, 120 at u = 3, 188 at u = 4 (376 in all). The solid relaxes more slowly the more energy it holds (about 90 sweeps near u = 4), and 30 + 30 sweeps read kT about 7 % high there (measured; about 1.4 % after the longer settling). The wait is about 4 s at Medium for u up to 1 and about 25 s at u = 4; at Fast it is under 2 s at u = 4. The progress bar and "settling 23 of 376" use the real total. Once ready, the displayed fit renews every 10 sampled sweeps. (Instructor decision, 2026-12-04.)

**"Closest this model gets".** On stage 3 the fit readout says so when the typical miss is within 2 times the best miss any slider position reaches (`GOOD_FIT_SHARE`). The window holds at least 5 slider steps for every material.

## The controls

| Control | What it does |
|---|---|
| **Stage tabs** | 1, 2, 3. Arrow keys move between them. |
| **Energy units per atom u** | Stage 1. 0.05 to 4 ε, step 0.05 ε. A new u restarts the measurement. |
| **Run / Pause, Restart, speed, scale** | Stage 1. The page loads paused: press Run to start. Slow, medium, fast; linear or log histogram axis. |
| **Record** | Stage 1. Enabled when the fit is ready; stores the fit on screen. Rows can be deleted. |
| **Temperature kT** | Stage 2. 0.05 to 4 ε, step 0.05 ε. |
| **Material buttons, "Plot all against T/θ"** | Stage 3. One material, or all four on one axis. |
| **Einstein temperature θ** | Stage 3, one slider per material. 40 to 2000 K, step 5 K. |
| **Reset all sliders** | Restores every slider and choice except the stage. Recorded points stay. |

Every number on the page carries its unit, joined by a no-break space (U+00A0), and a real minus sign (U+2212) is used; `-0` never appears.

## URL presets

| Key | Input | Range, step, unit |
|---|---|---|
| `stage` | stage tab | `1`, `2`, `3` |
| `mat` | material (stage 3) | `d` diamond, `a` aluminium, `c` copper, `p` lead |
| `all` | plot all materials | `0`, `1` |
| `speed` | stage 1 speed | `slow`, `medium`, `fast` |
| `scale` | stage 1 histogram axis | `linear`, `log` |
| `e` | energy per atom u | 0.05 to 4, step 0.05, ε |
| `t` | temperature kT | 0.05 to 4, step 0.05, ε |
| `thd`, `tha`, `thc`, `thp` | θ of diamond, aluminium, copper, lead | 40 to 2000, step 5, K |

`dist/einstein_solid.html?stage=3&mat=c&thc=240` presets the page. Values snap exactly as the sliders do; a change you could see is reported in a note under the title ("Adjusted: ..."), and a value that is not a number is ignored with a note ("Ignored: ...").

Test-only parameters (never reported to a student): `seed=N` starts a fixed random sequence; `sweeps=K` (at most 2000) runs K sweeps of 400 moves each before the first draw and, like every load, starts paused. `?seed=1&sweeps=70` gives a settled stage 1 with Record enabled at the default u = 1; at u = 4 use at least 376 (`?e=4&seed=1&sweeps=400`).

## Run, build, test

Node 22 is required (the tests are not run with a newer major). If your default `node` is another version, set `NODE` to a Node 22 binary.

```
NODE=node                               # a Node 22 binary (a path if `node` on your PATH is another version)
$NODE build.js                          # writes dist/einstein_solid.html from src/ (byte-identical on every run, under 250 000 bytes)
$NODE --test test/*.test.js             # the tests (use the glob, never the directory)
$NODE tools/mutations.mjs --dry         # every mutation row applies and parses (seconds)
$NODE tools/mutations.mjs --only=TEXT   # only the rows whose file or name contains TEXT
$NODE tools/mutations.mjs --coverage --strict    # the mutation audit (slow: run rarely)
```

The audit breaks one behaviour per row and requires the suite to fail. A row that survives is a missing test or an equivalent mutant: see the header of `tools/mutations.mjs`.

### Stage 1 test hook

`window.einsteinSolidTest.settle(seed, sweeps, u)` reseeds the solid, sets u (snapped), restarts from equal shares, runs `sweeps` sweeps (at most 2000) paused, and redraws. A test never waits on the real-time runner. A `data:` page has no `?seed=`, so the harness uses this hook.

### Browser harness

`tools/browser-harness.js` needs a real layout engine, so node does not run it. Serve the folder and open the page:

```
python3 -m http.server 8765        # in this folder; check the port is free first
```

Open `http://localhost:8765/dist/einstein_solid.html` at 1280 x 720 and at 800 x 750, reload, then paste into the page (console or the browser tool):

```
eval(await (await fetch('/tools/browser-harness.js')).text()); H.install({ stage: '1' }); H.all({ stage: '1' })
```

- `H.install({ stage })` takes the stage's configuration and checks it. From a `data:` or `file:` page there is no `?stage=`, so the harness switches stage by clicking the tab.
- `H.all({ stage, points })` runs every check of one stage; `points: 5` first records five points through the real Record button, so stages 2 and 3 are checked with the student's points drawn. Run each stage with 0 and with 5 points.
- `await H.queries()` loads the page with query strings (asynchronous). Pass: `violationCount` 0.
- `H.all()` is synchronous. Pass: `sweep.violationCount` 0, `sensitivity.flagged` true, `overlapOk` true at every size, `budget.ok` true (it may be false at 800 wide, where the page scrolls).

## Embedding

```html
<iframe src="https://zimmermant.github.io/einstein-solid/dist/einstein_solid.html" width="800" height="760" title="Why do cold solids stop absorbing heat? The Einstein solid" style="border:0"></iframe>
```

The root `index.html` redirect (if you keep one) drops any `?...` query string, so a link with URL presets must point at the full `dist/einstein_solid.html?...` address, not at the folder.

## Source

Data (the built page prints the citation as text and holds no URL):

- Diamond: A. Einstein, "Die Plancksche Theorie der Strahlung und die Theorie der spezifischen Wärme", Ann. Phys. 22, 180–190 (1907), https://doi.org/10.1002/andp.19063270110 . The table on p. 190 holds H. F. Weber's diamond measurements.
- Aluminium, copper, lead: R. J. Corruccini and J. J. Gniewek, "Specific Heats and Enthalpies of Technical Solids at Low Temperatures", NBS Monograph 21 (1960), Table 4, https://nvlpubs.nist.gov/nistpubs/Legacy/MONO/nbsmonograph21.pdf . The values are c_p.

Physics: the Boltzmann factor and the fit kT = −ε / ln r (Schroeder, An Introduction to Thermal Physics, section 6.1); the Einstein model as in the 1907 paper.

## Known limits

- The data are measured at constant pressure; the model is constant volume. Lead rises above 3R for that reason.
- The Einstein curve falls too fast at low T. Real solids follow T³ there; that is the Debye model, not covered.
- Stage 1 temperatures carry sampling noise of a few percent.
- Zero-point energy is left out; only the energy above it is counted.
