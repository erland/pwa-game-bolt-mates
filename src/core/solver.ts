import { apply, isSolved } from './rules';
import type { Board, Command, Dir, State } from './types';

export interface Step {
  robot: number;
  command: Command;
}

const DIRS: Dir[] = ['up', 'down', 'left', 'right'];
const COMMANDS: Command[] = [...DIRS.map((dir): Command => ({ type: 'move', dir })), { type: 'action' }];

const key = (s: State): string =>
  s.robots.map((r) => `${r.x},${r.y},${r.dir}`).join(';') +
  '|' +
  s.boxes.map((b) => `${b.x},${b.y}${b.cell ? 'c' : ''}`).sort().join(';');

/**
 * Breadth-first search for the shortest solution. Used by the tests to prove that levels are
 * solvable and that the intended trick is really required. `allow` can forbid certain steps.
 */
export function solve(
  board: Board,
  start: State,
  allow: (state: State, next: State, step: Step) => boolean = () => true,
): Step[] | null {
  const seen = new Set([key(start)]);
  const queue: { state: State; path: Step[] }[] = [{ state: start, path: [] }];
  for (let i = 0; i < queue.length; i++) {
    const { state, path } = queue[i];
    if (isSolved(board, state)) return path;
    for (let robot = 0; robot < 2; robot++) {
      for (const command of COMMANDS) {
        const next = apply(board, state, robot, command);
        const s: Step = { robot, command };
        if (next === state || !allow(state, next, s)) continue;
        const k = key(next);
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push({ state: next, path: [...path, s] });
      }
    }
  }
  return null;
}
