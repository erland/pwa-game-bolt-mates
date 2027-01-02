import { inRadar } from '../src/core/rules';
import { describe, expect, it } from 'vitest';
import { parseLevel } from '../src/core/level';
import { DELTA, isPressed } from '../src/core/rules';
import { solve, type Step } from '../src/core/solver';
import type { State } from '../src/core/types';
import { LEVELS } from '../src/levels';

const [hello, tug, post, stopper, workshop, fire, ice, laser, shrink, teleport, cracks, blinking, lift, mirrors, belts, lantern, iceBeam] = LEVELS.map(parseLevel);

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

/** Each new level is unsolvable without the thing it is about. */
describe.each([
  ['Brandvakten needs the fire smothered', fire, (_: State, next: State) => next.doused.length === 0],
  [
    'Halkan needs the colleague as a stopper on the ice',
    ice,
    (state: State, next: State, s: Step) => {
      if (s.command.type !== 'move') return true;
      return !next.boxes.some((b, i) => {
        const a = state.boxes[i];
        if (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) < 2) return false;
        const [x, y] = [b.x + Math.sign(b.x - a.x), b.y + Math.sign(b.y - a.y)];
        return next.robots.some((r) => r.x === x && r.y === y);
      });
    },
  ],
  ['Laserljuset needs the wooden crate as a shield', laser, (_: State, next: State) => !next.boxes.some((b) => !b.glass && b.y === 3)],
  ['Krymparen needs a small robot', shrink, (_: State, next: State) => !next.robots.some((r) => r.small)],
  ['Krymparen needs a robot to grow again', shrink, (state: State, next: State) => !next.robots.some((r, i) => !r.small && state.robots[i].small)],
  [
    'Teleporten needs the cell sent through',
    teleport,
    (state: State, next: State) => !next.boxes.some((b, i) => Math.abs(b.x - state.boxes[i].x) > 1),
  ],
  ['Sprickorna needs a small robot on the cracked floor', cracks, (_: State, next: State) => !next.robots.some((r) => r.small && r.x === 5 && r.y === 2)],
])('%s', (_, level, allow) => {
  it('cannot be solved otherwise', () => {
    expect(solve(level.board, level.state, allow)).toBeNull();
  });
});

describe('Blinkljuset', () => {
  const { board, state } = blinking;

  it('cannot be passed while the lasers are lit', () => {
    expect(solve(board, { ...state, lit: true }, (_, __, s) => s.command.type !== 'wait')).toBeNull();
  });

  it.each(['a', 'b'])('needs someone on button %s', (id) => {
    expect(solve(board, state, (_, next) => !isPressed(board, next, id))).toBeNull();
  });
});

describe('Hissen', () => {
  const { board, state } = lift;

  it.each(['a', 'b'])('needs someone on button %s', (id) => {
    expect(solve(board, state, (_, next) => !isPressed(board, next, id))).toBeNull();
  });

  it.each([0, 1])('needs robot %i to work the lifts for the other', (i) => {
    const onButton = (p: { x: number; y: number }) => board.tiles[p.y * board.width + p.x].kind === 'button';
    expect(solve(board, state, (_, next) => !onButton(next.robots[i]))).toBeNull();
  });
});

describe('Spegeln', () => {
  const { board, state } = mirrors;

  it('needs the mirror turned', () => {
    expect(solve(board, state, (s, next) => next.boxes[0].mirror === s.boxes[0].mirror)).toBeNull();
  });

  it('needs the mirror moved', () => {
    expect(solve(board, state, (s, next) => next.boxes[0].x === s.boxes[0].x && next.boxes[0].y === s.boxes[0].y)).toBeNull();
  });
});

describe('Rullbandet', () => {
  it('needs the belt, and so the button that starts it', () => {
    const { board, state } = belts;
    expect(solve(board, state, (_, __, s) => s.command.type !== 'tick')).toBeNull();
    expect(solve(board, state, (_, next) => !isPressed(board, next, 'a'))).toBeNull();
  });
});

describe('Lyktan', () => {
  it('needs the lantern', () => {
    const { board, state } = lantern;
    const dark: State = { ...state, robots: [{ ...state.robots[0], module: 'none' }, state.robots[1]] };
    expect(solve(board, dark)).toBeNull();
  });
});

describe('Isstrålen', () => {
  it('needs the ice beam', () => {
    const { board, state } = iceBeam;
    expect(solve(board, state, (_, __, s) => s.command.type !== 'action')).toBeNull();
  });
});

describe('the camera levels', () => {
  const start = (id: string) => parseLevel(LEVELS.find((l) => l.id === id)!);
  const untouched = (a: State, b: State) => JSON.stringify(a.boxes) === JSON.stringify(b.boxes);

  it('need the crate to blind the camera', () => {
    const { board, state } = start('18');
    expect(solve(board, state, untouched)).toBeNull();
  });

  it('need the button that turns the camera', () => {
    const { board, state } = start('19');
    expect(solve({ ...board, cameraButton: undefined }, state)).toBeNull();
  });

  it('need the piston to get the crate past the tube', () => {
    const { board, state } = start('20');
    expect(solve(board, state, (_, __, step) => step.command.type !== 'action')).toBeNull();
  });
});

describe('the radar levels', () => {
  it.each(['21', '22', '23'])('%s cannot be done without going where the radar reaches', (id) => {
    const { board, state } = parseLevel(LEVELS.find((l) => l.id === id)!);
    expect(solve(board, state, (_, next) => next.robots.every((r) => !inRadar(board, r)))).toBeNull();
  });
});

describe('the exits', () => {
  it.each(LEVELS)('of $name are one for each robot', ({ rows }) => {
    const all = rows.join('');
    expect([all.split('5').length - 1, all.split('6').length - 1]).toEqual([1, 1]);
  });
});

describe('the frame', () => {
  it.each(LEVELS)('of $name is stone all the way round', ({ rows }) => {
    const width = Math.max(...rows.map((r) => r.length));
    const grid = rows.map((r) => r.padEnd(width));
    const edge = [grid[0], grid.at(-1)!, ...grid.flatMap((r) => [r[0], r[width - 1]])].join('');
    expect(edge).toMatch(/^#+$/);
  });
});
