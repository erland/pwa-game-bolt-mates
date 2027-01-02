import type { Board, Box, Command, Dir, Pos, Robot, State, Tile } from './types';

export const DELTA: Record<Dir, Pos> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const step = (p: Pos, dir: Dir, n = 1): Pos => ({
  x: p.x + DELTA[dir].x * n,
  y: p.y + DELTA[dir].y * n,
});

const same = (a: Pos, b: Pos): boolean => a.x === b.x && a.y === b.y;

export function tileAt(board: Board, p: Pos): Tile {
  if (p.x < 0 || p.y < 0 || p.x >= board.width || p.y >= board.height) return { kind: 'void' };
  return board.tiles[p.y * board.width + p.x];
}

const boxAt = (state: State, p: Pos): number => state.boxes.findIndex((b) => same(b, p));
const robotAt = (state: State, p: Pos): number => state.robots.findIndex((r) => same(r, p));
const occupied = (state: State, p: Pos): boolean => boxAt(state, p) >= 0 || robotAt(state, p) >= 0;

/** Is something standing on a button with this letter? Light goes by this alone, see `trace`. */
function isHeld(board: Board, state: State, id: string): boolean {
  const onButton = (p: Pos) => {
    const t = tileAt(board, p);
    return t.kind === 'button' && t.id === id;
  };
  // A laser plate doubles as the button for door 'd', for its own robot only.
  const onPlate = (r: Robot, i: number) => {
    const t = tileAt(board, r);
    return id === 'd' && t.kind === 'sensor' && t.robot === i;
  };
  return state.robots.some(onButton) || state.boxes.some(onButton) || state.robots.some(onPlate);
}

/** A button counts as pressed when held, or when laser light reaches its receiver. */
export function isPressed(board: Board, state: State, id: string): boolean {
  if (id === 'c' && board.tiles.some((t) => t.kind === 'camera')) return !alarmed(board, state);
  if (isHeld(board, state, id)) return true;
  if (!board.tiles.some((t) => t.kind === 'receiver' && t.id === id)) return false;
  return laserBeams(board, state).some((b) => {
    const t = tileAt(board, b);
    return t.kind === 'receiver' && t.id === id;
  });
}

/** A door also stays open while something stands in it, so nothing gets crushed. */
export function isDoorOpen(board: Board, state: State, p: Pos): boolean {
  const t = tileAt(board, p);
  return t.kind === 'door' && (isPressed(board, state, t.id) || occupied(state, p));
}

const indexOf = (board: Board, p: Pos): number => p.y * board.width + p.x;

/**
 * Is this square at tunnel level right now? Tunnels always are, elevators while their button is
 * held. Robots only roll between squares on the same level.
 */
export function isBelow(board: Board, state: State, p: Pos): boolean {
  const t = tileAt(board, p);
  return t.kind === 'tunnel' || (t.kind === 'elevator' && isPressed(board, state, t.id));
}

const level = (board: Board, state: State, a: Pos, b: Pos): boolean => isBelow(board, state, a) === isBelow(board, state, b);

/** The kind of a tile as it is now: a smothered fire is floor and a broken floor is a pit. */
export function kindAt(board: Board, state: State, p: Pos): Tile['kind'] {
  const kind = tileAt(board, p).kind;
  if (state.frozen.includes(indexOf(board, p))) return kind === 'fire' ? 'floor' : 'ice';
  if (kind === 'hidden') return occupied(state, p) || lanternLight(board, state).some((q) => same(p, q)) ? 'floor' : 'pit';
  if (kind === 'fire' && state.doused.includes(indexOf(board, p))) return 'floor';
  if (kind === 'crack' && state.broken.includes(indexOf(board, p))) return 'pit';
  return kind;
}

/**
 * The squares that lanterns light: straight ahead of each, until a wall, a closed door or a box.
 * Like laser light, it sees only doors that are held open, not ones opened by light.
 */
export function lanternLight(board: Board, state: State): Pos[] {
  const lit: Pos[] = [];
  state.robots.forEach((robot) => {
    if (robot.module !== 'lantern' || robot.carried || robot.small || isBelow(board, state, robot)) return;
    for (let d = 1; ; d++) {
      const p = step(robot, robot.dir, d);
      const t = tileAt(board, p);
      if (t.kind === 'wall' || t.kind === 'void' || t.kind === 'emitter' || t.kind === 'receiver' || t.kind === 'camera' || t.kind === 'radar') break;
      if (t.kind === 'door' && !isHeld(board, state, t.id) && !occupied(state, p)) break;
      lit.push(p);
      if (boxAt(state, p) >= 0) break;
    }
  });
  return lit;
}

const CLOCKWISE: Record<Dir, Dir> = { up: 'right', right: 'down', down: 'left', left: 'up' };

/** Which way a camera looks right now. */
export function cameraDir(board: Board, state: State, dir: Dir): Dir {
  return board.cameraButton && isHeld(board, state, board.cameraButton) ? CLOCKWISE[dir] : dir;
}

/** How many squares ahead a camera sees. */
export const CAMERA_RANGE = 4;

/** A camera and how many squares ahead each of its three lanes is clear: left, middle, right. */
export interface CameraView extends Pos {
  dir: Dir;
  lanes: [number, number, number];
}

/**
 * How far each camera can see. Walls, closed doors and solid crates hide what is behind them, and
 * a crate against the lens blinds the camera.
 */
export function cameraViews(board: Board, state: State): CameraView[] {
  const hides = (p: Pos): boolean => {
    const t = tileAt(board, p);
    if (['wall', 'void', 'emitter', 'receiver', 'camera', 'radar', 'tunnel'].includes(t.kind)) return true;
    if (t.kind === 'door' && !isHeld(board, state, t.id) && !occupied(state, p)) return true;
    const box = boxAt(state, p);
    return box >= 0 && !state.boxes[box].glass;
  };
  return board.tiles.flatMap((tile, i) => {
    if (tile.kind !== 'camera') return [];
    const at = { x: i % board.width, y: Math.floor(i / board.width) };
    const dir = cameraDir(board, state, tile.dir);
    const blind = hides(step(at, dir));
    const lanes = [-1, 0, 1].map((offset) => {
      let clear = 0;
      while (!blind && clear < CAMERA_RANGE && !hides(step(step(at, dir, clear + 1), CLOCKWISE[dir], offset))) clear++;
      return clear;
    }) as CameraView['lanes'];
    return [{ ...at, dir, lanes }];
  });
}

/** The squares the cameras watch: a strip three wide, but only one next to the lens. */
export function cameraSight(board: Board, state: State): Pos[] {
  return cameraViews(board, state).flatMap((view) =>
    [0, -1, 1].flatMap((offset) => {
      const from = offset === 0 ? 1 : 2;
      const count = Math.max(0, view.lanes[offset + 1] - from + 1);
      return Array.from({ length: count }, (_, i) => step(step(view, view.dir, from + i), CLOCKWISE[view.dir], offset));
    }),
  );
}

/** Does any camera see a robot? Nobody is seen down in a tunnel. */
export function alarmed(board: Board, state: State): boolean {
  const sight = cameraSight(board, state);
  return state.robots.some((r) => !isBelow(board, state, r) && sight.some((p) => same(p, r)));
}

/** How many squares a radar reaches in every direction. */
export const RADAR_RANGE = 3;
/** The beam is this wide, and turns this much at a time, in degrees clockwise. */
export const RADAR_BEAM = 80;
export const RADAR_TURN = 10;
export const RADAR_STEPS = 360 / RADAR_TURN;
/** How long the beam stays before it turns on: 3.6 s for a full circle. */
export const RADAR_MS = 100;
/** The turns that an 's' in a solution, or one step of the solver, stands for: 30 degrees. */
export const RADAR_STRIDE = 30 / RADAR_TURN;

/** How long until the radars turn, or 0 on a level without any. The core has no clock: send 'sweep'. */
export const radarTime = (board: Board): number => (board.tiles.some((t) => t.kind === 'radar') ? RADAR_MS : 0);

/** Which way an offset lies from a radar, in degrees clockwise from straight up. */
const bearing = (dx: number, dy: number): number => ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;

export function radarPosts(board: Board): Pos[] {
  return board.tiles.flatMap((t, i) => (t.kind === 'radar' ? [{ x: i % board.width, y: Math.floor(i / board.width) }] : []));
}

/**
 * Is this square within reach of a radar, and under the beam as it is after `sweep` turns (or
 * wherever the beam is, when not given)? A square counts by where its middle lies.
 */
export function inRadar(board: Board, p: Pos, sweep?: number): boolean {
  return radarPosts(board).some((at) => {
    const [dx, dy] = [p.x - at.x, p.y - at.y];
    const reach = Math.max(Math.abs(dx), Math.abs(dy));
    if (reach === 0 || reach > RADAR_RANGE) return false;
    // A hair of slack, so that a middle right on the edge of the beam does not depend on rounding.
    return sweep === undefined || (bearing(dx, dy) - sweep * RADAR_TURN + 360 + 1e-6) % 360 < RADAR_BEAM;
  });
}

/**
 * The robots that the sweep catches moving: from, to or within what it watches. A small robot is
 * too little to show, and nobody shows down in a tunnel.
 */
function noticed(board: Board, before: State, after: State): number[] {
  if (!radarTime(board)) return [];
  return [0, 1].filter((i) => {
    const [from, to] = [before.robots[i], after.robots[i]];
    if (same(from, to) || !shows(board, after, to)) return false;
    return inRadar(board, from, after.sweep) || inRadar(board, to, after.sweep);
  });
}

const GROUND = new Set<Tile['kind']>([
  'floor', 'exit', 'button', 'socket', 'bench', 'fire', 'ice', 'crack', 'shrinker', 'teleport', 'sensor',
  'elevator', 'tunnel', 'belt',
]);

/** Can a robot of this size be on this tile, ignoring other robots and boxes? Fire lets it in. */
function walkable(board: Board, state: State, p: Pos, small = false): boolean {
  const kind = kindAt(board, state, p);
  if (kind === 'door') return isDoorOpen(board, state, p);
  if (kind === 'vent') return small;
  return GROUND.has(kind);
}

/** Like `walkable`, but for boxes and cells, which also fit in tubes, but not in elevators or tunnels. */
const passable = (board: Board, state: State, p: Pos): boolean => {
  const kind = kindAt(board, state, p);
  if (kind === 'elevator' || kind === 'tunnel') return false;
  return kind === 'tube' || walkable(board, state, p);
};

/** Free for a robot, and for a box or cell, respectively. A power cell never goes into fire. */
const free = (board: Board, state: State, p: Pos, small = false): boolean =>
  walkable(board, state, p, small) && !occupied(state, p);
const freeForBox = (board: Board, state: State, p: Pos, box: Box): boolean =>
  passable(board, state, p) && !occupied(state, p) && !(box.cell && kindAt(board, state, p) === 'fire');

function withRobot(state: State, i: number, robot: Robot): State {
  const robots: [Robot, Robot] = [state.robots[0], state.robots[1]];
  robots[i] = robot;
  return { ...state, robots };
}

function withBox(state: State, i: number, p: Pos): State {
  const boxes = state.boxes.slice();
  boxes[i] = { ...boxes[i], x: p.x, y: p.y };
  return { ...state, boxes };
}

/** A cracked floor falls in when something heavy leaves it. */
function leave(board: Board, state: State, p: Pos, small = false): State {
  if (small || kindAt(board, state, p) !== 'crack') return state;
  return { ...state, broken: [...state.broken, indexOf(board, p)].sort((a, b) => a - b) };
}

/** How long a cracked floor holds a full-sized robot that stands still on it. */
export const CRACK_MS = 1500;

/**
 * The robot that a cracked floor is about to give way under, if any. The core has no clock: whoever
 * shows the game calls `collapse` if the robot is still there after `CRACK_MS`.
 */
export function crackingRobot(board: Board, state: State): (Pos & { robot: number }) | null {
  if (state.lost) return null;
  const i = state.robots.findIndex((r) => !r.small && !r.carried && kindAt(board, state, r) === 'crack');
  return i < 0 ? null : { robot: i, x: state.robots[i].x, y: state.robots[i].y };
}

/** The floor gives way under the robot that stayed too long. */
export function collapse(board: Board, state: State): State {
  const at = crackingRobot(board, state);
  if (!at) return state;
  const broken = [...state.broken, indexOf(board, at)].sort((a, b) => a - b);
  return { ...state, broken, lost: 'fall' };
}

/** The other end of a teleport, if there is room there. */
function teleportFrom(board: Board, state: State, p: Pos): Pos | null {
  if (kindAt(board, state, p) !== 'teleport') return null;
  const i = board.tiles.findIndex((t, n) => t.kind === 'teleport' && n !== indexOf(board, p));
  const other = { x: i % board.width, y: Math.floor(i / board.width) };
  return occupied(state, other) ? null : other;
}

/** A box or cell has just arrived on its tile: fire takes a crate (and goes out), ending its journey. */
function land(board: Board, state: State, i: number): { state: State; stopped: boolean } {
  const at = state.boxes[i];
  if (kindAt(board, state, at) !== 'fire') return { state, stopped: false };
  const doused = [...state.doused, indexOf(board, at)].sort((a, b) => a - b);
  return { state: { ...state, boxes: state.boxes.filter((_, n) => n !== i), doused }, stopped: true };
}

/**
 * The pad that "Använd" would send something from: the one the robot stands on, or else one right
 * in front of it with something on it.
 */
function padFor(board: Board, state: State, i: number): Pos | null {
  const robot = state.robots[i];
  if (kindAt(board, state, robot) === 'teleport') return robot;
  const at = step(robot, robot.dir);
  return kindAt(board, state, at) === 'teleport' && occupied(state, at) ? at : null;
}

/** Send what is on the pad to the other one, if that is free. A rider goes with its carrier. */
function teleport(board: Board, state: State, from: Pos): State {
  const to = teleportFrom(board, state, from);
  if (!to) return state;
  const box = boxAt(state, from);
  if (box >= 0) return withBox(state, box, to);
  let next = state;
  state.robots.forEach((r, i) => {
    if (same(r, from)) next = withRobot(next, i, { ...r, ...to });
  });
  return next;
}

/**
 * Send a box that has room in front of it one tile, and on for as long as it is on ice, or until
 * something is in the way if a piston punched it. A `followed` box has a robot coming right behind it,
 * so a cracked floor where it started does not get the chance to fall in between them.
 */
function sendBox(board: Board, state: State, i: number, dir: Dir, punched: boolean, followed = false): State {
  let next = state;
  for (let first = true; ; first = false) {
    const from = next.boxes[i];
    const to = step(from, dir);
    if (!freeForBox(board, next, to, from)) return next;
    const behind = first && followed ? next : leave(board, next, from);
    const landed = land(board, withBox(behind, i, to), i);
    next = landed.state;
    // Checked tile by tile: a box leaving a button can close a door further ahead.
    if (landed.stopped || !(punched || kindAt(board, next, to) === 'ice')) return next;
  }
}

/** Walk onto a free tile, then slide, burn or change size, as the floor has it. */
function walk(board: Board, state: State, i: number, dir: Dir): State {
  let next = state;
  for (;;) {
    const robot = next.robots[i];
    const to = step(robot, dir);
    next = withRobot(leave(board, next, robot, robot.small), i, { ...robot, ...to, dir });
    const kind = kindAt(board, next, to);
    if (kind === 'fire') return { ...next, lost: 'fire' };
    if (kind === 'shrinker') return withRobot(next, i, { ...next.robots[i], small: !robot.small });
    const on = step(to, dir);
    if (kind !== 'ice' || !free(board, next, on, robot.small) || !level(board, next, to, on)) return next;
  }
}

/** Walk one tile, pushing a single box if there is room behind it. A blocked robot only turns. */
function move(board: Board, state: State, i: number, dir: Dir): State {
  const robot = state.robots[i];
  if (robot.carried) return state;
  const target = step(robot, dir);
  const turned = robot.dir === dir ? state : withRobot(state, i, { ...robot, dir });
  if (!walkable(board, state, target, robot.small) || !level(board, state, robot, target) || robotAt(state, target) >= 0) return turned;

  const box = boxAt(state, target);
  let next = turned;
  if (box >= 0) {
    if (robot.small || !freeForBox(board, state, step(target, dir), state.boxes[box])) return turned;
    next = sendBox(board, next, box, dir, false, true);
  }
  next = walk(board, next, i, dir);
  const rider = next.robots[1 - i];
  if (rider.carried) next = withRobot(next, 1 - i, { ...rider, x: next.robots[i].x, y: next.robots[i].y });
  return next;
}

/** A new direction only turns the robot, so that one can face something without driving at it. */
function steer(board: Board, state: State, i: number, dir: Dir): State {
  const robot = state.robots[i];
  if (robot.carried || robot.dir === dir) return move(board, state, i, dir);
  return withRobot(state, i, { ...robot, dir });
}

/**
 * The box the magnet would grab: the first one in a straight line in front of the robot.
 * The beam crosses pits but is stopped by walls, closed doors and robots.
 */
export function magnetTarget(board: Board, state: State, i: number): { box: number; distance: number } | null {
  const robot = state.robots[i];
  if (robot.module !== 'magnet' || robot.carried || isBelow(board, state, robot)) return null;
  for (let d = 1; ; d++) {
    const p = step(robot, robot.dir, d);
    const box = boxAt(state, p);
    if (box >= 0) return { box, distance: d };
    if (robotAt(state, p) >= 0) return null;
    if (!['pit', 'hurdle', 'vent'].includes(kindAt(board, state, p)) && !passable(board, state, p)) return null;
  }
}

/** Pull the targeted box one tile. If it is already adjacent, the robot backs away and drags it along. */
function pull(board: Board, state: State, i: number): State {
  const target = magnetTarget(board, state, i);
  if (!target) return state;
  const robot = state.robots[i];
  const box = state.boxes[target.box];

  if (target.distance === 1) {
    const back = step(robot, robot.dir, -1);
    if (!free(board, state, back) || !level(board, state, robot, back)) return state;
    // The box takes the robot's place, so a cracked floor there still holds.
    const next = withBox(leave(board, withRobot(state, i, { ...robot, ...back }), box), target.box, robot);
    return kindAt(board, next, back) === 'fire' ? { ...next, lost: 'fire' } : next;
  }
  const closer = step(box, robot.dir, -1);
  if (!freeForBox(board, state, closer, box)) return state;
  return land(board, withBox(leave(board, state, box), target.box, closer), target.box).state;
}

/** Launch the box directly in front. It slides until the next tile is not free. */
function punch(board: Board, state: State, i: number): State {
  const robot = state.robots[i];
  const box = boxAt(state, step(robot, robot.dir));
  return box < 0 ? state : sendBox(board, state, box, robot.dir, true);
}

/** Pick up the colleague in front, or put it down there. A low barrier in between is no obstacle. */
function lift(board: Board, state: State, i: number): State {
  const robot = state.robots[i];
  const other = state.robots[1 - i];
  let at = step(robot, robot.dir);
  if (tileAt(board, at).kind === 'hurdle') at = step(at, robot.dir);

  if (other.carried) {
    if (!free(board, state, at, other.small) || kindAt(board, state, at) === 'fire' || isBelow(board, state, at)) return state;
    return withRobot(state, 1 - i, { ...other, ...at, carried: false });
  }
  if (!same(other, at) || isBelow(board, state, at)) return state;
  return withRobot(leave(board, state, other, other.small), 1 - i, { ...other, x: robot.x, y: robot.y, carried: true });
}

const benchAt = (state: State, p: Pos): number => state.benches.findIndex((b) => same(b, p));

/** Trade modules with the bench the robot stands on. */
function swap(state: State, i: number, bench: number): State {
  const robot = state.robots[i];
  const offered = state.benches[bench].module;
  if (offered === robot.module) return state;
  const benches = state.benches.slice();
  benches[bench] = { ...benches[bench], module: robot.module };
  return { ...withRobot(state, i, { ...robot, module: offered }), benches };
}

/** Is there anything for this robot's "Använd" button to do, here and now? */
export function canUse(board: Board, state: State, i: number): boolean {
  const robot = state.robots[i];
  if (robot.carried || isBelow(board, state, robot)) return false;
  // A teleport takes anyone, also a small robot.
  if (padFor(board, state, i)) return true;
  if (robot.small) return false;
  // The lantern is always on.
  return (robot.module !== 'none' && robot.module !== 'lantern') || benchAt(state, robot) >= 0 || mirrorAhead(state, i) >= 0;
}

/** The mirror right in front of a robot, which "Använd" turns. */
function mirrorAhead(state: State, i: number): number {
  const at = step(state.robots[i], state.robots[i].dir);
  return state.boxes.findIndex((b) => b.mirror && same(b, at));
}

function turnMirror(state: State, box: number): State {
  const boxes = state.boxes.slice();
  boxes[box] = { ...boxes[box], mirror: boxes[box].mirror === '/' ? '\\' : '/' };
  return { ...state, boxes };
}

/** How many squares ahead the ice beam reaches. */
export const ICE_RANGE = 3;

const FREEZABLE = new Set<Tile['kind']>(['floor', 'pit', 'crack', 'fire', 'hidden']);

/** Freeze the floor, and any gaps in it, straight ahead. Frozen pits are bridges. */
function freeze(board: Board, state: State, i: number): State {
  const robot = state.robots[i];
  const frozen = state.frozen.slice();
  for (let d = 1; d <= ICE_RANGE; d++) {
    const p = step(robot, robot.dir, d);
    if (occupied(state, p) || !FREEZABLE.has(tileAt(board, p).kind)) break;
    const n = indexOf(board, p);
    if (!frozen.includes(n)) frozen.push(n);
  }
  return frozen.length === state.frozen.length ? state : { ...state, frozen: frozen.sort((a, b) => a - b) };
}

function use(board: Board, state: State, i: number): State {
  const robot = state.robots[i];
  // Nothing works underground.
  if (robot.carried || isBelow(board, state, robot)) return state;
  const pad = padFor(board, state, i);
  if (pad) return teleport(board, state, pad);
  if (robot.small) return state;
  // Carrying comes before swapping, so nobody can leave the lift with a colleague on its back.
  if (state.robots[1 - i].carried) return lift(board, state, i);
  const bench = benchAt(state, robot);
  if (bench >= 0) return swap(state, i, bench);
  const mirror = mirrorAhead(state, i);
  if (mirror >= 0) return turnMirror(state, mirror);

  switch (robot.module) {
    case 'magnet':
      return pull(board, state, i);
    case 'piston':
      return punch(board, state, i);
    case 'lift':
      return lift(board, state, i);
    case 'ice':
      return freeze(board, state, i);
    case 'lantern':
    case 'none':
      return state;
  }
}

/** One square of light. `half` is for a mirror square, lit from its middle towards one side only. */
export type Beam = Pos & { horizontal: boolean; half?: Dir };

const BOUNCE: Record<'/' | '\\', Record<Dir, Dir>> = {
  '/': { right: 'up', left: 'down', up: 'right', down: 'left' },
  '\\': { right: 'down', left: 'up', up: 'left', down: 'right' },
};
const BACK: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const flat = (dir: Dir): boolean => dir === 'left' || dir === 'right';

/** The light from every emitter that `on` picks out. A receiver is included as the last square. */
function trace(board: Board, state: State, on: (blinking: boolean) => boolean): Beam[] {
  const beams: Beam[] = [];
  board.tiles.forEach((tile, i) => {
    if (tile.kind !== 'emitter' || !on(tile.blinking)) return;
    let dir = tile.dir;
    let p = step({ x: i % board.width, y: Math.floor(i / board.width) }, dir);
    // Mirrors can send light round in a ring.
    const seen = new Set<string>();
    for (;;) {
      const raw = tileAt(board, p);
      const box = boxAt(state, p);
      if (raw.kind === 'wall' || raw.kind === 'void' || raw.kind === 'emitter' || raw.kind === 'camera' || raw.kind === 'radar' || raw.kind === 'tunnel') return;
      if (raw.kind === 'receiver') {
        beams.push({ ...p, horizontal: flat(dir) });
        return;
      }
      if (raw.kind === 'door' && !isHeld(board, state, raw.id) && !occupied(state, p)) return;
      const mirror = box >= 0 ? state.boxes[box].mirror : undefined;
      if (mirror) {
        const key = `${p.x},${p.y},${dir}`;
        if (seen.has(key)) return;
        seen.add(key);
        const out = BOUNCE[mirror][dir];
        beams.push({ ...p, horizontal: flat(dir), half: BACK[dir] }, { ...p, horizontal: flat(out), half: out });
        dir = out;
      } else {
        if (box >= 0 && !state.boxes[box].glass) return;
        beams.push({ ...p, horizontal: flat(dir) });
      }
      p = step(p, dir);
    }
  });
  return beams;
}

/** The tiles that laser light reaches right now. */
export function laserBeams(board: Board, state: State): Beam[] {
  const plate = state.robots.some((r, i) => {
    const t = tileAt(board, r);
    return t.kind === 'sensor' && t.robot === i;
  });
  return trace(board, state, (blinking) => (blinking ? state.lit : plate));
}

/** How long a blinking laser is off and on, and how long it warns before it lights up. */
export const BLINK_OFF_MS = 2000;
export const BLINK_ON_MS = 2000;
export const BLINK_WARN_MS = 700;

/**
 * How long the blinking lasers stay as they are, or 0 on a level without any. As with cracked
 * floors, the core has no clock: whoever shows the game sends 'wait' when the time is up.
 */
export function blinkTime(board: Board, state: State): number {
  if (!board.tiles.some((t) => t.kind === 'emitter' && t.blinking)) return 0;
  return state.lit ? BLINK_ON_MS : BLINK_OFF_MS;
}

/** How often a running belt moves things along. */
export const BELT_MS = 700;

export function beltsRun(board: Board, state: State): boolean {
  return !board.beltButton || isPressed(board, state, board.beltButton);
}

/** The time between two ticks, or 0 when there are no belts running. */
export function beltTime(board: Board, state: State): number {
  return board.tiles.some((t) => t.kind === 'belt') && beltsRun(board, state) ? BELT_MS : 0;
}

/**
 * Move everything on the belts one square, if the next one is free. Things queuing up behind each
 * other all move. Returns the same object when nothing could.
 */
function tick(board: Board, state: State): State {
  if (!beltTime(board, state)) return state;
  const beltUnder = (p: Pos) => {
    const t = tileAt(board, p);
    return t.kind === 'belt' ? t.dir : null;
  };
  // Who is on a belt is settled before anything moves, so nothing is moved twice.
  const waiting: { robot?: number; box?: number; from: Pos }[] = [
    ...state.robots.flatMap((r, i) => (!r.carried && beltUnder(r) ? [{ robot: i, from: { x: r.x, y: r.y } }] : [])),
    ...state.boxes.flatMap((b, i) => (beltUnder(b) ? [{ box: i, from: { x: b.x, y: b.y } }] : [])),
  ];
  let next = state;
  for (let moved = true; moved && !next.lost; ) {
    moved = false;
    for (let n = 0; n < waiting.length && !next.lost; n++) {
      const { robot, box, from } = waiting[n];
      const dir = beltUnder(from)!;
      const to = step(from, dir);
      if (robot !== undefined) {
        const r = next.robots[robot];
        if (!free(board, next, to, r.small) || !level(board, next, from, to)) continue;
        next = walk(board, next, robot, dir);
        next = withRobot(next, robot, { ...next.robots[robot], dir: r.dir });
        const rider = next.robots[1 - robot];
        if (rider.carried) next = withRobot(next, 1 - robot, { ...rider, x: next.robots[robot].x, y: next.robots[robot].y });
      } else {
        const at = next.boxes[box!];
        if (!freeForBox(board, next, to, at)) continue;
        const count = next.boxes.length;
        next = sendBox(board, next, box!, dir, false);
        // A crate that burnt up shifts the ones after it.
        if (next.boxes.length < count) for (const w of waiting) if (w.box !== undefined && w.box > box!) w.box--;
      }
      waiting.splice(n--, 1);
      moved = true;
    }
  }
  return next;
}

/** A robot that laser light falls on is destroyed. */
function burn(board: Board, state: State): State {
  // Light passes over a lowered elevator without reaching whoever is down there.
  const hit = laserBeams(board, state).some((p) => state.robots.some((r) => same(r, p) && !isBelow(board, state, r)));
  return hit ? { ...state, lost: 'laser' } : state;
}

/** The robots that have just been destroyed, for whoever shows it happening. */
export function destroyed(board: Board, state: State): number[] {
  if (!state.lost) return [];
  if (state.lost === 'radar') return state.caught ?? [];
  const beams = state.lost === 'laser' ? laserBeams(board, state) : [];
  const hit = (r: Robot): boolean => {
    if (state.lost === 'fire') return kindAt(board, state, r) === 'fire';
    if (state.lost === 'fall') return kindAt(board, state, r) === 'pit';
    return !isBelow(board, state, r) && beams.some((p) => same(r, p));
  };
  return [0, 1].filter((i) => hit(state.robots[i]));
}

/** A radar notices no robot that is carried, too little to show, or down in a tunnel. */
const shows = (board: Board, state: State, r: Robot): boolean => !r.carried && !r.small && !isBelow(board, state, r);

/** The robots that the beam has just reached standing still: heard of, but not seen. */
export function radarEchoes(board: Board, before: State, after: State): number[] {
  if (!radarTime(board) || after.lost) return [];
  return [0, 1].filter((i) => {
    const r = after.robots[i];
    return before.sweep !== after.sweep && same(before.robots[i], r) && shows(board, after, r) &&
      inRadar(board, r, after.sweep) && !inRadar(board, r, before.sweep);
  });
}

/** Turns the beams, and catches a robot that is still rolling when one comes over it. */
function turnRadars(board: Board, state: State, turns: number, rolling: number[]): State {
  const turned = { ...state, sweep: (state.sweep + turns) % RADAR_STEPS };
  const caught = rolling.filter((i) => shows(board, turned, turned.robots[i]) && inRadar(board, turned.robots[i], turned.sweep));
  return caught.length ? { ...turned, lost: 'radar', caught } : turned;
}

/** Returns the same object when nothing at all happened. */
export function apply(board: Board, state: State, robot: number, command: Command): State {
  if (state.lost) return state;
  if (command.type === 'wait') return blinkTime(board, state) ? burn(board, { ...state, lit: !state.lit }) : state;
  if (command.type === 'sweep') return radarTime(board) ? turnRadars(board, state, command.turns ?? 1, command.rolling ?? []) : state;
  const next =
    command.type === 'tick' ? tick(board, state)
    : command.type === 'move' ? move(board, state, robot, command.dir)
    : command.type === 'steer' ? steer(board, state, robot, command.dir)
    : use(board, state, robot);
  if (next === state || next.lost) return next;
  const burnt = burn(board, next);
  const caught = burnt.lost ? [] : noticed(board, state, burnt);
  return caught.length ? { ...burnt, lost: 'radar', caught } : burnt;
}

/** The exit opens once every socket holds a power cell. Levels without sockets are always open. */
export function isExitOpen(board: Board, state: State): boolean {
  const cells = state.boxes.filter((b) => b.cell && tileAt(board, b).kind === 'socket');
  return cells.length === board.tiles.filter((t) => t.kind === 'socket').length;
}

export function isSolved(board: Board, state: State): boolean {
  return !state.lost && isExitOpen(board, state) && state.robots.every((r, i) => {
    const t = tileAt(board, r);
    return !r.carried && t.kind === 'exit' && t.robot === i;
  });
}
