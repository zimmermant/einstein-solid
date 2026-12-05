import test from 'node:test';
import assert from 'node:assert/strict';
import { RUN_RATES, RUN_MAX_DT, RUN_MAX_MOVES, createRunner } from '../src/runner.js';

// A fake solid, clock and scheduler: the runner is driven one frame at a time, with no real time anywhere.
function rig() {
  const log = { moves: [], frames: 0, scheduled: 0 };
  const clock = { t: 10 };
  const queue = [];
  const solid = { step: (m) => log.moves.push(m) };
  const runner = createRunner({
    solid, now: () => clock.t, schedule: (fn) => { log.scheduled++; queue.push(fn); },
    onFrame: (m) => { log.frames++; log.lastMoves = m; }
  });
  const frame = (dt) => { clock.t += dt; const fn = queue.shift(); if (fn) fn(); return Boolean(fn); };
  const total = () => log.moves.reduce((s, m) => s + m, 0);
  return { runner, log, clock, queue, frame, total };
}

test('constants: the three speeds, the largest time step and the largest number of moves in one frame', () => {
  assert.deepEqual(RUN_RATES, { slow: 500, medium: 6000, fast: 96000 });
  assert.equal(RUN_MAX_DT, 0.1);
  assert.equal(RUN_MAX_MOVES, 4000);
});

test('one second at medium speed in 60 frames is 6000 moves (the rounding carries over, nothing is lost)', () => {
  const r = rig();
  r.runner.start();
  for (let i = 0; i < 60; i++) assert.ok(r.frame(1 / 60));
  assert.ok(Math.abs(r.total() - 6000) <= 60, `${r.total()} moves`);
  assert.ok(Math.abs(r.total() - 6000) <= 1, 'with the carry the total is exact to one move');
  assert.equal(r.log.frames, 60, 'onFrame runs every frame');
});

test('slow speed at 60 frames a second: 8 or 9 moves a frame, 500 in all (carry)', () => {
  const r = rig();
  r.runner.setRate('slow');
  r.runner.start();
  for (let i = 0; i < 60; i++) r.frame(1 / 60);
  assert.ok(r.log.moves.every(m => m === 8 || m === 9), r.log.moves.join(','));
  assert.ok(Math.abs(r.total() - 500) <= 1, `${r.total()}`);
});

test('after a long gap the first frame moves at most RUN_MAX_DT worth: 600 at medium, 4000 at fast', () => {
  for (const [rate, most] of [['medium', 600], ['fast', 4000]]) {
    const r = rig();
    r.runner.setRate(rate);
    r.runner.start();
    r.frame(30);
    assert.ok(r.log.moves[0] <= most, `${rate}: ${r.log.moves[0]}`);
    assert.equal(r.log.moves[0], most, `${rate}: the gap is clamped to RUN_MAX_DT, not dropped`);
  }
});

test('the move cap applies to one frame, and the excess does not pile up into the next frame', () => {
  const r = rig();
  r.runner.setRate('fast');
  r.runner.start();
  r.frame(0.1);
  assert.equal(r.log.moves[0], RUN_MAX_MOVES);
  r.frame(0.001);
  assert.ok(r.log.moves[1] <= 96, `${r.log.moves[1]}: a carry of the capped excess would give thousands`);
});

test('a clock that goes backwards accounts for no time: no moves, the frame is reported with 0, and the carry is kept', () => {
  const r = rig();
  r.runner.setRate('slow');
  r.runner.start();
  r.frame(1 / 60);                         // 8 moves, a third of a move carried
  assert.equal(r.log.moves.at(-1), 8);
  r.frame(-1);                             // the clock stepped back a second
  assert.equal(r.log.lastMoves, 0, 'a negative gap is no time at all');
  assert.equal(r.log.moves.length, 1, 'solid.step was not called again');
  r.frame(1 / 60);
  r.frame(1 / 60);
  assert.ok(Math.abs(r.total() - 500 * 3 / 60) <= 1, `${r.total()}: the carry survived the backward step`);
});

test('stop() schedules nothing further, a frame already queued does nothing, and running() says so', () => {
  const r = rig();
  r.runner.start();
  assert.equal(r.runner.running(), true);
  r.frame(1 / 60);
  r.runner.stop();
  assert.equal(r.runner.running(), false);
  const scheduled = r.log.scheduled, moves = r.log.moves.length, frames = r.log.frames;
  r.frame(1 / 60);                       // the callback that was already queued
  assert.equal(r.log.scheduled, scheduled, 'a stopped runner schedules nothing');
  assert.equal(r.log.moves.length, moves);
  assert.equal(r.log.frames, frames);
});

test('after stop and start the first frame is clamped as after a gap; a stale frame from before the stop cannot double the speed', () => {
  const r = rig();
  r.runner.start();
  r.frame(1 / 60);
  r.runner.stop();
  r.clock.t += 500;
  r.runner.start();
  assert.equal(r.queue.length, 2, 'the old callback is still queued, and the new one');
  const idle = r.total(), idleFrames = r.log.frames;
  r.frame(0.05);                         // the stale one: ignored
  assert.equal(r.total(), idle, 'the stale frame moves nothing');
  assert.equal(r.log.frames, idleFrames, 'and is not reported');
  const before = r.total();
  r.frame(0.05);                         // the live one
  assert.ok(r.total() - before <= 600, `${r.total() - before}`);
  assert.ok(r.total() - before >= 290, 'and it did move');
  r.frame(1 / 60);
  assert.equal(r.queue.length, 1, 'exactly one frame stays scheduled');
});

test('start() twice is one loop; setRate ignores a name it does not know; a rate change takes effect on the next frame', () => {
  const r = rig();
  r.runner.start();
  r.runner.start();
  assert.equal(r.queue.length, 1);
  r.runner.setRate('nonsense');
  r.frame(0.05);
  assert.equal(r.log.moves[0], 300, 'still medium');
  r.runner.setRate('fast');
  r.frame(0.01);
  assert.equal(r.log.moves[1], 960);
});

test('a clock that does not advance, or goes backwards, moves nothing and never makes a negative number of moves', () => {
  const r = rig();
  r.runner.start();
  r.frame(0);
  r.frame(-5);
  r.frame(0.05);
  assert.ok(r.log.moves.every(m => m >= 0));
  assert.equal(r.total(), 300);
});
