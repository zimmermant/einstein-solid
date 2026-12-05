// Published heat capacities for stage 3. Every number below was read from the cited table, not from memory.
// The values are kept AS PRINTED (the source's own units) with one conversion factor per material, so each entry
// can be checked against the page it came from. `points` is [T in K, C in J/(mol K)].
// The page must hold no external URL (build.js enforces it), so links to the sources live in README.md and the
// lab notebook; the page prints `source` as text.
//
// Diamond: A. Einstein, Ann. Phys. 22, 180-190 (1907), table on p. 190: H. F. Weber's measurements, which Einstein
//   took from the Landolt-Boernstein tables. c is in cal per gram-atom per degree; 1 cal = 4.184 J.
// Aluminium, copper, lead: R. J. Corruccini and J. J. Gniewek, "Specific Heats and Enthalpies of Technical Solids
//   at Low Temperatures: A Compilation From the Literature", NBS Monograph 21 (1960), Table 4, pp. 7-9.
//   c_p is in J/(g K); multiplied here by the molar mass in g/mol. The monograph states an accuracy of about
//   0.2 percent above 40 K. Its underlying measurements: Giauque & Meads 1941 and others (Al, Cu); Meads, Forsythe
//   & Giauque 1941 and Horowitz et al. 1952 (Pb).

const DATA_CAL = 4.184;            // J per cal
const DATA_M_AL = 26.982;          // g/mol
const DATA_M_CU = 63.546;
const DATA_M_PB = 207.2;

const DATA_EINSTEIN = 'Weber’s measurements as tabulated by Einstein, Ann. Phys. 22, 180 (1907), p. 190';
const DATA_NBS = 'Corruccini and Gniewek, NBS Monograph 21 (1960), Table 4';

function dataScale(rows, factor) {
  return rows.map(([T, c]) => [T, c * factor]);
}

export const MATERIALS = [
  { key: 'd', name: 'Diamond', color: '#444444', shape: 'diamond', tmax: 1300, pressure: true,
    source: DATA_EINSTEIN,
    points: dataScale([
      [222.4, 0.762], [262.4, 1.146], [283.7, 1.354], [306.4, 1.582], [331.3, 1.838], [358.5, 2.118],
      [413.0, 2.661], [479.2, 3.280], [520.0, 3.631], [879.7, 5.290], [1079.7, 5.387], [1258.0, 5.507]
    ], DATA_CAL) },
  { key: 'a', name: 'Aluminium', color: '#7a4fb3', shape: 'triangle', tmax: 320, pressure: true,
    source: DATA_NBS,
    points: dataScale([
      [30, 0.0315], [40, 0.0775], [50, 0.142], [60, 0.214], [80, 0.357], [100, 0.481],
      [120, 0.580], [140, 0.654], [160, 0.713], [200, 0.797], [240, 0.849], [300, 0.902]
    ], DATA_M_AL) },
  { key: 'c', name: 'Copper', color: '#b3541e', shape: 'circle', tmax: 320, pressure: true,
    source: DATA_NBS,
    points: dataScale([
      [20, 0.0077], [30, 0.027], [40, 0.060], [50, 0.099], [60, 0.137], [80, 0.205],
      [100, 0.254], [120, 0.288], [160, 0.332], [200, 0.356], [240, 0.371], [300, 0.386]
    ], DATA_M_CU) },
  { key: 'p', name: 'Lead', color: '#1f5fa8', shape: 'cross', tmax: 320, pressure: true,
    source: DATA_NBS,
    points: dataScale([
      [8, 0.0073], [10, 0.0137], [15, 0.0335], [20, 0.0531], [25, 0.0681], [30, 0.0796], [40, 0.0944],
      [50, 0.103], [60, 0.108], [80, 0.114], [100, 0.118], [140, 0.121], [200, 0.125], [300, 0.130]
    ], DATA_M_PB) }
];
