export type Dir = 'up' | 'down' | 'left' | 'right';

/** More modules (lantern, ice) are added here as worlds are built. */
export type Module = 'none' | 'magnet' | 'piston' | 'lift';

export interface Pos {
  x: number;
  y: number;
}

export interface Robot extends Pos {
  dir: Dir;
  module: Module;
  /** On the other robot's back: shares its position and cannot do anything. */
  carried: boolean;
  /** Shrunk: fits in narrow passages and is too light to break floors, too weak to push or use modules. */
  small: boolean;
}

export type Tile =
  | { kind: 'void' }
  | { kind: 'wall' }
  | { kind: 'floor' }
  | { kind: 'pit' }
  | { kind: 'exit' }
  | { kind: 'socket' }
  | { kind: 'tube' }
  | { kind: 'hurdle' }
  | { kind: 'bench' }
  | { kind: 'fire' }
  | { kind: 'ice' }
  | { kind: 'crack' }
  | { kind: 'vent' }
  | { kind: 'shrinker' }
  | { kind: 'teleport' }
  | { kind: 'emitter'; dir: Dir }
  | { kind: 'sensor'; robot: number }
  | { kind: 'button'; id: string }
  | { kind: 'door'; id: string };

/** Static part of a level: never changes while playing. */
export interface Board {
  id: string;
  name: string;
  hint: string;
  width: number;
  height: number;
  tiles: Tile[];
}

/** A crate, or a power cell that has to end up in a socket. Both are pushed and pulled alike. */
export interface Box extends Pos {
  cell: boolean;
  /** Laser light passes through a glass crate. */
  glass: boolean;
}

/** A workbench and the module lying on it ('none' when empty). */
export interface Bench extends Pos {
  module: Module;
}

/** Everything that can change, and therefore everything undo has to restore. */
export interface State {
  robots: [Robot, Robot];
  boxes: Box[];
  benches: Bench[];
  /** Tile indices of fires that a crate has smothered, and of cracked floors that have fallen in. */
  doused: number[];
  broken: number[];
  /** Set when a robot has been destroyed. Only undo and restart help then. */
  lost: 'fire' | 'laser' | 'fall' | null;
}

export interface LevelData {
  id: string;
  name: string;
  hint: string;
  modules: [Module, Module];
  /** The module on each bench '&', in reading order. */
  benches?: Module[];
  rows: string[];
}

export type Command = { type: 'move'; dir: Dir } | { type: 'action' };
