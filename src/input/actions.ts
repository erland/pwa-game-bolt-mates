import type { Dir } from '../core/types';

/** What a player wants to do, independent of device. `player` is 0 or 1. */
export type InputAction =
  | { type: 'dir'; player: number; dir: Dir }
  | { type: 'action'; player: number }
  | { type: 'switch' }
  /** Leaves a menu; does nothing while playing. */
  | { type: 'back' }
  | { type: 'restart' }
  | { type: 'menu' };

export type Emit = (action: InputAction) => void;
