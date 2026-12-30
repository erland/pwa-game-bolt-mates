import { describe, expect, it } from 'vitest';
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
    expect(s.state.boxes[0]).toEqual({ x: 2, y: 0 });
    s.command(0, action); // would drop it in the pit
    expect(s.state.boxes[0]).toEqual({ x: 2, y: 0 });
  });

  it('drags an adjacent box while backing away', () => {
    const s = new Session(level(['.1$', '2..'], 'magnet'));
    s.command(0, action);
    expect(s.state.robots[0].x).toBe(0);
    expect(s.state.boxes[0].x).toBe(1);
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
