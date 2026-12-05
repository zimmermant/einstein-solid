// A test helper (not a test file): a seeded solid brought to a state the way the page's test hook does it (equal shares at
// energy per atom u, then `sweeps` sweeps), for the stage 1 tests.
import { createRng, createSolid, SOLID_N } from '../src/solid.js';

export function settledSolid(seed, sweeps, u) {
  const solid = createSolid(createRng(seed));
  solid.setTotal(Math.round(u * SOLID_N));
  solid.equalize();
  solid.step(sweeps * SOLID_N);
  return solid;
}

export const settled = (seed, sweeps, u) => settledSolid(seed, sweeps, u).snapshot();

// The states the stage 1 lints and the rounding test walk through: the extremes and some between.
export const SHARE_US = [0.05, 0.5, 1, 2, 4];
export const SHARE_SEED = 7;
export const SHARE_SWEEPS = 400;      // enough to be ready at every u of the slider (u = 4 needs 376: burn-in plus sampled sweeps)
