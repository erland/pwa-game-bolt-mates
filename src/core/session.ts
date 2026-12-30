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
    return this.history.length > 0 && !this.state.lost;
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

  /** A destroyed robot cannot be undone: the level has to be played again. */
  undo(): void {
    if (this.state.lost) return;
    this.state = this.history.pop() ?? this.state;
  }

  /** Restarting is itself undoable, so a stray button press costs nothing. Not after a loss. */
  restart(): void {
    if (!hasProgressed(this.initial, this.state)) return;
    if (this.state.lost) this.history = [];
    else this.history.push(this.state);
    this.state = this.initial;
  }
}
