import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Session } from '../src/core/session';
import { SOUNDS } from '../src/core/sounds';
import type { LevelData, Module } from '../src/core/types';

const level = (rows: string[], module: Module = 'none'): LevelData => ({ id: 't', name: 't', hint: '', modules: [module, 'none'], rows });
const right = { type: 'move', dir: 'right' } as const;
const action = { type: 'action' } as const;

const heard = (data: LevelData, ...commands: (typeof right | typeof action)[]) => {
  const s = new Session(data);
  for (const c of commands) s.command(0, c);
  return s.sounds;
};

describe('sounds', () => {
  it('har en ljudfil för varje ljud', () => {
    for (const name of SOUNDS) expect(existsSync(`tvos/BoltMates/Sound/${name}.wav`), name).toBe(true);
  });

  it('rolls, pushes and stays quiet against a wall', () => {
    expect(heard(level(['1..', '2..']), right)).toEqual(['kor']);
    expect(heard(level(['1$.', '2..']), right)).toEqual(['kor', 'knuff']);
    expect(heard(level(['1#.', '2..']), right)).toEqual([]);
  });

  it('plays the module instead of the movement', () => {
    expect(heard(level(['1.$', '2..'], 'magnet'), action)).toEqual(['magnet']);
    expect(heard(level(['1$.', '2..'], 'piston'), action)).toEqual(['kolv']);
    expect(heard(level(['12.', '...'], 'lift'), action)).toEqual(['lyft']);
  });

  it('tells of doors, the power cell, the exit and the finish', () => {
    expect(heard(level(['1a.', '2A.']), right)).toContain('dorr');
    expect(heard(level(['1%+', '*2*']), right)).toEqual(['kor', 'knuff', 'uttag', 'utgang']);
    const s = new Session(level(['1*', '2*']));
    s.command(0, right);
    s.command(1, right);
    expect(s.sounds).toContain('klar');
  });

  it('tells of each way to be destroyed', () => {
    expect(heard(level(['1!.', '2..']), right)).toContain('dod-eld');
    const s = new Session(level(['1x.', '2..']));
    s.command(0, right);
    s.collapse();
    expect(s.sounds).toEqual(['dod-fall']);
    s.restart();
    expect(s.sounds).toEqual([]);
  });
});

describe('elevator sounds', () => {
  it('is heard going down and coming up again', () => {
    const lift = level(['1P.', '2a.']);
    const s = new Session(lift);
    s.command(1, right);
    expect(s.sounds).toContain('hiss-ner');
    s.command(1, right);
    expect(s.sounds).toContain('hiss-upp');
  });
});
