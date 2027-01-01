import type { Dir } from '../core/types';

/** What a player wants to do, independent of device. `player` is 0 or 1. */
export type InputAction =
  /** `first` is the step a press begins with, before a held direction starts to repeat. */
  | { type: 'dir'; player: number; dir: Dir; first?: boolean }
  | { type: 'action'; player: number }
  /** A held direction was let go. */
  | { type: 'release' }
  | { type: 'switch' }
  /** Leaves a menu; does nothing while playing. */
  | { type: 'back' }
  | { type: 'restart' }
  | { type: 'menu' };

export type Emit = (action: InputAction) => void;
