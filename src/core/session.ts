import { apply, hasProgressed, isSolved } from './rules';
import { parseLevel } from './level';
import type { Board, Command, LevelData, State } from './types';

/** One attempt at a level: current state plus the undo history shared by both players. */
export class Session {
  readonly board: Board;
  state: State;
  private readonly initial: State;
  private history: State[] = [];

  constructor(data: LevelData) {
    const parsed = parseLevel(data);
    this.board = parsed.board;
    this.initial = this.state = parsed.state;
  }

  get solved(): boolean {
    return isSolved(this.board, this.state);
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  get moves(): number {
    return this.history.length;
  }

  /** Returns true if something visibly changed. */
  command(robot: number, command: Command): boolean {
    if (this.solved) return false;
    const next = apply(this.board, this.state, robot, command);
    if (next === this.state) return false;
    if (hasProgressed(this.state, next)) this.history.push(this.state);
    this.state = next;
    return true;
  }

  undo(): void {
    this.state = this.history.pop() ?? this.state;
  }

  /** Restarting is itself undoable, so a stray button press costs nothing. */
  restart(): void {
    if (!hasProgressed(this.initial, this.state)) return;
    this.history.push(this.state);
    this.state = this.initial;
  }
}
