import { apply, collapse, isSolved, radarEchoes } from './rules';
import { parseLevel } from './level';
import { soundsFor, type Sound } from './sounds';
import type { Tutor } from './tutorial';
import type { Board, Command, LevelData, State } from './types';

/** One attempt at a level. There is no undo: a mistake is mended by starting over. */
export class Session {
  readonly board: Board;
  state: State;
  /** What the latest command or collapse sounded like. */
  sounds: Sound[] = [];
  /** The robots that the latest turn of the radars reached standing still. */
  echoes: number[] = [];
  private readonly initial: State;

  constructor(data: LevelData, private readonly tutor?: Tutor) {
    const parsed = parseLevel(data);
    this.board = parsed.board;
    this.initial = this.state = parsed.state;
  }

  get solved(): boolean {
    return isSolved(this.board, this.state);
  }

  /** Returns true if something visibly changed. */
  command(robot: number, command: Command): boolean {
    this.sounds = [];
    this.echoes = [];
    if (this.solved) return false;
    const next = apply(this.board, this.state, robot, command);
    if (next === this.state) return false;
    this.sounds = soundsFor(this.board, this.state, next, robot, command);
    this.echoes = radarEchoes(this.board, this.state, next);
    this.tutor?.observe(this.board, this.state, next, robot, command);
    this.state = next;
    return true;
  }

  /** A cracked floor gives way; see `crackingRobot`. */
  collapse(): void {
    const next = collapse(this.board, this.state);
    this.sounds = soundsFor(this.board, this.state, next);
    this.state = next;
  }

  restart(): void {
    this.state = this.initial;
    this.sounds = [];
    this.echoes = [];
  }
}
