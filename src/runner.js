// The animation loop of stage 1: calls solid.step with a number of random moves worth the time since the last frame. No DOM and no
// real clock in here: `now` (seconds) and `schedule` (run this function on the next frame) are injected, so a test drives it frame by frame.
export const RUN_RATES = { slow: 500, medium: 6000, fast: 96000 };   // moves per second
export const RUN_MAX_DT = 0.1;       // s: the longest time one frame may account for (a stalled tab or a resume never jumps)
export const RUN_MAX_MOVES = 4000;   // moves in one frame, whatever the rate and the time step

// createRunner({ solid, now, schedule, onFrame }) -> { start(), stop(), setRate(name), running() }
// A frame moves floor(rate x dt + carry) moves; the fraction left over is carried to the next frame, so slow speed (8.3 moves a frame) is
// 500 moves a second exactly. When the cap bites the excess is dropped, not carried (carry is only the part of a move left over, below 1), so a long frame never piles moves onto the next.
// Each start() opens a new loop (epoch): a frame still queued from before a stop() sees an old epoch and does nothing.
export function createRunner({ solid, now, schedule, onFrame }) {
  let rate = RUN_RATES.medium, going = false, last = 0, carry = 0, epoch = 0;

  function frame(mine) {
    if (mine !== epoch || !going) return;
    const t = now();
    const dt = Math.min(Math.max(t - last, 0), RUN_MAX_DT);
    last = t;
    const exact = rate * dt + carry;
    const whole = Math.floor(exact + 1e-9);          // 1e-9: 0.1 s at 96000 per second must not be 9599.999999
    const moves = Math.min(whole, RUN_MAX_MOVES);
    carry = Math.max(0, exact - whole);      // only the part of a move left over: the excess the cap cut off is never carried
    if (moves > 0) solid.step(moves);
    onFrame(moves);
    if (mine === epoch && going) schedule(() => frame(mine));
  }

  return {
    start() {
      if (going) return;
      going = true;
      last = now();
      carry = 0;
      epoch++;
      const mine = epoch;
      schedule(() => frame(mine));
    },
    stop() { going = false; epoch++; },
    setRate(name) { if (Object.hasOwn(RUN_RATES, name)) rate = RUN_RATES[name]; },
    running: () => going
  };
}
