// Recorded (energy per atom u, fitted temperature kT) points and the heat capacities C = du / dkT built from
// neighbouring points. Pure: no DOM, no imports.

// Two points closer than this in kT are too noisy to give a heat capacity.
export const PAIR_MIN_GAP = 0.15;
const POINTS_GAP_TOL = 1e-9;   // so a gap of exactly 0.15 pairs despite floating-point noise

export function createPoints() {
  const byU = new Map();
  const subs = new Set();
  const notify = () => { for (const fn of [...subs]) fn(); };
  return {
    record(u, kT) {
      if (!Number.isFinite(u) || !Number.isFinite(kT)) return;
      byU.set(u, kT);
      notify();
    },
    remove(u) {
      if (byU.delete(u)) notify();
    },
    clear() {
      if (!byU.size) return;
      byU.clear();
      notify();
    },
    // Copies, sorted by u, so a caller cannot reach into the store.
    list() {
      return [...byU].map(([u, kT]) => ({ u, kT })).sort((a, b) => a.u - b.u);
    },
    subscribe(fn) { subs.add(fn); return () => { subs.delete(fn); }; }
  };
}

// Sort by kT, start at the lowest point and pair it with the first point at least PAIR_MIN_GAP above; that upper
// point then starts the next pair. Points passed over (and any tail that never reaches the gap) are skipped.
// A pair is { kT, C, lo, hi }: C the slope between the two points used (lo the lower kT, hi the upper, copies), kT their midpoint.
export function pairCapacities(list) {
  const pts = list.map(p => ({ u: p.u, kT: p.kT })).sort((a, b) => a.kT - b.kT);
  const pairs = [];
  const skipped = [];
  if (!pts.length) return { pairs, skipped };
  let lo = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const dkT = p.kT - lo.kT;
    if (dkT >= PAIR_MIN_GAP - POINTS_GAP_TOL && dkT > 0) {
      pairs.push({ kT: (lo.kT + p.kT) / 2, C: (p.u - lo.u) / dkT, lo: { u: lo.u, kT: lo.kT }, hi: { u: p.u, kT: p.kT } });
      lo = p;
    } else {
      skipped.push(p.u);
    }
  }
  return { pairs, skipped };
}
