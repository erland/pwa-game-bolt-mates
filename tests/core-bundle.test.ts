/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import solutions from '../tvos/BoltMatesTests/solutions.json';

/**
 * The file the tvOS app ships, run with nothing but the JavaScript language, much like in
 * JavaScriptCore. This catches most mistakes without a Mac.
 */
describe('core.js', () => {
  const context = createContext({});
  runInContext(readFileSync('tvos/BoltMates/Resources/core.js', 'utf8'), context);
  const core = context.BoltMates;
  const dirs: Record<string, string> = { u: 'up', d: 'down', l: 'left', r: 'right', a: 'action', w: 'wait' };

  it('has a solution for every level', () => {
    expect(solutions).toHaveLength(JSON.parse(core.levels()).length);
  });

  it.each(solutions.map((solution, level) => [level + 1, solution] as const))('solves level %i', (level, solution) => {
    let view = JSON.parse(core.load(level - 1));
    for (const step of solution.split(' ')) view = JSON.parse(step[1] === 'w' ? core.blink() : step[1] === 't' ? core.tick() : step[1] === 's' ? core.sweep(3) : core.command(Number(step[0]), dirs[step[1]]));
    expect(view.solved).toBe(true);
  });
});
