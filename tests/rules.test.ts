import { describe, expect, it } from 'vitest';
import { isExitOpen } from '../src/core/rules';
import { Session } from '../src/core/session';
import type { LevelData, Module } from '../src/core/types';

const level = (rows: string[], module: Module = 'none'): LevelData => ({
  id: 't',
  name: 't',
  hint: '',
  modules: [module, 'none'],
  rows,
});
const right = { type: 'move', dir: 'right' } as const;
const left = { type: 'move', dir: 'left' } as const;
const action = { type: 'action' } as const;

describe('movement', () => {
  it('pushes one box but not two', () => {
    const one = new Session(level(['1$..2']));
    one.command(0, right);
    expect(one.state.boxes[0].x).toBe(2);

    const two = new Session(level(['1$$.2']));
    two.command(0, right);
    expect(two.moves).toBe(0);
  });

  it('keeps a door open while something is in it', () => {
    const s = new Session(level(['1a.', '2A.']));
    s.command(0, right);
    s.command(1, right);
    s.command(0, left);
    expect(s.state.robots[1].x).toBe(1);
    s.command(1, right);
    s.command(1, left);
    expect(s.state.robots[1].x).toBe(2);
  });
});

describe('magnet', () => {
  it('pulls a distant box one tile, over a pit', () => {
    const s = new Session(level(['1~.$', '2...'], 'magnet'));
    s.command(0, action);
    expect(s.state.boxes[0]).toMatchObject({ x: 2, y: 0 });
    s.command(0, action); // would drop it in the pit
    expect(s.state.boxes[0]).toMatchObject({ x: 2, y: 0 });
  });

  it('drags an adjacent box while backing away', () => {
    const s = new Session(level(['.1$', '2..'], 'magnet'));
    s.command(0, action);
    expect(s.state.robots[0].x).toBe(0);
    expect(s.state.boxes[0].x).toBe(1);
  });
});

describe('power cells', () => {
  it('opens the exit only while every socket holds a cell', () => {
    const open = new Session(level(['1%+', '*2*']));
    expect(isExitOpen(open.board, open.state)).toBe(false);
    open.command(0, right);
    expect(isExitOpen(open.board, open.state)).toBe(true);
    expect(open.state.boxes[0]).toEqual({ x: 2, y: 0, cell: true });
    open.undo();
    expect(isExitOpen(open.board, open.state)).toBe(false);
  });

  it('is only solved once the cells are in place', () => {
    const s = new Session(level(['1*..', '2*..', '.%+.']));
    s.command(0, right);
    s.command(1, right);
    expect(s.solved).toBe(false); // both on the exit, but it has no power

    const done = new Session(level(['.1%+', '*2..', '*...']));
    const down = { type: 'move', dir: 'down' } as const;
    done.command(0, right); // the cell slides into the socket
    done.command(1, down);
    done.command(1, left);
    done.command(0, left);
    done.command(0, left);
    done.command(0, down);
    expect(done.solved).toBe(true);
  });

  it('does not count a crate in a socket', () => {
    const s = new Session(level(['1$+%.', '2....']));
    s.command(0, right);
    expect(isExitOpen(s.board, s.state)).toBe(false);
  });

  it('can be pulled by the magnet', () => {
    const s = new Session(level(['1.%', '2.+'], 'magnet'));
    s.command(0, action);
    expect(s.state.boxes[0]).toEqual({ x: 1, y: 0, cell: true });
  });

  it('needs one socket per cell', () => {
    expect(() => new Session(level(['1%.', '2..']))).toThrow(/socket/);
  });
});

describe('piston', () => {
  it('launches a box until something is in the way', () => {
    const s = new Session(level(['1$...#', '2.....'], 'piston'));
    s.command(0, action);
    expect(s.state.boxes[0]).toMatchObject({ x: 4, y: 0 });
    expect(s.state.robots[0].x).toBe(0);
    s.undo();
    expect(s.state.boxes[0].x).toBe(1);
  });

  it('stops before a pit and needs the box right in front', () => {
    const s = new Session(level(['1$.~.', '2....'], 'piston'));
    s.command(0, action);
    expect(s.state.boxes[0].x).toBe(2);
    s.command(0, action);
    expect(s.state.boxes[0].x).toBe(2);
  });
});

describe('tube', () => {
  it('takes boxes but not robots', () => {
    const s = new Session(level(['1$==.', '2....']));
    s.command(0, right);
    expect(s.state.boxes[0].x).toBe(2);
    s.command(0, right); // the box is in the tube, out of reach
    expect(s.state.robots[0].x).toBe(1);
    expect(s.state.boxes[0].x).toBe(2);
  });

  it('lets the magnet pull a box back out', () => {
    const s = new Session(level(['.1=$', '2...'], 'magnet'));
    s.command(0, action);
    expect(s.state.boxes[0].x).toBe(2);
    s.command(0, action);
    expect(s.state.boxes[0].x).toBe(1);
    expect(s.state.robots[0].x).toBe(0);
  });
});

describe('lift', () => {
  const down = { type: 'move', dir: 'down' } as const;

  it('carries the colleague and puts it down in front', () => {
    const s = new Session(level(['12..'], 'lift'));
    s.command(0, action);
    expect(s.state.robots[1]).toMatchObject({ x: 0, carried: true });
    expect(s.command(1, right)).toBe(false);
    s.command(0, right);
    expect(s.state.robots[1].x).toBe(1);
    s.command(0, action);
    expect(s.state.robots[1]).toMatchObject({ x: 2, carried: false });
    s.undo();
    expect(s.state.robots[1].carried).toBe(true);
  });

  it('reaches across a low barrier that nobody can walk past', () => {
    const s = new Session(level(['21^.'], 'lift'));
    s.command(0, left); // turn towards the colleague
    s.command(0, action);
    s.command(0, right);
    expect(s.state.robots[0].x).toBe(1);
    s.command(0, action);
    expect(s.state.robots[1]).toMatchObject({ x: 3, carried: false });
    s.command(0, action); // and picks it up again from this side
    expect(s.state.robots[1].carried).toBe(true);
  });

  it('does not count a carried robot as having reached the exit', () => {
    const s = new Session(level(['12*'], 'lift'));
    s.command(0, action);
    s.command(0, right);
    s.command(0, right);
    expect(s.solved).toBe(false);
  });

  it('does nothing without a colleague in front', () => {
    const s = new Session(level(['1.2', '...'], 'lift'));
    s.command(0, down);
    expect(s.command(0, action)).toBe(false);
  });
});

describe('workbench', () => {
  const bench = { ...level(['1&.', '2..']), benches: ['lift' as const] };

  it('trades modules, and the trade can be undone', () => {
    const s = new Session(bench);
    s.command(0, right);
    s.command(0, action);
    expect(s.state.robots[0].module).toBe('lift');
    expect(s.state.benches[0].module).toBe('none');
    s.undo();
    expect(s.state.robots[0].module).toBe('none');
    expect(s.state.benches[0].module).toBe('lift');
  });

  it('needs a module per bench', () => {
    expect(() => new Session(level(['1&', '2.']))).toThrow(/bench/);
  });
});

describe('undo', () => {
  it('restores moves and restarts', () => {
    const s = new Session(level(['1..', '2..']));
    s.command(0, right);
    s.restart();
    expect(s.state.robots[0].x).toBe(0);
    s.undo();
    expect(s.state.robots[0].x).toBe(1);
    s.undo();
    expect(s.state.robots[0].x).toBe(0);
    expect(s.canUndo).toBe(false);
  });

  it('does not count turning on the spot', () => {
    const s = new Session(level(['#1.', '2..']));
    s.command(0, left);
    expect(s.state.robots[0].dir).toBe('left');
    expect(s.canUndo).toBe(false);
  });
});
