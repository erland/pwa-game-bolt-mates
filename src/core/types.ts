export type Dir = 'up' | 'down' | 'left' | 'right';

export type Module = 'none' | 'magnet' | 'piston' | 'lift' | 'lantern' | 'ice';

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
  /** The goal of one of the robots. */
  | { kind: 'exit'; robot: number }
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
  /** A blinking laser goes on and off by itself; the others are lit from a plate. */
  | { kind: 'emitter'; dir: Dir; blinking: boolean }
  | { kind: 'sensor'; robot: number }
  | { kind: 'button'; id: string }
  /** A lift that goes down to tunnel level while the button with its letter is held. */
  | { kind: 'elevator'; id: string }
  /** Runs under the floor, reached only from a lowered elevator. */
  | { kind: 'tunnel' }
  /** A conveyor belt, moving whatever is on it one square per tick of its clock. */
  | { kind: 'belt'; dir: Dir }
  /** Laser light falling on it counts as holding the button with its letter. */
  | { kind: 'receiver'; id: string }
  /** Floor that is only there while a lantern shines on it, or something stands on it. */
  | { kind: 'hidden' }
  /** Watches the squares ahead of it. While any camera sees a robot, door C is shut. */
  | { kind: 'camera'; dir: Dir }
  /** Turns a beam over the squares around it, and catches whoever moves under it. */
  | { kind: 'radar' }
  | { kind: 'door'; id: string };

/** Static part of a level: never changes while playing. */
export interface Board {
  id: string;
  name: string;
  hint: string;
  width: number;
  height: number;
  tiles: Tile[];
  /** The button that starts the belts; without one they always run. */
  beltButton?: string;
  /** The button that turns every camera a quarter clockwise while it is held. */
  cameraButton?: string;
}

/** A crate, or a power cell that has to end up in a socket. Both are pushed and pulled alike. */
export interface Box extends Pos {
  /** Stays the same while the box exists, so that it can be followed on screen. */
  id: number;
  cell: boolean;
  /** Laser light passes through a glass crate. */
  glass: boolean;
  /** A crate carrying a mirror, which turns laser light a quarter. */
  mirror?: '/' | '\\';
}

/** A workbench and the module lying on it ('none' when empty). */
export interface Bench extends Pos {
  module: Module;
}

/** Everything that can change while playing. */
export interface State {
  robots: [Robot, Robot];
  boxes: Box[];
  benches: Bench[];
  /** Tile indices of fires that a crate has smothered, and of cracked floors that have fallen in. */
  doused: number[];
  broken: number[];
  /** Tile indices that the ice beam has frozen. */
  frozen: number[];
  /** Whether the blinking lasers are on right now. */
  lit: boolean;
  /** Set when a robot has been destroyed. Only restart helps then. */
  /** How many turns the radar beams have taken from straight up, going clockwise. */
  sweep: number;
  lost: 'fire' | 'laser' | 'fall' | 'radar' | null;
  /** The robots that a radar caught. */
  caught?: number[];
}

export interface LevelData {
  id: string;
  name: string;
  hint: string;
  modules: [Module, Module];
  /** The module on each bench '&', in reading order. */
  benches?: Module[];
  /** The button 'a'-'d' that starts the belts. */
  belts?: string;
  /** The button 'a'-'d' that turns the cameras. */
  turns?: string;
  rows: string[];
}

/** What happens by waiting: 'wait' is the blinking lasers switching, 'tick' the belts moving a step, 'sweep' the radars turning. */
export type Command =
  /** What a press does: turns a robot that faces elsewhere, and otherwise moves it. */
  | { type: 'steer'; dir: Dir }
  | { type: 'move'; dir: Dir } | { type: 'action' } | { type: 'wait' } | { type: 'tick' } /** `rolling` are the robots that have not yet rolled to where they are going. */
  | { type: 'sweep'; turns?: number; rolling?: number[] };
