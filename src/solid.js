// A random Einstein solid: energy sharing only. 400 oscillators pass single units of energy around at random.
// Pure: no DOM. Nothing here knows about temperature; the fit lives in einstein.js.

export const SOLID_N = 400;    // oscillators
export const SETTLE_BASE = 30; // sweeps of burn-in, and sampled sweeps needed, at u <= 1

// Sweeps of burn-in, and (the same number) of sampled sweeps a fit needs, for u energy units per atom. The solid relaxes more slowly the more
// energy it holds (near u = 4 about 90 sweeps), so the wait grows with u: 30 up to u = 1, then 30 (1 + u)^2 / 4: 68 at u = 2, 120 at u = 3,
// 188 at u = 4 (instructor decision, 2026-12-04). Pure; nothing here knows about temperature.
export function settleSweeps(u) {
  return Math.round(SETTLE_BASE * Math.max(1, (1 + u) * (1 + u) / 4));
}

// mulberry32: small seeded generator, uniform in [0, 1).
export function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSolid(rng) {
  const occ = new Int32Array(SOLID_N);
  let total = 0, sweeps = 0, accSweeps = 0, inSweep = 0, counts = [], burn = settleSweeps(0), need = settleSweeps(0);

  const pick = () => Math.floor(rng() * SOLID_N);

  // A (re)start: the statistics are cleared and the waits are fixed for this measurement from the energy per atom it starts with.
  function clearStats() {
    sweeps = 0; accSweeps = 0; inSweep = 0; counts = [];
    burn = settleSweeps(total / SOLID_N);
    need = settleSweeps(total / SOLID_N);
  }

  function sample() {
    for (let i = 0; i < SOLID_N; i++) {
      const n = occ[i];
      while (counts.length <= n) counts.push(0);
      counts[n]++;
    }
    accSweeps++;
  }

  return {
    setTotal(q) {
      while (total < q) { occ[pick()]++; total++; }
      while (total > q) {
        const i = pick();
        if (occ[i] > 0) { occ[i]--; total--; }
      }
      clearStats();
    },
    equalize() {
      const base = Math.floor(total / SOLID_N), extra = total - base * SOLID_N;
      for (let i = 0; i < SOLID_N; i++) occ[i] = base + (i < extra ? 1 : 0);
      clearStats();
    },
    // One move: a random donor gives one unit to a random recipient (possibly itself) if it has one.
    // A rejected move still counts. Each completed sweep of SOLID_N moves is sampled at its end, after burn-in (`burn` sweeps).
    step(moves) {
      for (let m = 0; m < moves; m++) {
        const donor = pick(), recipient = pick();
        if (occ[donor] > 0) { occ[donor]--; occ[recipient]++; }
        if (++inSweep === SOLID_N) {
          inSweep = 0; sweeps++;
          if (sweeps > burn) sample();
        }
      }
    },
    snapshot() {
      return { occ: occ.slice(), total, sweeps, accSweeps, counts: counts.slice(), burn, need };
    }
  };
}
