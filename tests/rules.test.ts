import { describe, expect, it } from 'vitest';
import { BLINK_OFF_MS, BLINK_ON_MS, blinkTime, crackingRobot, destroyed, isBelow, isExitOpen, isPressed, kindAt, laserBeams, cameraSight, isDoorOpen, inRadar } from '../src/core/rules';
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
    expect(two.state.boxes.map((b) => b.x)).toEqual([1, 2]);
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
    const open = new Session(level(['1%+', '526']));
    expect(isExitOpen(open.board, open.state)).toBe(false);
    open.command(0, right);
    expect(isExitOpen(open.board, open.state)).toBe(true);
    expect(open.state.boxes[0]).toMatchObject({ x: 2, y: 0, cell: true });
  });

  it('is only solved once the cells are in place', () => {
    const s = new Session(level(['15..', '26..', '.%+.']));
    s.command(0, right);
    s.command(1, right);
    expect(s.solved).toBe(false); // both on the exit, but it has no power

    const done = new Session(level(['.1%+', '52..', '6...']));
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
    expect(s.state.boxes[0]).toMatchObject({ x: 1, y: 0, cell: true });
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
    const s = new Session(level(['125'], 'lift'));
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

  it('trades modules', () => {
    const s = new Session(bench);
    s.command(0, right);
    s.command(0, action);
    expect(s.state.robots[0].module).toBe('lift');
    expect(s.state.benches[0].module).toBe('none');
  });

  it('needs a module per bench', () => {
    expect(() => new Session(level(['1&', '2.']))).toThrow(/bench/);
  });
});

const down = { type: 'move', dir: 'down' } as const;

describe('fire', () => {
  it('destroys a robot, and the level has to be restarted', () => {
    const s = new Session(level(['1!.', '2..']));
    s.command(0, right);
    expect(s.state.lost).toBe('fire');
    expect(s.command(1, right)).toBe(false);
    expect(destroyed(s.board, s.state)).toEqual([0]);
    s.restart();
    expect(s.state.lost).toBeNull();
    expect(destroyed(s.board, s.state)).toEqual([]);
  });

  it('is smothered by a crate but never takes a cell', () => {
    const s = new Session(level(['1$!.', '2...']));
    s.command(0, right);
    expect(s.state.boxes).toHaveLength(0);
    s.command(0, right);
    expect(s.state.lost).toBeNull();
    s.restart();
    expect(s.state.boxes).toHaveLength(1);

    const cell = new Session(level(['1%!+', '2...']));
    cell.command(0, right);
    expect(cell.state.boxes).toHaveLength(1);
    expect(cell.state.boxes[0].x).toBe(1);
  });
});

describe('ice', () => {
  it('slides robots and pushed boxes until something is in the way', () => {
    const s = new Session(level(['1---.', '2....']));
    s.command(0, right);
    expect(s.state.robots[0].x).toBe(4);

    const push = new Session(level(['1$--#', '2....']));
    push.command(0, right);
    expect(push.state.boxes[0].x).toBe(3);
    expect(push.state.robots[0].x).toBe(1);
  });
});

describe('laser', () => {
  it('burns a robot in the beam while the plate is held', () => {
    const lit = new Session(level(['>2..', '1...', '3...']));
    lit.command(0, down);
    expect(lit.state.lost).toBe('laser');
    expect(destroyed(lit.board, lit.state).length).toBeGreaterThan(0);
  });

  it('is stopped by a crate but not by glass', () => {
    for (const [crate, lost] of [['$', null], ['G', 'laser']] as const) {
      const s = new Session(level([`>${crate}2.`, '1...', '3...']));
      s.command(0, down);
      expect(s.state.lost).toBe(lost);
    }
  });
});

describe('shrinking machine', () => {
  it('lets a small robot through a vent but not push', () => {
    const s = new Session(level(['1m:$.m', '2.....']));
    s.command(0, right);
    expect(s.state.robots[0].small).toBe(true);
    s.command(0, right);
    s.command(0, right); // too weak to push
    expect(s.state.boxes[0].x).toBe(3);
    expect(s.state.robots[0].x).toBe(2);
  });
});

describe('teleport', () => {
  it('only takes a robot that uses it, and only when the other pad is free', () => {
    const s = new Session(level(['1o..o.', '2.....']));
    s.command(0, right);
    expect(s.state.robots[0].x).toBe(1);
    s.command(0, action);
    expect(s.state.robots[0].x).toBe(4);
    expect(s.sounds).toContain('teleport');
    s.command(0, action); // and back again
    expect(s.state.robots[0].x).toBe(1);
  });

  it('sends what stands on a pad when a robot facing it uses it', () => {
    const s = new Session(level(['1$o.o.', '2.....']));
    s.command(0, right);
    expect(s.state.boxes[0].x).toBe(2);
    s.command(0, action);
    expect(s.state.boxes[0].x).toBe(4);
    s.state = { ...s.state, robots: [{ ...s.state.robots[0], x: 2 }, s.state.robots[1]] };
    expect(s.command(0, action)).toBe(false); // the far pad is taken
  });

  it('takes a small robot too', () => {
    const s = new Session(level(['1mo.o', '2....']));
    s.command(0, right);
    s.command(0, right);
    s.command(0, action);
    expect(s.state.robots[0]).toMatchObject({ x: 4, small: true });
  });
});

describe('a press of a direction', () => {
  const steer = { type: 'steer', dir: 'down' } as const;

  it('turns a robot that faces elsewhere, and moves it the next time', () => {
    const s = new Session(level(['12', '..']));
    s.state = { ...s.state, robots: [{ ...s.state.robots[0], dir: 'right' }, s.state.robots[1]] };
    s.command(0, steer);
    expect(s.state.robots[0]).toMatchObject({ y: 0, dir: 'down' });
    expect(s.sounds).not.toContain('kor');
    s.command(0, steer);
    expect(s.state.robots[0].y).toBe(1);
  });
});

describe('a box', () => {
  it('keeps its id when another one burns up', () => {
    const s = new Session(level(['1$!%.+', '2.....']));
    const cell = s.state.boxes[1].id;
    s.command(0, right);
    expect(s.state.boxes.map((b) => b.id)).toEqual([cell]);
  });
});

describe('cracked floor', () => {
  it('falls in after something heavy has left it', () => {
    const s = new Session(level(['1x..', '2...']));
    s.command(0, right);
    s.command(0, right);
    s.command(0, left);
    expect(s.state.robots[0].x).toBe(2);
    expect(s.state.broken).toEqual([1]);
  });

  it('gives way under a full-sized robot that stays on it, for good', () => {
    const s = new Session(level(['1x..', '2...']));
    expect(crackingRobot(s.board, s.state)).toBeNull();
    s.command(0, right);
    expect(crackingRobot(s.board, s.state)).toEqual({ robot: 0, x: 1, y: 0 });
    s.collapse();
    expect(s.state.lost).toBe('fall');
    expect(destroyed(s.board, s.state)).toEqual([0]);
  });

  it('holds a small robot', () => {
    const s = new Session(level(['1mx.', '2...']));
    s.command(0, right);
    s.command(0, right);
    expect(crackingRobot(s.board, s.state)).toBeNull();
    s.collapse();
    expect(s.state.lost).toBeNull();
  });

  it('still holds a robot that pushes a box off it and follows', () => {
    const s = new Session(level(['1$x..', '2....']));
    s.command(0, right); // the box onto the crack
    s.command(0, right); // on, with the robot right behind
    expect(s.state.robots[0].x).toBe(2);
    expect(s.state.broken).toEqual([]);
    expect(crackingRobot(s.board, s.state)?.robot).toBe(0);
    s.command(0, right);
    expect(s.state.broken).toEqual([2]);
  });
});

describe('blinking lasers', () => {
  const wait = { type: 'wait' } as const;
  const blinking = () => new Session(level(['#W#', '1.2']));

  it('are off at first and then switch on and off while waiting', () => {
    const s = blinking();
    expect(laserBeams(s.board, s.state)).toHaveLength(0);
    expect(blinkTime(s.board, s.state)).toBe(BLINK_OFF_MS);
    s.command(0, wait);
    expect(laserBeams(s.board, s.state)).toHaveLength(1);
    expect(s.sounds).toContain('laser');
    expect(blinkTime(s.board, s.state)).toBe(BLINK_ON_MS);
  });

  it('destroy a robot that rolls into the light or stands there when it comes', () => {
    const into = blinking();
    into.command(0, wait);
    into.command(0, right);
    expect(into.state.lost).toBe('laser');

    const under = blinking();
    under.command(0, right);
    expect(under.state.lost).toBeNull();
    under.command(0, wait);
    expect(under.state.lost).toBe('laser');
    expect(destroyed(under.board, under.state)).toEqual([0]);
  });

  it('start over unlit, and nothing happens by waiting without them', () => {
    const s = blinking();
    s.command(0, wait);
    s.restart();
    expect(s.state.lit).toBe(false);
    const still = new Session(level(['1.2']));
    expect(still.command(0, wait)).toBe(false);
  });
});

describe('elevators and tunnels', () => {
  const lifts = () => new Session(level(['1PuQ.', '2a...']));

  it('only let a robot into the tunnel from a lowered elevator', () => {
    const s = lifts();
    s.command(0, right); // onto the raised elevator
    s.command(0, right); // the tunnel is below
    expect(s.state.robots[0].x).toBe(1);
    s.command(1, right); // holds button a
    expect(isBelow(s.board, s.state, s.state.robots[0])).toBe(true);
    expect(s.sounds).toContain('hiss-ner');
    s.command(0, right);
    expect(s.state.robots[0].x).toBe(2);
    s.command(0, right); // the far elevator is up: nobody holds b
    expect(s.state.robots[0].x).toBe(2);
  });

  it('cannot be entered from the floor while lowered, or by boxes', () => {
    const down = new Session(level(['1P.', '2a.']));
    down.command(1, right);
    down.command(0, right);
    expect(down.state.robots[0].x).toBe(0);

    const box = new Session(level(['1$P2']));
    box.command(0, right);
    expect(box.state.boxes[0].x).toBe(1);
  });
});

describe('mirrors', () => {
  it('are turned by Använd and bend the light into a receiver that works as a button', () => {
    // The plate lights the laser; the mirror sends it up to the receiver for door A.
    const s = new Session(level(['...Y.', '>3.\\.', '..212', 'A....']));
    s.state = { ...s.state, robots: [{ ...s.state.robots[0], x: 1, y: 1 }, { ...s.state.robots[1], x: 3, y: 2, dir: 'up' }] };
    expect(isPressed(s.board, s.state, 'a')).toBe(false);
    s.command(1, action);
    expect(s.state.boxes[0].mirror).toBe('/');
    expect(s.sounds).toContain('spegel');
    expect(isPressed(s.board, s.state, 'a')).toBe(true);
  });
});

describe('conveyor belts', () => {
  const tick = { type: 'tick' } as const;

  it('move everything on them a square, queues and all', () => {
    const s = new Session(level(['.))).', '1...2']));
    s.state = { ...s.state, robots: [{ ...s.state.robots[0], x: 1, y: 0 }, { ...s.state.robots[1], x: 2, y: 0 }] };
    s.command(0, tick);
    expect(s.state.robots.map((r) => r.x)).toEqual([2, 3]);
  });

  it('stand still until their button is held', () => {
    const s = new Session({ ...level(['1a$))', '2....']), belts: 'a' });
    s.state = { ...s.state, boxes: [{ ...s.state.boxes[0], x: 3 }] };
    expect(s.command(0, tick)).toBe(false);
    s.command(0, right);
    expect(s.sounds).toContain('band');
    expect(s.command(0, tick)).toBe(true);
    expect(s.state.boxes[0].x).toBe(4);
  });
});

describe('lantern', () => {
  it('makes hidden floor solid, also under whoever stands there when the light leaves', () => {
    const s = new Session(level(['1.??.', '.2...'], 'lantern'));
    expect(kindAt(s.board, s.state, { x: 2, y: 0 })).toBe('floor');
    s.command(0, right);
    s.command(0, right);
    expect(s.state.robots[0].x).toBe(2);
    s.command(0, { type: 'move', dir: 'up' }); // turns away
    expect(kindAt(s.board, s.state, { x: 2, y: 0 })).toBe('floor');
    expect(kindAt(s.board, s.state, { x: 3, y: 0 })).toBe('pit');
  });
});

describe('ice beam', () => {
  it('freezes three squares ahead into a bridge to slide over', () => {
    const s = new Session(level(['1~~~..', '2.....'], 'ice'));
    s.command(0, action);
    expect(s.state.frozen).toEqual([1, 2, 3]);
    expect(s.sounds).toContain('frys');
    s.command(0, right);
    expect(s.state.robots[0].x).toBe(4);
  });
});

describe('the exits', () => {
  it('belong to one robot each', () => {
    const s = new Session(level(['16', '25']));
    s.command(0, right);
    s.command(1, right);
    expect(s.solved).toBe(false);
    const right_way = new Session(level(['15', '26']));
    right_way.command(0, right);
    right_way.command(1, right);
    expect(right_way.solved).toBe(true);
  });
});

describe('cameras', () => {
  // A camera in the top wall looks down at the square in front of door C.
  const room = (rows: string[], turns?: string) => {
    const data = { ...level(rows), turns };
    return new Session(data);
  };
  const doorOpen = (s: Session) => isDoorOpen(s.board, s.state, { x: 5, y: 3 });
  const rows = ['##9####', '#.....#', '#.....#', '#...1C#', '#....2#', '#######'];

  it('shut door C while they see a robot', () => {
    const s = room(rows);
    expect(doorOpen(s)).toBe(true);
    s.command(0, { type: 'move', dir: 'left' });
    expect(s.sounds).toContain('larm');
    expect(doorOpen(s)).toBe(false);
  });

  it('see a strip that is one square wide next to the lens and three further off', () => {
    const s = room(rows);
    const at = (y: number) => cameraSight(s.board, s.state).filter((p) => p.y === y).map((p) => p.x).sort();
    expect(at(1)).toEqual([2]);
    expect(at(2)).toEqual([1, 2, 3]);
  });

  it('are blinded by a crate against the lens, but not by a glass one', () => {
    const blind = room(['##9####', '#.$...#', '#.....#', '#1..C.#', '#2....#', '#######']);
    expect(cameraSight(blind.board, blind.state)).toEqual([]);
    const glass = room(['##9####', '#.G...#', '#.....#', '#1..C.#', '#2....#', '#######']);
    expect(cameraSight(glass.board, glass.state).length).toBeGreaterThan(0);
  });

  it('turn a quarter while their button is held', () => {
    const s = room(['##9####', '#.....#', '#.....#', '#1..C.#', '#2a...#', '#######'], 'a');
    const before = cameraSight(s.board, s.state);
    s.command(1, right);
    expect(cameraSight(s.board, s.state)).not.toEqual(before);
    expect(cameraSight(s.board, s.state).every((p) => p.x < 2)).toBe(true);
  });

  it('keep the letter c for themselves', () => {
    expect(() => room(['##9####', '#1c2..#', '#######'])).toThrow();
  });
});

describe('radars', () => {
  // The radar is at (2,1): robot 1 is due east of it (90 degrees) and robot 2 south-east of it.
  const room = (rows: string[] = ['#######', '#.@.1.#', '#..2..#', '#######']) => new Session(level(rows));
  const left = { type: 'move', dir: 'left' } as const;
  const turn = (s: Session, times: number) => {
    for (let i = 0; i < times; i++) s.command(0, { type: 'sweep' });
  };

  it('watch the squares whose middle a beam 80 degrees wide covers', () => {
    const s = room();
    const east = (sweep: number) => inRadar(s.board, { x: 4, y: 1 }, sweep);
    expect([...Array(36).keys()].filter(east)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('catch a robot that moves under the beam', () => {
    const s = room();
    turn(s, 6);
    s.command(0, left);
    expect(s.state.lost).toBe('radar');
    expect(destroyed(s.board, s.state)).toEqual([0]);
    expect(s.sounds).toContain('sedd');
  });

  it('leave be whoever moves elsewhere, turns or stands still', () => {
    const s = room();
    s.command(1, right);
    s.command(0, { type: 'steer', dir: 'down' });
    turn(s, 6);
    s.command(0, { type: 'steer', dir: 'left' });
    expect(s.state.lost).toBeNull();
  });

  it('hear of, but do not see, a robot standing still when the beam reaches it', () => {
    const s = room();
    turn(s, 1);
    expect(s.echoes).toEqual([]);
    turn(s, 1);
    expect(s.echoes).toEqual([0]);
    expect(s.sounds).toContain('eko');
    expect(s.state.lost).toBeNull();
    turn(s, 1);
    expect(s.echoes).toEqual([]);
  });

  it('catch a robot that is still rolling when the beam comes over it', () => {
    const s = room();
    s.command(0, { type: 'sweep', turns: 2, rolling: [0] });
    expect(s.state.lost).toBe('radar');
    expect(destroyed(s.board, s.state)).toEqual([0]);
    expect(s.sounds).not.toContain('eko');
  });

  it('go round without a sound', () => {
    const s = room();
    for (let i = 1; i <= 36; i++) {
      s.command(0, { type: 'sweep' });
      expect(s.state.sweep).toBe(i % 36);
      expect(s.sounds.filter((n) => n !== 'eko')).toEqual([]);
    }
  });

  it('do not see a small robot', () => {
    const s = room(['#######', '#.@.1.#', '#..2..#', '#######']);
    s.state = { ...s.state, robots: [{ ...s.state.robots[0], small: true }, s.state.robots[1]] };
    turn(s, 6);
    s.command(0, left);
    expect(s.state.lost).toBeNull();
  });
});
