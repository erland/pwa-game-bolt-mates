import { describe, expect, it } from 'vitest';
import { stickDirection } from '../src/input/gamepad';
import { HOLD_MS, Repeater, STEP_MS } from '../src/input/repeater';

const FRAME = 1000 / 60;

/** The frames at which a direction held from frame 0 takes a step. */
function steps(frames: number): number[] {
  const repeater = new Repeater();
  const fired: number[] = [];
  let frame = 0;
  repeater.press('a', () => fired.push(frame));
  for (frame = 1; frame <= frames; frame++) repeater.update(FRAME);
  return fired;
}

describe('a held direction', () => {
  it('takes one step for a tap', () => {
    expect(steps(Math.floor(HOLD_MS / FRAME) - 1)).toEqual([0]);
  });

  it('then keeps the pace of the rolling, without drifting', () => {
    const fired = steps(600);
    const gaps = fired.slice(2).map((frame, i) => frame - fired[i + 1]);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(Math.ceil(STEP_MS / FRAME));
    expect((fired.at(-1)! - fired[1]) / gaps.length).toBeCloseTo(STEP_MS / FRAME, 1);
  });

  it('stops when released, also by its own step', () => {
    const repeater = new Repeater();
    let count = 0;
    repeater.press('a', () => {
      if (++count === 2) repeater.release('a');
    });
    for (let i = 0; i < 100; i++) repeater.update(FRAME);
    expect(count).toBe(2);
  });
});

describe('a stick', () => {
  it('has to be pushed to start, and let back to stop', () => {
    expect(stickDirection(0.45, 0, null)).toBeNull();
    expect(stickDirection(0.6, 0, null)).toBe('right');
    expect(stickDirection(0.45, 0, 'right')).toBe('right');
    expect(stickDirection(0.2, 0, 'right')).toBeNull();
  });

  it('keeps its direction near a diagonal', () => {
    expect(stickDirection(0.7, 0.75, 'right')).toBe('right');
    expect(stickDirection(0.3, 0.9, 'right')).toBe('down');
  });
});

describe('a press', () => {
  it('says which step it begins with', () => {
    const repeater = new Repeater();
    const firsts: boolean[] = [];
    repeater.press('a', (first) => firsts.push(first));
    repeater.update(HOLD_MS);
    expect(firsts).toEqual([true, false]);
  });
});

describe('letting go', () => {
  it('is told once, and only for what was held', () => {
    let count = 0;
    const repeater = new Repeater(() => count++);
    repeater.press('a', () => {});
    repeater.release('b');
    repeater.release('a');
    repeater.release('a');
    expect(count).toBe(1);
  });
});
