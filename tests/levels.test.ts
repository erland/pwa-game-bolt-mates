import { describe, expect, it } from 'vitest';
import { parseLevel } from '../src/core/level';
import { isPressed } from '../src/core/rules';
import { solve } from '../src/core/solver';
import { LEVELS } from '../src/levels';

const [hello, tug] = LEVELS.map(parseLevel);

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
