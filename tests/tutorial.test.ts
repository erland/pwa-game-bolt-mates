import { describe, expect, it } from 'vitest';
import { Session } from '../src/core/session';
import { howToPlay, Tutor } from '../src/core/tutorial';
import type { LevelData, Module } from '../src/core/types';
import { LEVELS } from '../src/levels';

const level = (rows: string[], module: Module = 'none'): LevelData => ({ id: 't', name: 't', hint: '', modules: [module, 'none'], rows });
const right = { type: 'move', dir: 'right' } as const;
const tip = (s: Session, t: Tutor, coop = false) => t.tip(s.board, s.state, coop ? [0, 1] : [0], coop, 'gamepad');

describe('tips', () => {
  it('teach driving, switching and the goal in turn', () => {
    const tutor = new Tutor();
    const s = new Session(level(['1....', '2....']), tutor);
    expect(tip(s, tutor)).toContain('styrkorset');
    s.command(0, right);
    expect(tip(s, tutor)).toContain('tryck X');
    tutor.switched();
    expect(tip(s, tutor)).toContain('Målet');
  });

  it('say nothing about switching to two players', () => {
    const tutor = new Tutor();
    tutor.load(['move']);
    const s = new Session(level(['1....', '2....']), tutor);
    expect(tip(s, tutor, true)).toContain('Målet');
  });

  it('tell how to use a module until it has been used', () => {
    const tutor = new Tutor();
    tutor.load(['move', 'switch', 'goal']);
    const s = new Session(level(['1.$..', '2....'], 'magnet'), tutor);
    expect(tip(s, tutor)).toContain('Magneten');
    s.command(0, { type: 'action' });
    expect(tip(s, tutor)).not.toContain('Magneten');
  });

  it('leave a tip that is only read after a while', () => {
    const tutor = new Tutor();
    tutor.load(['move', 'switch']);
    const s = new Session(level(['1..........', '2..........']), tutor);
    for (let i = 0; i < 10; i++) {
      expect(tip(s, tutor)).toContain('Målet');
      s.command(0, right);
    }
    expect(tip(s, tutor)).toBeNull();
    expect(tutor.list).toContain('goal');
  });

  it('come on every level without breaking, and fit on one line of the TV', () => {
    for (const data of LEVELS) {
      const tutor = new Tutor();
      const s = new Session(data, tutor);
      for (let text = tip(s, tutor); text; text = tip(s, tutor)) {
        expect(text.length, text).toBeLessThan(110);
        tutor.load([...tutor.list, ...showingOf(tutor)]);
      }
    }
    expect(howToPlay('remote').join(' ')).toContain('Spela/Paus');
  });
});

/** The tip that is showing, which the test marks as seen whatever it takes to be done with it. */
const showingOf = (tutor: Tutor): string[] => [(tutor as unknown as { showing: string }).showing];
