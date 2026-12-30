export type Dir = 'up' | 'down' | 'left' | 'right';

/** More modules (lantern, ice, lift) are added here as worlds are built. */
export type Module = 'none' | 'magnet' | 'piston';

export interface Pos {
  x: number;
  y: number;
}

export interface Robot extends Pos {
  dir: Dir;
  module: Module;
}

export type Tile =
  | { kind: 'void' }
  | { kind: 'wall' }
  | { kind: 'floor' }
  | { kind: 'pit' }
  | { kind: 'exit' }
  | { kind: 'socket' }
  | { kind: 'tube' }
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
}

/** Everything that can change, and therefore everything undo has to restore. */
export interface State {
  robots: [Robot, Robot];
  boxes: Box[];
}

export interface LevelData {
  id: string;
  name: string;
  hint: string;
  modules: [Module, Module];
  rows: string[];
}

export type Command = { type: 'move'; dir: Dir } | { type: 'action' };
