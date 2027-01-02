import { apply, isSolved, RADAR_STRIDE } from './rules';
import type { Board, Command, Dir, State } from './types';

export interface Step {
  robot: number;
  command: Command;
}

const DIRS: Dir[] = ['up', 'down', 'left', 'right'];
const COMMANDS: Command[] = [...DIRS.map((dir): Command => ({ type: 'move', dir })), { type: 'action' }, { type: 'wait' }, { type: 'tick' }, { type: 'sweep', turns: RADAR_STRIDE }];

const key = (s: State): string =>
  s.robots.map((r) => `${r.x},${r.y},${r.dir},${r.module},${r.carried},${r.small}`).join(';') +
  '|' +
  s.boxes.map((b) => `${b.x},${b.y}${b.cell ? 'c' : ''}${b.glass ? 'g' : ''}${b.mirror ?? ''}`).sort().join(';') +
  '|' +
  s.benches.map((b) => b.module).join(';') +
  '|' +
  s.doused.join(',') +
  '|' +
  s.broken.join(',') +
  '|' +
  s.frozen.join(',') +
  '|' +
  s.lit +
  '|' +
  s.sweep;

/**
 * Breadth-first search for the shortest solution. Used by the tests to prove that levels are
 * solvable and that the intended trick is really required. `allow` can forbid certain steps.
 */
export function solve(
  board: Board,
  start: State,
  allow: (state: State, next: State, step: Step) => boolean = () => true,
): Step[] | null {
  interface Node {
    state: State;
    step?: Step;
    parent?: Node;
  }
  const pathTo = (node: Node): Step[] => (node.parent ? [...pathTo(node.parent), node.step!] : []);
  const seen = new Set([key(start)]);
  const queue: Node[] = [{ state: start }];
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    const { state } = node;
    if (isSolved(board, state)) return pathTo(node);
    for (let robot = 0; robot < 2; robot++) {
      for (const command of COMMANDS) {
        const next = apply(board, state, robot, command);
        const step: Step = { robot, command };
        if (next === state || next.lost || !allow(state, next, step)) continue;
        const k = key(next);
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push({ state: next, step, parent: node });
      }
    }
  }
  return null;
}
