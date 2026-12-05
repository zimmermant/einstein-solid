// Browser verification harness for dist/<page>.html. Not part of the build and not run by node: it needs a real
// layout engine (getBoundingClientRect, getScreenCTM, computed styles).
//
// Serve the project folder over http so the built page and this file share an origin (any static server, on a port
// nothing else uses: check with `lsof -iTCP:8765` first):
//
//   python3 -m http.server 8765        (run in the project folder)
//
// Open http://localhost:8765/dist/<page>.html in a window of one of the sizes in SIM.viewport, RELOAD, then paste into
// the page (console, or the browser tool's JavaScript executor):
//
//   eval(await (await fetch('/tools/browser-harness.js')).text()); H.install(); H.all()
//
// The harness checks ONE STAGE at a time. H.install() checks stage 2 (the default); H.install({ stage: '3' }) checks stage 3: it
// takes that stage's configuration (STAGES below) and, when the stage is not showing, clicks its tab itself (a page loaded from a
// data: URL has no ?stage= to say it). H.all({ stage: '3' }) does the same and then everything else. A later stage is one more entry
// in STAGES (see the stage 3 entry for the shape).
//
// STAGE 1 (share the energy) is driven through the page's test hook, window.einsteinSolidTest.settle(seed, sweeps, u) (a data: URL has no ?seed=):
// each state pauses the run, reseeds, sets e and steps `sweeps` sweeps, then clicks the real scale button; recorded points are made by clicking the
// real Record button at several u. H.install({ stage: '1' }); H.all({ stage: '1' }).
// STAGES 2 AND 3 WITH THE STUDENT'S POINTS: H.all({ stage: '2', points: 5 }) first goes to stage 1 and records 5 points through the real Record
// button (H.seedPoints(5) does only that), then runs every check of the stage with those points drawn. Run each stage with points 0 and points 5.
//
// H.all() is SYNCHRONOUS (no await). Pass = sweep.violationCount 0, sensitivity.flagged true, budget.ok true, and overlapOk true at EVERY size
// in SIM.viewport (the controls row never covers the figure; budget.ok may be false at 800 wide, where the page scrolls, so overlapOk is checked on its own).
// Run it once per budget in SIM.viewport (resize the window, RELOAD, install, all). Probes that load the page with a
// query string are asynchronous: `await H.queries()` (pass = violationCount 0).
//
// THE RULES (what the checker sees, and what it cannot)
//   | element        | rule |
//   | texts          | only `text.t` (SVG text with class t) is measured for position; nested `tspan`s count only for rule 6 |
//   | graphics       | only TOP-LEVEL elements with class g are measured; a g inside another g is invisible to it, so put every |
//   |                | graphic in a top-level g (a `rect.g`, `line.g`, `polyline.g` or a `g.g` group) |
//   | arrow          | a `g` whose FIRST child is a `line`; a group that starts with a path or circle is never an arrow |
//   | pc             | `.g.pc` marker circles are tested only against arrows (rule 4); nothing else treats them specially |
//   | 12 px          | rule 6 = computed font-size x the figure's scale >= SIM.minTextPx. It cannot judge glyph size: subscript |
//   |                | digits (₁ ₂) pass at 12.3 px but draw visibly smaller. Look at them yourself |
//   | overlap        | two boxes overlap only if the intersection exceeds 0.5 viewBox units in x AND in y |
//   | floors         | fewer texts or top-level g than SIM.floors is itself a violation (a renamed class cannot pass vacuously) |
//   | tracks         | an element's painted cx, cy, width or height must equal origin + pxPerUnit x its input, or want(state) (SIM.tracks) |
//   | page text      | in #calc and #controls every element must compute to >= SIM.minTextPx (HTML sub included); children of each |
//   |                | .zl (scale labels) and .ctl-head must not overlap each other (checkPage) |
//   | BLIND SPOT     | every box is a bounding RECTANGLE: a curve or a diagonal arrow claims its whole rectangle, so put labels outside |
//   |                | it (a margin gauge line works) or split the curve into short segments |
//   | BLIND SPOT     | colour-only ties and label-to-graphic association are not checked; neither is overlap between HTML elements |
//   |                | other than the two groups above, nor glyph size |
//   | BLIND SPOT     | `ask` probes are normalised by the browser's range input before the app sees them: for a field without snap |
//   |                | they test the browser, not fieldSnap. Only `query` probes reach the app's snapping |
//   | clearSpot      | where sensitivity() plants its faults: checked empty in the default state only |
//
// What each phase proves
//   install      the figure renders >= SIM.minFigPx wide (getBBox / rect metrics are untrustworthy in a collapsed
//                pane, so it REFUSES below that); stores element references.
//   sweep        drives the REAL page: clicks the reset button, then sets each slider with an `input` event (no
//                keydown, so pointer-style input), over the cartesian product of SIM.grid (every input's list) and
//                the `ask` probes in SIM.probes (off-step or out-of-range values whose snapped result is `expect`).
//                After each state it verifies the drive worked (sliders, readouts), that every SIM.tracks element is
//                painted where the state says, and runs checkFigure. A key missing from a probe means "the default".
//   queries      (async) for each SIM.probes entry with a `query`: loads the page in a hidden same-origin iframe of the
//                window's size with that query string, so states only a link can produce (a degenerate state, the
//                longest preset note, a rejected echo) get the same checks, plus the budget.
//   checkFigure  1 every text lies inside the viewBox; 2 no two texts overlap; 3 no text overlaps a graphic;
//                4 no arrow overlaps a marker circle; 5 every graphic lies inside the viewBox; 6 every text AND
//                tspan renders at >= SIM.minTextPx; 7 non-vacuity floors (counts of texts and graphics). Boxes
//                come from getBoundingClientRect converted to viewBox units through the figure's screen CTM.
//   sensitivity  plants faults (a text over a graphic, a text on another text, a text past the viewBox, a 10-unit
//                text, an HTML span over a scale label, a 10 px span in the calculation) and requires the checks to NAME
//                each, then requires a clean page after removal; also that clearSpot is empty. A checker that cannot
//                see a planted fault proves nothing.
//   checkPage    the HTML rules above: scale-label overlap and the 12 px floor over #calc and #controls; run on every
//                sweep state and every query probe.
//   budget       H.budget() checks the window as it is; H.budget({ width, height }) additionally requires the window to
//                BE that size (it compares with the real innerWidth/innerHeight and refuses otherwise). The page fits
//                the window (no vertical scroll), figure, controls and calculation are fully visible, nothing
//                overlaps the figure (the sticky row included), nothing clipped, no horizontal scroll.
(function () {
  // ---- SIM: everything specific to this simulation lives in this block --------------------------------
  // The values marked (drift) are copies of source values: test/harness.test.js loads this file and fails if they stop
  // matching FIELDS (src/fields.js), the template, or SCENE_TRACKS (src/scene.js). The function bodies below name no
  // input, no element and no scale: they only read this block.
  // What every stage shares: the page, the sliders (all six are on the page whatever the stage), the limits.
  const COMMON = {
    viewBox: { w: 960, h: 600 },                                   // (drift) the template's <svg viewBox>
    controlsId: 'controls', calcId: 'calc', resetId: 'reset',
    // One entry per FIELDS entry, same order: key, id stem (#<id>-slider, #<id>-readout), range, decimals.
    sliders: [                                                     // (drift) FIELDS
      { key: 'e', id: 'e', min: 0.05, max: 4, step: 0.05, decimals: 2 },
      { key: 't', id: 't', min: 0.05, max: 4, step: 0.05, decimals: 2 },
      { key: 'thd', id: 'thd', min: 40, max: 2000, step: 5, decimals: 0 },
      { key: 'tha', id: 'tha', min: 40, max: 2000, step: 5, decimals: 0 },
      { key: 'thc', id: 'thc', min: 40, max: 2000, step: 5, decimals: 0 },
      { key: 'thp', id: 'thp', min: 40, max: 2000, step: 5, decimals: 0 }
    ],
    defaults: { e: 1, t: 1, thd: 500, tha: 500, thc: 500, thp: 500 },   // (drift) FIELDS defaults
    choiceDefaults: { mat: 'd', all: '0' },                        // (drift) CHOICES defaults of the two choices stage 3 has controls for
    minTextPx: 12, minFigPx: 600,
    // The budgets to run at (the window must be exactly this size): last time a Canvas iframe about 800 px wide, laptops 1280 x 720.
    // The page may scroll at 800 wide (figure 740 px wide leaves no room below it for the controls); the two-column layout fits 1280 x 720.
    viewport: [
      { width: 800, height: 750, note: 'Canvas iframe: figure 740 px wide (text >= 12 px); this window may scroll' },
      { width: 1280, height: 720, note: 'laptop: figure, sliders and calculation side by side, no vertical scroll' }
    ]
  };

  // Stage 3's copy of the data it tracks (drift: test/harness.test.js compares it with data.js): per material the temperature range of its
  // plot and the temperatures of its data points, in order. And the best theta on the slider (the smallest rms miss on the 5 K grid).
  const MATERIALS3 = {
    d: { tmax: 1300, pressure: true, T: [222.4, 262.4, 283.7, 306.4, 331.3, 358.5, 413, 479.2, 520, 879.7, 1079.7, 1258], best: 1295 },
    a: { tmax: 320, pressure: true, T: [30, 40, 50, 60, 80, 100, 120, 140, 160, 200, 240, 300], best: 280 },
    c: { tmax: 320, pressure: true, T: [20, 30, 40, 50, 60, 80, 100, 120, 160, 200, 240, 300], best: 225 },
    p: { tmax: 320, pressure: true, T: [8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 140, 200, 300], best: 65 }
  };
  // The geometry of stage 3's figure (drift: scene3.js SCENE3_FRAME and the radii).
  const FIG3 = { frame: { x: 96, y: 90, w: 840, h: 440 }, xAll: 2.5, rSingle: 6, rSelected: 8 };
  // The first marker of the selected material that the view draws: in the all view the points beyond T/theta = 2.5 are not drawn.
  const first3 = (st) => {
    const m = MATERIALS3[st.mat], th = st['th' + st.mat];
    const T = st.all === '1' ? m.T.filter(t => t / th <= FIG3.xAll) : m.T;
    return { m, th, T0: T[0], n: T.length };
  };
  const COMBOS3 = ['d', 'a', 'c', 'p'].flatMap(mat => ['0', '1'].map(all => ({ mat, all })));

  // One entry per stage. The values marked (drift) are copies of source values: test/harness.test.js loads this file and fails if they
  // stop matching FIELDS (src/fields.js), CHOICES, the template, SCENE_TRACKS (src/scene2.js), SCENE3_TRACKS (src/scene3.js) or data.js.
  //   stage, figId   the stage and its figure (figId is fig-<stage>)
  //   tracks         what the figure must show for a state (see the rules above); `sel` is a selector, or a function of the state
  //   grid           the lists of slider values to sweep (one per input: ends included for stage 2)
  //   vary           'all': the sweep is the cartesian product of the grid lists. 'selected': for each choice combination in `combos`,
  //                  only the selected material's own theta runs over its list (the other sliders stay at their defaults)
  //   combos         the choice combinations to sweep, set by clicking the page's real buttons and checkbox (choiceUi)
  //   choiceUi       null, or the ids of the stage's controls: the material buttons, the "Plot all" checkbox and the fit readout
  //   probes         { ask, expect } set sliders (and choices) and the page must show `expect`; { query, expect } loads a link
  //   clearSpot, floors   where the planted faults go (empty in the default state), and the non-vacuity floors (counts of texts, top-level g)
  const STAGES = {
    '1': {
      stage: '1',
      figId: 'fig-1',                                              // (drift) the template's figure of that stage
      choiceUi: null, combos: [{}], vary: 'solid',
      // The stage's own controls and the page's test hook (drift: template ids; src/app.js).
      shareUi: {
        hook: 'einsteinSolidTest', recordId: 'record-btn', runId: 'run-btn', restartId: 'restart-btn', listId: 'points-list', readoutId: 'measure-readout',
        barId: 'settle-bar', scaleIds: { linear: 'scale-linear', log: 'scale-log' }
      },
      // Where the harness records its points (through the real Record button): energy per atom u, each after 400 sweeps from equal shares (u = 3 needs 240, u = 4 needs 376).
      pointUs: [0.5, 1, 1.5, 2, 3],
      seed: 7,
      // The states: energy per atom u, sweeps (the fit is ready after 2 x round(30 max(1, (1 + u)^2 / 4)) sweeps: 60 up to u = 1, 136 at u = 2, 376 at u = 4; 400 settles every u), the histogram scale and how many recorded points are in the list.
      // u = 0.05 (20 units among 400 atoms), 1 and 4 each on both scales; 0, 1 and 5 points; and one unsettled state (sweeps 0).
      solidStates: [
        { u: 0.05, sweeps: 400, scale: 'linear', points: 0 }, { u: 0.05, sweeps: 400, scale: 'log', points: 0 },
        { u: 1, sweeps: 400, scale: 'linear', points: 0 }, { u: 1, sweeps: 400, scale: 'log', points: 0 },
        { u: 4, sweeps: 400, scale: 'linear', points: 0 }, { u: 4, sweeps: 400, scale: 'log', points: 0 },
        { u: 1, sweeps: 400, scale: 'linear', points: 1 }, { u: 1, sweeps: 400, scale: 'log', points: 1 },
        { u: 1, sweeps: 400, scale: 'linear', points: 5 }, { u: 2, sweeps: 400, scale: 'log', points: 5 },
        { u: 0.05, sweeps: 400, scale: 'linear', points: 5 }, { u: 4, sweeps: 400, scale: 'linear', points: 5 },
        { u: 1, sweeps: 0, scale: 'linear', points: 0 }, { u: 0.05, sweeps: 0, scale: 'log', points: 1 }, { u: 4, sweeps: 0, scale: 'linear', points: 5 }
      ].map(st => ({ ...st, ready: st.sweeps >= 2 * Math.round(30 * Math.max(1, (1 + st.u) ** 2 / 4)) })),
      // The figure's own counts (drift: scene1.js): 400 squares in the grid, 13 bars and 13 dots. Fewer is itself a violation.
      shareFloors: { gridRects: 400, bars: 13, dots: 13 },
      // The hollow marker (drawn whenever the fit is ready: the kT axis runs 0 to 5, and kT is about 4.5 at u = 4) stands at the height of the
      // state's energy per atom: 190 units for 0 to 4 epsilon, from y = 544.
      tracks: [                                                    // (drift) scene1.js SCENE1_TRACKS
        { sel: 'circle.now-fit', measure: 'cy', want: (st) => (st.ready ? 544 - st.e / 4 * 190 : null) }
      ],
      grid: { e: [0.05, 4], t: [1], thd: [500], tha: [500], thc: [500], thp: [500] },
      probes: [
        { query: '?seed=3&sweeps=400&e=0.05', expect: { e: 0.05 } },                            // the thinnest solid: 20 units among 400 atoms
        { query: '?seed=3&sweeps=400&e=4&scale=log', expect: { e: 4 } },                       // the hottest, on the log scale
        { query: '?seed=3&sweeps=0&e=1', expect: { e: 1 } },                                  // unsettled: Record disabled, the settling text
        { query: '?seed=3&sweeps=400&e=0.07', expect: { e: 0.05 } }                            // adjusted: the "Adjusted" note
      ],
      clearSpot: { x: 20, y: 570 },                                // bottom left, below the grid and its legend
      floors: { texts: 40, graphics: 15 }
    },
    '2': {
      stage: '2',                                                  // the page must show stage 2 (install clicks its tab when it does not)
      figId: 'fig-2',                                              // (drift) the template's figure of that stage
      choiceUi: null, combos: [{}], vary: 'all',
      // What the figure must track (see the rules above). The current-kT marker on each plot follows kT along the axis (470 units
      // across kT 0 to 4: 117.5 per epsilon, from x = 470); the dashed kT marker on the ladder follows kT up the energy scale (level
      // n = 0 at y = 548, 59 units per epsilon). The markers' heights on the plots are not tracked: a curve value through an
      // independently written formula could not be compared exactly with scene2.js.
      tracks: [                                                    // (drift) scene2.js SCENE_TRACKS
        { sel: 'circle.now-e', key: 't', measure: 'cx', origin: 470, pxPerUnit: 117.5 },
        { sel: 'circle.now-c', key: 't', measure: 'cx', origin: 470, pxPerUnit: 117.5 },
        { sel: 'line.ktmark', key: 't', measure: 'cy', origin: 548, pxPerUnit: -59 }
      ],
      // The sweep is the cartesian product of these lists, one per input. Only kT is drawn by stage 2, so it gets the long list;
      // the other five (not drawn here) get just their two ends, which test/harness.test.js requires of every input.
      grid: { e: [0.05, 4], t: [0.05, 0.3, 1, 2.5, 4], thd: [40, 2000], tha: [40, 2000], thc: [40, 2000], thp: [40, 2000] },
      // Probes. { ask, expect }: set the sliders to `ask`, the page must show `expect` (the snapped values); a key left out
      // means its default. { query, expect }: load the page with this query string (async, `await H.queries()`) and the
      // sliders must show `expect`; use it for the longest preset note and for a degenerate state a slider cannot reach.
      probes: [
        { ask: { t: 0.08 }, expect: { t: 0.1 } },
        { ask: { t: 3.98 }, expect: { t: 4 } },
        { ask: { t: 0.05 }, expect: { t: 0.05 } },
        { ask: { thd: 503 }, expect: { thd: 505 } },
        { query: '?t=0.07&e=2.03', expect: { t: 0.05, e: 2.05 } },                       // adjusted: the "Adjusted" note
        { query: '?t=' + 'q'.repeat(60) + '&e=zzzzzzzzzzzzzzzzzzzz', expect: {} },       // both rejected, echoes capped
        { query: '?t=0.05&e=4&thd=40', expect: { t: 0.05, e: 4, thd: 40 } }              // the coldest state, nearly everything in level n = 0
      ],
      clearSpot: { x: 380, y: 590 },                               // a place no label or graphic ever uses (between the ladder's labels and the plots, bottom)
      floors: { texts: 12, graphics: 8 }                           // non-vacuity: stage 2 always has at least these
    },
    '3': {
      stage: '3',
      figId: 'fig-3',
      choiceUi: { matId: (k) => `mat-${k}`, allId: 'all-check', readoutId: 'fit-readout' },   // (drift) the template's ids
      materials: MATERIALS3,
      combos: COMBOS3, vary: 'selected',
      // The first marker of the selected material is where its first drawn data point puts it (x), and as wide as the view draws it.
      // Absent when the all view draws none of its points (theta so low that every T/theta is beyond 2.5).
      tracks: [                                                    // (drift) scene3.js SCENE3_TRACKS
        { sel: (st) => `.plot .marker.mat-${st.mat}`, measure: 'cx',
          want: (st) => { const f = first3(st); if (f.n === 0) return null; return st.all === '1' ? FIG3.frame.x + f.T0 / f.th / FIG3.xAll * FIG3.frame.w : FIG3.frame.x + f.T0 / f.m.tmax * FIG3.frame.w; } },
        { sel: (st) => `.plot .marker.mat-${st.mat}`, measure: 'width',
          want: (st) => (first3(st).n === 0 ? null : 2 * (st.all === '1' ? FIG3.rSelected : FIG3.rSingle)) }
      ],
      // theta at the bottom of the slider, room temperature, the best fit of each material, the top, and some between. Only the selected
      // material's own list runs; the other sliders stay at their defaults, the probes below move them.
      grid: {
        e: [1], t: [1],
        thd: [40, 295, 500, 1000, 1295, 1500, 2000], tha: [40, 160, 280, 295, 500, 1000, 2000],
        thc: [40, 120, 225, 295, 500, 1000, 2000], thp: [40, 65, 120, 295, 500, 1000, 2000]
      },
      probes: [
        { ask: { mat: 'c', all: '1', thd: 40, tha: 2000, thp: 65, thc: 225 }, expect: { mat: 'c', all: '1', thd: 40, tha: 2000, thp: 65, thc: 225 } },   // every material has its own theta in the all view
        { ask: { mat: 'p', all: '1', thd: 2000, tha: 40, thc: 40, thp: 2000 }, expect: { mat: 'p', all: '1', thd: 2000, tha: 40, thc: 40, thp: 2000 } },
        { ask: { mat: 'p', thp: 503 }, expect: { mat: 'p', thp: 505 } },
        { query: '?stage=3&mat=c&thc=240', expect: { mat: 'c', thc: 240 } },
        { query: '?stage=3&mat=p&all=1&thp=65', expect: { mat: 'p', all: '1', thp: 65 } },
        { query: '?stage=3&mat=a&tha=9999&all=junk', expect: { mat: 'a', tha: 2000 } },                // adjusted and ignored: the longest note
        { query: '?stage=3&mat=d&thd=1295', expect: { mat: 'd', thd: 1295 } }                           // diamond: the longest source line in the readout
      ],
      clearSpot: { x: 20, y: 585 },                                // bottom left, under the rotated y label and left of the x tick labels
      floors: { texts: 14, graphics: 5 }
    }
  };
  const DEFAULT_STAGE = '2';
  // SIM is the CURRENT stage's configuration over the common part; configure(stage) swaps the stage's part in (install does).
  const SIM = { ...COMMON, ...STAGES[DEFAULT_STAGE] };
  function configure(stage) {
    if (!Object.hasOwn(STAGES, stage)) throw new Error(`The harness has no configuration for stage ${stage} (STAGES has ${Object.keys(STAGES).join(', ')}).`);
    for (const k of Object.keys(SIM)) delete SIM[k];
    Object.assign(SIM, COMMON, STAGES[stage]);
    return SIM;
  }
  const TOL = 0.5;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const askProbes = () => SIM.probes.filter(p => p.ask);
  const queryProbes = () => SIM.probes.filter(p => p.query);
  // How many states the sweep must run, computed from the lists (not from the states it built): the product of the grid lists, or for
  // `vary: 'selected'` each combination's own theta list; plus the ask probes.
  const expectedCombos = () => (SIM.vary === 'selected'
    ? SIM.combos.reduce((n, cb) => n + SIM.grid['th' + cb.mat].length, 0)
    : SIM.vary === 'solid' ? SIM.solidStates.length
    : SIM.sliders.reduce((n, sl) => n * SIM.grid[sl.key].length, 1)) + askProbes().length;

  let main = null;                                                  // the page's own context, set by install()
  const need = () => { if (!main) throw new Error('Run H.install() first.'); };
  const pick = (o, key) => (o[key] === undefined ? SIM.defaults[key] : o[key]);       // a missing key is the default
  const pickChoice = (o, key) => (o[key] === undefined ? SIM.choiceDefaults[key] : o[key]);
  const choiceKeys = () => (SIM.choiceUi ? ['mat', 'all'] : []);
  const show = (s, v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(s.decimals);          // the readout text (true minus)

  // A context bundles one page's window, figure and controls, so the same checks run on the page itself and on a
  // hidden iframe's page (queries). Returns null if an element is missing.
  function makeCtx(win) {
    const doc = win.document;
    const fig = doc.getElementById(SIM.figId);
    const ui = { controls: doc.getElementById(SIM.controlsId), calc: doc.getElementById(SIM.calcId), reset: doc.getElementById(SIM.resetId), sliders: {}, readouts: {}, mats: {}, allBox: null, fit: null };
    for (const s of SIM.sliders) {
      ui.sliders[s.key] = doc.getElementById(`${s.id}-slider`);
      ui.readouts[s.key] = doc.getElementById(`${s.id}-readout`);
    }
    if (SIM.shareUi) {                                              // stage 1's own controls and its readout (the line under the figure)
      const u = SIM.shareUi;
      ui.share = { record: doc.getElementById(u.recordId), run: doc.getElementById(u.runId), restart: doc.getElementById(u.restartId), list: doc.getElementById(u.listId),
        bar: doc.getElementById(u.barId), scale: { linear: doc.getElementById(u.scaleIds.linear), log: doc.getElementById(u.scaleIds.log) } };
      ui.fit = doc.getElementById(u.readoutId);
    }
    if (SIM.choiceUi) {                                             // the stage's own controls: material buttons, the checkbox, the fit readout
      for (const k of Object.keys(SIM.materials)) ui.mats[k] = doc.getElementById(SIM.choiceUi.matId(k));
      ui.allBox = doc.getElementById(SIM.choiceUi.allId);
      ui.fit = doc.getElementById(SIM.choiceUi.readoutId);
    }
    const shareEls = ui.share ? [...Object.values(ui.share).filter(v => v.nodeType), ...Object.values(ui.share.scale), ui.fit] : [];
    const missing = [fig, ui.controls, ui.calc, ui.reset, ...Object.values(ui.sliders), ...Object.values(ui.readouts), ...Object.values(ui.mats),
      ...(SIM.choiceUi ? [ui.allBox, ui.fit] : []), ...shareEls].some(e => !e);
    return missing ? null : { win, doc, fig, ui };
  }

  // install() checks stage 2; install({ stage: '3' }) checks stage 3. It takes the stage's configuration, and when the stage is not
  // showing it clicks the stage's own tab (#tab-<stage>): a page loaded from a data: URL has no ?stage= to say which stage to show.
  function install(opts = {}) {
    configure(opts.stage === undefined ? DEFAULT_STAGE : String(opts.stage));
    const f = document.getElementById(SIM.figId);
    let section = f && f.closest('section');
    if (section && section.hidden) {
      const tab = document.getElementById(`tab-${SIM.stage}`);
      if (tab) tab.click();
      section = f.closest('section');
    }
    if (section && section.hidden) {
      throw new Error(`Stage ${SIM.stage} is not showing (its figure is hidden) and clicking its tab did not show it. Load the page as ?stage=${SIM.stage} and reload, then install.`);
    }
    const figPx = f ? f.getBoundingClientRect().width : 0;
    if (!f || figPx < SIM.minFigPx) {
      throw new Error(`The figure is only ${Math.round(figPx)} px wide: measurements are unreliable below ` +
        `${SIM.minFigPx} px. Set the window to one of SIM.viewport (${SIM.viewport.map(v => v.width + 'x' + v.height).join(', ')}) and reload.`);
    }
    const c = makeCtx(window);
    if (!c) throw new Error('A page element named in SIM is missing (figure, controls, calculation, reset, a slider/readout id, or a stage control).');
    main = c;
    return { ok: true, stage: SIM.stage, figPx: Math.round(figPx), viewport: [window.innerWidth, window.innerHeight] };
  }

  // ---- measuring -------------------------------------------------------------------------
  // The painted box in viewBox units: getBoundingClientRect through the figure's screen transform (handles any
  // letterboxing or zoom). Every element, text or graphic, is measured the same way, so the comparison is like for like.
  function box(c, el) {
    const m = c.fig.getScreenCTM(), r = el.getBoundingClientRect();
    return { x0: (r.left - m.e) / m.a, y0: (r.top - m.f) / m.d, x1: (r.right - m.e) / m.a, y1: (r.bottom - m.f) / m.d };
  }
  const hits = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > TOL && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > TOL;
  const outside = (b) => b.x0 < -TOL || b.y0 < -TOL || b.x1 > SIM.viewBox.w + TOL || b.y1 > SIM.viewBox.h + TOL;
  const r1 = (n) => Math.round(n * 10) / 10;
  const name = (el, b) => el.tagName === 'text'
    ? `text "${el.textContent}"`
    : `<${el.tagName}${el.getAttribute('class') ? '.' + el.getAttribute('class').replace(/\s+/g, '.') : ''}> @${r1(b.x0)},${r1(b.y0)}-${r1(b.x1)},${r1(b.y1)}`;
  const topLevelG = (c) => Array.from(c.fig.querySelectorAll('.g')).filter(e => !e.parentElement.closest('.g'));

  // Every geometry rule in one place; used by sweep, queries and sensitivity. Returns { violations, minPx, nTexts, nG }.
  function checkFigure(tag, c = main) {
    const out = [];
    const bad = (msg) => out.push(`${tag}: ${msg}`);
    const texts = Array.from(c.fig.querySelectorAll('text.t')).map(el => ({ el, b: box(c, el) }));
    const gs = topLevelG(c).map(el => ({ el, b: box(c, el) }));
    const pcs = gs.filter(g => g.el.classList.contains('pc'));
    const arrows = gs.filter(g => g.el.tagName === 'g' && g.el.firstElementChild && g.el.firstElementChild.tagName === 'line');

    for (const x of texts) if (outside(x.b)) bad(`${name(x.el, x.b)} outside the viewBox`);                       // 1
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {                          // 2
      if (hits(texts[i].b, texts[j].b)) bad(`${name(texts[i].el, texts[i].b)} overlaps ${name(texts[j].el, texts[j].b)}`);
    }
    for (const x of texts) for (const g of gs) {                                                                 // 3
      if (hits(x.b, g.b)) bad(`${name(x.el, x.b)} overlaps ${name(g.el, g.b)}`);
    }
    for (const a of arrows) for (const p of pcs) {                                                               // 4
      if (hits(a.b, p.b)) bad(`${name(a.el, a.b)} overlaps circle ${name(p.el, p.b)}`);
    }
    for (const g of gs) if (outside(g.b)) bad(`${name(g.el, g.b)} outside the viewBox`);                         // 5
    if (texts.length < SIM.floors.texts) bad(`only ${texts.length} texts found (< ${SIM.floors.texts}): the checks are vacuous`);   // 7
    if (gs.length < SIM.floors.graphics) bad(`only ${gs.length} top-level .g found (< ${SIM.floors.graphics}): the checks are vacuous`);

    // 6: rendered size = computed font-size (user units) x the figure's scale, for every text AND tspan
    const scale = c.fig.getScreenCTM().a;
    let minPx = Infinity;
    for (const el of c.fig.querySelectorAll('text, tspan')) {
      const px = parseFloat(c.win.getComputedStyle(el).fontSize) * scale;
      if (px < minPx) minPx = px;
      if (!(px >= SIM.minTextPx)) bad(`${name(el, box(c, el))} renders at ${r1(px)} px (< ${SIM.minTextPx})`);
    }
    return { violations: out, minPx, nTexts: texts.length, nG: gs.length };
  }

  // An element that has a layout box: one inside a [hidden] block (display: none) has none, so nothing can be measured or planted in it.
  const rendered = (el) => el.getClientRects().length > 0;

  // The HTML rules (checkFigure is SVG only): scale labels and heading parts must not overlap each other, and every element in
  // the calculation and the controls must compute to at least SIM.minTextPx (a <sub> defaults to 83% of its parent).
  // Only RENDERED groups and elements are checked (a hidden slider block has no boxes). The result is the array of violations; its
  // property `groups` is how many rendered scale-label / heading groups were checked, and zero is itself a violation (non-vacuity).
  function checkPage(tag, c = main) {
    const out = [];
    const rect = (el) => el.getBoundingClientRect();
    const label = (el) => `<${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).replace(/\s+/g, '.') : ''}> "${(el.textContent || '').trim().slice(0, 24)}"`;
    let groups = 0;
    for (const group of Array.from(c.doc.querySelectorAll('.zl, .ctl-head')).filter(rendered)) {
      groups++;
      const kids = Array.from(group.children).map(el => ({ el, r: rect(el) })).filter(k => k.r.width > 0 && k.r.height > 0);
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i].r, b = kids[j].r;
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > TOL && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > TOL) {
          out.push(`${tag}: ${label(kids[i].el)} overlaps ${label(kids[j].el)}`);
        }
      }
    }
    if (groups === 0) out.push(`${tag}: no rendered .zl or .ctl-head group found (all controls hidden?): the page checks are vacuous`);
    for (const el of Array.from(c.doc.querySelectorAll('#calc *, #controls *')).filter(rendered)) {
      const px = parseFloat(c.win.getComputedStyle(el).fontSize);
      if (!(px >= SIM.minTextPx)) out.push(`${tag}: ${label(el)} computes to ${r1(px)} px (< ${SIM.minTextPx})`);
    }
    out.groups = groups;
    return out;
  }

  // ---- driving the real UI ---------------------------------------------------------------
  function setSlider(c, key, v) {
    c.ui.sliders[key].value = String(v);
    c.ui.sliders[key].dispatchEvent(new c.win.Event('input', { bubbles: true }));
  }

  // What the page shows must be `expect`: every slider and readout, the stage's choices and fit readout, and every tracked element
  // where the state puts it.
  // opts.slidersOnly: stage 1 right after Reset or after a link load, where nothing says whether the fit is ready: only the sliders and readouts.
  // opts.share: a solid state of stage 1 ({ u, sweeps, scale, points, ready }): the stage's controls, readout, list and figure counts too.
  function verify(c, expect, tag, opts = {}) {
    const probs = [];
    for (const s of SIM.sliders) {
      const want = pick(expect, s.key), got = c.ui.sliders[s.key].value, out = c.ui.readouts[s.key].textContent;
      if (Math.abs(Number(got) - want) > 1e-9) probs.push(`${tag}: ${s.key} slider shows ${got}, expected ${want}`);
      if (out !== show(s, want)) probs.push(`${tag}: ${s.key} readout "${out}", expected "${show(s, want)}"`);
    }
    if (SIM.choiceUi) {
      const wantMat = pickChoice(expect, 'mat'), wantAll = pickChoice(expect, 'all');
      for (const [k, b] of Object.entries(c.ui.mats)) {
        const got = b.getAttribute('aria-pressed');
        if (got !== String(k === wantMat)) probs.push(`${tag}: material button ${k} has aria-pressed "${got}", expected "${k === wantMat}"`);
      }
      if (c.ui.allBox.checked !== (wantAll === '1')) probs.push(`${tag}: the "Plot all" checkbox is ${c.ui.allBox.checked ? 'checked' : 'unchecked'}, expected all = ${wantAll}`);
      const fit = c.ui.fit.textContent, good = c.ui.fit.classList.contains('good');
      if (!/^Typical miss \(rms\): [\d.]+\u00a0J\/\(mol·K\)/.test(fit)) probs.push(`${tag}: the fit readout "${fit.slice(0, 40)}" does not start with the miss and its unit`);
      if (good !== fit.includes('closest this model gets')) probs.push(`${tag}: the fit readout's class good (${good}) and the words "closest this model gets" disagree`);
      // the line is there exactly for a material whose data are constant-pressure values (the harness's copy carries the flag; a test compares it with data.js)
      const wantPressure = SIM.materials[wantMat].pressure === true;
      if (/Measured at constant pressure/.test(fit) !== wantPressure) probs.push(`${tag}: the fit readout ${wantPressure ? 'lacks' : 'has'} the constant-pressure line`);
    }
    const state = { ...Object.fromEntries(SIM.sliders.map(s => [s.key, pick(expect, s.key)])), ...Object.fromEntries(choiceKeys().map(k => [k, pickChoice(expect, k)])) };
    if (opts.share) {
      const st = opts.share, ui = c.ui.share;
      state.ready = st.ready;
      if (ui.record.disabled === st.ready) probs.push(`${tag}: the Record button is ${ui.record.disabled ? 'disabled' : 'enabled'}, expected ${st.ready ? 'enabled' : 'disabled'}`);
      for (const k of ['linear', 'log']) {
        if (ui.scale[k].getAttribute('aria-pressed') !== String(k === st.scale)) probs.push(`${tag}: scale button ${k} has aria-pressed "${ui.scale[k].getAttribute('aria-pressed')}", expected "${k === st.scale}"`);
      }
      const rows = ui.list.querySelectorAll('.pt').length;
      if (rows !== st.points) probs.push(`${tag}: the list has ${rows} rows, expected ${st.points}`);
      const text = c.ui.fit.textContent;
      if (!(st.ready ? /^Each step up multiplies by r = \d\.\d{3,4}\. Define kT by r = e\^\(−ε\/kT\): kT = /.test(text) : /^Settling/.test(text))) probs.push(`${tag}: the readout "${text.slice(0, 50)}" does not match ready = ${st.ready}`);
      if (ui.run.textContent !== '\u25b6 Run') probs.push(`${tag}: the run is not paused after the test hook (the button says "${ui.run.textContent}")`);
      for (const v of shareFloorProblems(c, tag)) probs.push(v);
    }
    if (opts.slidersOnly) return probs;
    const covered = overlapOf(c);                                     // the controls row never covers the figure, in any state, at the window's size
    if (covered !== 0) probs.push(`${tag}: the controls row covers the figure (${covered} px squared)`);
    for (const t of SIM.tracks) {                                     // the figure shows what the state says
      const sel = typeof t.sel === 'function' ? t.sel(state) : t.sel;
      const e = c.fig.querySelector(sel);
      const want = t.want ? t.want(state) : (t.origin || 0) + state[t.key] * t.pxPerUnit;
      if (want === null || want === undefined) {                      // `want` null: the element must not be there
        if (e) probs.push(`${tag}: ${sel} is drawn but should be absent in this state`);
        continue;
      }
      if (!e) { probs.push(`${tag}: nothing found for ${sel}`); continue; }
      const b = box(c, e);
      const got = { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, width: b.x1 - b.x0, height: b.y1 - b.y0 }[t.measure];
      if (!(Math.abs(got - want) <= (t.tol === undefined ? TOL : t.tol))) probs.push(`${tag}: ${sel} ${t.measure} is ${r1(got)}, expected ${r1(want)}`);
    }
    return probs;
  }

  // The stage's choices are set the way a student sets them: by clicking the material's button and the checkbox.
  function setChoice(c, key, v) {
    if (key === 'mat') c.ui.mats[v].click();
    else if (c.ui.allBox.checked !== (v === '1')) c.ui.allBox.click();
  }

  // ---- stage 1: the page's test hook, the real Record button, the real scale buttons ----
  const shareHook = (win) => win[SIM.shareUi.hook];
  // The grid must have its 400 squares, the histogram its 13 bars and 13 dots (the stage's non-vacuity floors).
  function shareFloorProblems(c, tag) {
    const out = [];
    const n = (sel) => c.fig.querySelectorAll(sel).length;
    for (const [what, sel, want] of [['grid squares', '.g.grid > rect', SIM.shareFloors.gridRects], ['histogram bars', '.g.hist > rect', SIM.shareFloors.bars], ['histogram dots', '.g.hist > circle', SIM.shareFloors.dots]]) {
      if (n(sel) !== want) out.push(`${tag}: ${n(sel)} ${what} found, expected ${want}: the checks are vacuous`);
    }
    return out;
  }
  // Empties the list by clicking each row's own delete button, then records n points through the real Record button.
  function recordPoints(c, n) {
    for (let b, g = 0; (b = c.ui.share.list.querySelector('.pt-del')) && g < 200; g++) b.click();
    for (const u of SIM.pointUs.slice(0, n)) { shareHook(c.win).settle(SIM.seed, 400, u); c.ui.share.record.click(); }
  }
  function settleTo(c, st) {
    shareHook(c.win).settle(SIM.seed, st.sweeps, st.u);
    if (c.ui.share.scale[st.scale].getAttribute('aria-pressed') !== 'true') c.ui.share.scale[st.scale].click();
  }
  // Goes to stage 1 and records n points there (for H.all({ stage: '2', points: n }): stages 2 and 3 then draw them).
  function seedPoints(n) {
    const S1 = STAGES['1'], u = S1.shareUi;
    const tab = document.getElementById('tab-1');
    if (tab) tab.click();
    const record = document.getElementById(u.recordId), list = document.getElementById(u.listId), hook = window[u.hook];
    if (!record || !list || !hook) throw new Error(`seedPoints needs #${u.recordId}, #${u.listId} and window.${u.hook} on the page`);
    for (let b, g = 0; (b = list.querySelector('.pt-del')) && g < 200; g++) b.click();
    for (const x of S1.pointUs.slice(0, n)) { hook.settle(S1.seed, 400, x); record.click(); }
    return { points: list.querySelectorAll('.pt').length };
  }

  // Clicks reset (and checks it restored the defaults), then sets each slider; returns drive problems. A stage 1 `solid` state (see STAGES)
  // is set after the reset: its recorded points, then its seeded solid and its scale.
  function drive(ask, expect, tag, c = main, solid = null) {
    c.ui.reset.click();
    const stage1 = SIM.shareUi ? (solid ? { share: solid } : { slidersOnly: true }) : {};
    const probs = verify(c, { ...SIM.defaults, ...SIM.choiceDefaults }, `${tag} (after reset)`, SIM.shareUi ? { slidersOnly: true } : {});
    if (solid) { recordPoints(c, solid.points); settleTo(c, solid); }
    for (const k of choiceKeys()) setChoice(c, k, pickChoice(ask, k));       // the choices first: they change which slider shows
    for (const s of SIM.sliders) setSlider(c, s.key, pick(ask, s.key));
    return probs.concat(verify(c, expect, tag, stage1));
  }
  const tagOf = (s) => [...choiceKeys().map(k => `${k}=${pickChoice(s, k)}`), ...SIM.sliders.map(sl => `${sl.key}=${pick(s, sl.key)}`)].join(' ');
  const solidTag = (st) => `u=${st.u} sweeps=${st.sweeps} scale=${st.scale} points=${st.points}`;
  const restore = () => drive({}, {}, 'restore');

  // The states the sweep visits: for `vary: 'all'` the cartesian product of the grid lists; for `vary: 'selected'` each choice
  // combination with only the selected material's own theta running over its list. Then the `ask` probes.
  function plan() {
    let states;
    if (SIM.vary === 'selected') {
      states = SIM.combos.flatMap(cb => SIM.grid['th' + cb.mat].map(v => { const a = { ...cb, ['th' + cb.mat]: v }; return { ask: a, expect: a }; }));
    } else if (SIM.vary === 'solid') {
      states = SIM.solidStates.map(st => ({ ask: { e: st.u }, expect: { e: st.u }, solid: st }));
    } else {
      const grid = SIM.sliders.reduce((acc, sl) => acc.flatMap(c => SIM.grid[sl.key].map(v => ({ ...c, [sl.key]: v }))), [{}]);
      states = grid.map(g => ({ ask: g, expect: g }));
    }
    return states.concat(askProbes());
  }

  function sweep() {
    need();
    const violations = [];
    let combos = 0, minTextPx = Infinity, minTexts = Infinity, minGs = Infinity;
    const states = plan();
    try {
      for (const st of states) {
        const tag = st.solid ? solidTag(st.solid) : tagOf(st.ask);
        for (const p of drive(st.ask, st.expect, tag, main, st.solid || null)) violations.push(p);
        const c = checkFigure(tag);
        for (const v of c.violations) violations.push(v);
        for (const v of checkPage(tag)) violations.push(v);
        minTextPx = Math.min(minTextPx, c.minPx);
        minTexts = Math.min(minTexts, c.nTexts);
        minGs = Math.min(minGs, c.nG);
        combos++;
      }
      if (combos !== expectedCombos()) violations.push(`sweep ran ${combos} combos, expected ${expectedCombos()}`);
    } finally {
      for (const p of restore()) violations.push(p);
    }
    return { combos, violations, minTextPx: r1(minTextPx), minTexts, minGs };
  }

  // ---- probes that need a page load: a query string, in a hidden iframe ---------------------------
  function loadQuery(search) {
    return new Promise((resolve, reject) => {
      const fr = document.createElement('iframe');
      fr.style.cssText = `position:fixed;left:0;top:0;width:${window.innerWidth}px;height:${window.innerHeight}px;border:0;visibility:hidden;pointer-events:none`;
      const timer = setTimeout(() => { fr.remove(); reject(new Error(`the page did not load with ${search} within 10 s`)); }, 10000);
      fr.onload = () => { clearTimeout(timer); resolve(fr); };
      const q = new URLSearchParams(search);
      if (!q.has('stage')) q.set('stage', SIM.stage);                // the probes are about the stage the harness checks
      fr.src = window.location.pathname + '?' + q.toString();
      document.body.appendChild(fr);
    });
  }

  async function queries() {
    need();
    const violations = [];
    let combos = 0;
    for (const p of queryProbes()) {
      const fr = await loadQuery(p.query);
      try {
        const c = makeCtx(fr.contentWindow);
        const tag = `query ${p.query.length > 50 ? p.query.slice(0, 50) + '...' : p.query}`;
        if (!c) { violations.push(`${tag}: the page did not build its elements`); continue; }
        for (const v of verify(c, p.expect || {}, tag, SIM.shareUi ? { slidersOnly: true } : {})) violations.push(v);
        if (SIM.shareUi) for (const v of shareFloorProblems(c, tag)) violations.push(v);
        for (const v of checkFigure(tag, c).violations) violations.push(v);
        for (const v of checkPage(tag, c)) violations.push(v);
        const b = budgetOf(c);
        if (!b.ok) violations.push(`${tag}: budget ${JSON.stringify(b)}`);
        else if (!b.overlapOk) violations.push(`${tag}: the controls row covers the figure (sideOverlap ${b.sideOverlap})`);
        combos++;
      } finally {
        fr.remove();
      }
    }
    return { combos, violationCount: violations.length, sample: violations.slice(0, 10) };
  }

  function plant(x, y, str, size, anchor) {
    const n = main.doc.createElementNS(SVG_NS, 'text');
    n.setAttribute('class', 't');
    n.setAttribute('x', x);
    n.setAttribute('y', y);
    n.setAttribute('font-size', size);
    if (anchor) n.setAttribute('text-anchor', anchor);
    n.textContent = str;
    main.fig.appendChild(n);
    return n;
  }

  function sensitivity() {
    need();
    restore();
    const planted = [];
    const put = (...a) => { const n = plant(...a); planted.push(n); return n; };
    let r;
    const htmlPlants = [];
    try {
      // the clear spot, where the plants below go, must really be clear in the default state
      const spot = SIM.clearSpot;
      const inside = (b) => spot.x >= b.x0 && spot.x <= b.x1 && spot.y >= b.y0 && spot.y <= b.y1;
      const clearSpotEmpty = ![...main.fig.querySelectorAll('text.t')].some(el => inside(box(main, el))) && !topLevelG(main).some(el => inside(box(main, el)));
      // 1: a text in the middle of the largest graphic: the checker must name that graphic
      const gs = topLevelG(main).map(el => ({ el, b: box(main, el) }));
      const area = (g) => (g.b.x1 - g.b.x0) * (g.b.y1 - g.b.y0);
      const big = gs.reduce((m, g) => (area(g) > area(m) ? g : m));
      put((big.b.x0 + big.b.x1) / 2 - 20, (big.b.y0 + big.b.y1) / 2 + 24, 'PROBE1', 16);
      // 2: exactly on an existing label (same anchor, same baseline)
      const first = main.fig.querySelector('text.t');
      put(first.getAttribute('x'), first.getAttribute('y'), 'PROBE2', 16, first.getAttribute('text-anchor'));
      put(SIM.viewBox.w - 5, SIM.clearSpot.y - 30, 'PROBE3', 16);          // 3: runs past the right edge of the viewBox
      put(SIM.clearSpot.x, SIM.clearSpot.y, 'PROBE4', 10);                  // 4: renders below the minimum size
      // 5, 6: an HTML span over the first scale label, a 10 px span in the calculation (checkPage must name both)
      const zl = Array.from(main.doc.querySelectorAll('.zl')).find(rendered);   // the first one with a layout box, not one in a hidden block
      if (zl) {
        const s = main.doc.createElement('span');
        s.textContent = 'PLANTPAD';
        s.style.cssText = 'position:absolute;left:0;top:0';
        zl.appendChild(s);
        htmlPlants.push(s);
      }
      const tiny = main.doc.createElement('span');
      tiny.textContent = 'PLANTTINY';
      tiny.style.fontSize = '10px';
      main.ui.calc.appendChild(tiny);
      htmlPlants.push(tiny);
      const pageNamed = checkPage('probe').filter(v => v.includes('PLANT'));
      const padCaught = !zl || pageNamed.some(v => v.includes('PLANTPAD') && v.includes('overlaps'));
      const tinyCaught = pageNamed.some(v => v.includes('PLANTTINY') && v.includes('computes to'));
      const all = checkFigure('probe').violations;
      const named = all.filter(v => v.includes('PROBE'));
      const of = (p) => named.filter(v => v.includes(p));
      const gName = name(big.el, big.b);
      const gCaught = of('PROBE1').some(v => v.endsWith(`overlaps ${gName}`));
      const textCaught = of('PROBE2').some(v => v.includes(`overlaps text "${first.textContent}"`) || v.includes(`"${first.textContent}" overlaps`));
      const clipCaught = of('PROBE3').some(v => v.includes('outside the viewBox'));
      const smallCaught = of('PROBE4').some(v => v.includes('renders at'));
      const onlyPlanted = all.length === named.length;                       // no genuine element is flagged
      r = { gCaught, textCaught, clipCaught, smallCaught, padCaught, tinyCaught, clearSpotEmpty, onlyPlanted, named: named.length };
    } finally {
      for (const n of planted) n.remove();
      for (const n of htmlPlants) n.remove();
      restore();
    }
    r.cleanAfter = checkFigure('after').violations.length === 0 && checkPage('after').length === 0;
    r.flagged = r.gCaught && r.textCaught && r.clipCaught && r.smallCaught && r.padCaught && r.tinyCaught && r.clearSpotEmpty && r.onlyPlanted && r.cleanAfter;
    return r;
  }

  // The area (px squared) in which the controls row (the parent of #controls: controls + calculation) covers the figure; 0 is the only pass.
  function overlapOf(c) {
    const a = c.ui.controls.parentElement.getBoundingClientRect(), b = c.fig.getBoundingClientRect();
    return Math.round(Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)));
  }

  // The window-fit rules for one context (the page, or a query probe's iframe). Uses that window's real size.
  function budgetOf(c) {
    const bottom = (el) => Math.round(el.getBoundingClientRect().bottom);
    const innerH = c.win.innerHeight, doc = c.doc.documentElement;
    const figBottom = bottom(c.fig), controlsBottom = bottom(c.ui.controls), calcBottom = bottom(c.ui.calc);
    const pageHeight = doc.scrollHeight;
    // the sticky row (controls + calculation) sits below the figure; a non-zero overlap means it covers it
    const sideOverlap = overlapOf(c);
    const readoutBottom = c.ui.fit ? bottom(c.ui.fit) : 0;             // the stage's fit readout, under the figure, is fully in the window too
    const controlsClipped = c.ui.controls.scrollHeight > c.ui.controls.clientHeight + 1;
    const calcClipped = c.ui.calc.scrollHeight > c.ui.calc.clientHeight + 1;
    const hscroll = doc.scrollWidth > doc.clientWidth;
    const controlsVisible = controlsBottom <= innerH;
    const fits = pageHeight <= innerH;
    const ok = figBottom <= innerH && readoutBottom <= innerH && controlsVisible && calcBottom <= innerH && !hscroll && fits &&
      sideOverlap === 0 && !controlsClipped && !calcClipped;
    return { viewport: [c.win.innerWidth, innerH], figBottom, readoutBottom, controlsBottom, calcBottom, hscroll, controlsVisible, ok, pageHeight, fits, sideOverlap, controlsClipped, calcClipped, overlapOk: sideOverlap === 0 };
  }

  // budget() checks the window as it is. budget({ width, height }) also REQUIRES the window to be that size (compared
  // with the real innerWidth/innerHeight): resize, reload, install, then ask. Run it at every size in SIM.viewport.
  function budget(want) {
    need();
    const here = { width: window.innerWidth, height: window.innerHeight };
    const listed = SIM.viewport.find(v => v.width === here.width && v.height === here.height);
    if (want && (want.width !== here.width || want.height !== here.height)) {
      return { ok: false, listed: !!listed, error: `the window is ${here.width}x${here.height}, not ${want.width}x${want.height}: resize the window, reload, run H.install() again` };
    }
    const r = budgetOf(main);
    r.listed = !!listed;
    r.note = listed ? listed.note : `${here.width}x${here.height} is not one of SIM.viewport (${SIM.viewport.map(v => v.width + 'x' + v.height).join(', ')}): fine for a look, not a budget run`;
    return r;
  }

  function all(opts) {
    if (opts && opts.points !== undefined) seedPoints(opts.points);     // the student's points, recorded in stage 1, drawn by stages 2 and 3
    const inst = install(opts);
    const s = sweep();
    return {
      install: inst,
      sweep: { combos: s.combos, violationCount: s.violations.length, sample: s.violations.slice(0, 10), minTextPx: s.minTextPx, minTexts: s.minTexts, minGs: s.minGs },
      sensitivity: sensitivity(),
      budget: budget(),
      // The controls row must never cover the figure, at any size in SIM.viewport and on every stage. `budget.ok` may be false at 800 wide (the page
      // scrolls), so this is its own pass condition: run H.all() on each stage at each viewport and require overlapOk true.
      overlapOk: budget().overlapOk,
      queries: queryProbes().length ? `${queryProbes().length} query probes not run here: await H.queries()` : 'none'
    };
  }

  window.H = { install, sweep, queries, sensitivity, budget, all, checkFigure, checkPage, show, seedPoints, SIM };
  window.H.configure = configure;                  // swaps a stage's configuration into SIM (install does it; a test calls it alone)
  window.H.STAGES = STAGES;                        // every stage's configuration
})();
