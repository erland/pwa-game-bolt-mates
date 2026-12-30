import { describe, expect, it } from 'vitest';
import { parseLevel } from '../src/core/level';
import { DELTA, isPressed } from '../src/core/rules';
import { solve, type Step } from '../src/core/solver';
import type { State } from '../src/core/types';
import { LEVELS } from '../src/levels';

const [hello, tug, post, stopper, workshop] = LEVELS.map(parseLevel);

describe('every level', () => {
  it.each(LEVELS)('$name is solvable', (data) => {
    const { board, state } = parseLevel(data);
    expect(solve(board, state)).not.toBeNull();
  });
});

describe('Hej, kollega', () => {
  it('cannot be solved without using both buttons', () => {
    for (const id of ['a', 'b']) {
      expect(solve(hello.board, hello.state, (_, next) => !isPressed(hello.board, next, id))).toBeNull();
    }
  });
});

describe('Dragkampen', () => {
  it('needs the magnet', () => {
    expect(solve(tug.board, tug.state, (_, __, s) => s.command.type !== 'action')).toBeNull();
  });

  it('needs the other robot to push the box', () => {
    const noPush = solve(tug.board, tug.state, (state, next, s) => {
      const boxMoved = state.boxes.some((b, i) => b !== next.boxes[i]);
      return !(s.robot === 1 && boxMoved);
    });
    expect(noPush).toBeNull();
  });
});

describe('Rörposten', () => {
  const action = (robot: number) => (state: State, next: State, s: Step) =>
    !(s.robot === robot && s.command.type === 'action');

  it.each([
    ['magnet', 0],
    ['piston', 1],
  ])('needs the %s', (_, robot) => {
    expect(solve(post.board, post.state, action(robot))).toBeNull();
  });
});

describe('Stoppklossen', () => {
  it('needs the piston', () => {
    expect(solve(stopper.board, stopper.state, (_, __, s) => s.command.type !== 'action')).toBeNull();
  });

  it('needs the other robot to stop the shot', () => {
    // Forbid every shot that ends right in front of the colleague.
    const unaided = solve(stopper.board, stopper.state, (state, next, s) => {
      if (s.command.type !== 'action') return true;
      const box = next.boxes[0];
      const delta = DELTA[state.robots[s.robot].dir];
      const other = next.robots[1 - s.robot];
      return !(other.x === box.x + delta.x && other.y === box.y + delta.y);
    });
    expect(unaided).toBeNull();
  });
});

describe('Verkstaden', () => {
  const { board, state } = workshop;

  it('needs someone on the power button', () => {
    expect(solve(board, state, (_, next) => !isPressed(board, next, 'a'))).toBeNull();
  });

  it('needs a module swap', () => {
    expect(solve(board, state, (s, next) => s.benches[0].module === next.benches[0].module)).toBeNull();
  });

  it('needs a colleague to be carried', () => {
    expect(solve(board, state, (_, next) => !next.robots.some((r) => r.carried))).toBeNull();
  });
});
