import { apply, collapse, isSolved } from './rules';
import { parseLevel } from './level';
import type { Board, Command, LevelData, State } from './types';

/** One attempt at a level. There is no undo: a mistake is mended by starting over. */
export class Session {
  readonly board: Board;
  state: State;
  private readonly initial: State;

  constructor(data: LevelData) {
    const parsed = parseLevel(data);
    this.board = parsed.board;
    this.initial = this.state = parsed.state;
  }

  get solved(): boolean {
    return isSolved(this.board, this.state);
  }

  /** Returns true if something visibly changed. */
  command(robot: number, command: Command): boolean {
    if (this.solved) return false;
    const next = apply(this.board, this.state, robot, command);
    if (next === this.state) return false;
    this.state = next;
    return true;
  }

  /** A cracked floor gives way; see `crackingRobot`. */
  collapse(): void {
    this.state = collapse(this.board, this.state);
  }

  restart(): void {
    this.state = this.initial;
  }
}
