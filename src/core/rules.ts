import type { Board, Command, Dir, Pos, Robot, State, Tile } from './types';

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

export function isPressed(board: Board, state: State, id: string): boolean {
  const onButton = (p: Pos) => {
    const t = tileAt(board, p);
    return t.kind === 'button' && t.id === id;
  };
  return state.robots.some(onButton) || state.boxes.some(onButton);
}

/** A door also stays open while something stands in it, so nothing gets crushed. */
export function isDoorOpen(board: Board, state: State, p: Pos): boolean {
  const t = tileAt(board, p);
  return t.kind === 'door' && (isPressed(board, state, t.id) || occupied(state, p));
}

/** Can a robot or box be on this tile, ignoring other robots and boxes? */
function walkable(board: Board, state: State, p: Pos): boolean {
  const t = tileAt(board, p);
  if (t.kind === 'door') return isDoorOpen(board, state, p);
  return t.kind === 'floor' || t.kind === 'exit' || t.kind === 'button' || t.kind === 'socket' || t.kind === 'bench';
}

/** Like `walkable`, but for boxes and cells, which also fit in tubes. */
const passable = (board: Board, state: State, p: Pos): boolean =>
  tileAt(board, p).kind === 'tube' || walkable(board, state, p);

/** Free for a robot, and for a box or cell, respectively. */
const free = (board: Board, state: State, p: Pos): boolean => walkable(board, state, p) && !occupied(state, p);
const freeForBox = (board: Board, state: State, p: Pos): boolean => passable(board, state, p) && !occupied(state, p);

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

/** Walk one tile, pushing a single box if there is room behind it. A blocked robot only turns. */
function move(board: Board, state: State, i: number, dir: Dir): State {
  const robot = state.robots[i];
  if (robot.carried) return state;
  const target = step(robot, dir);
  const turned = robot.dir === dir ? state : withRobot(state, i, { ...robot, dir });
  if (!walkable(board, state, target) || robotAt(state, target) >= 0) return turned;

  const box = boxAt(state, target);
  let next = turned;
  if (box >= 0) {
    const beyond = step(target, dir);
    if (!freeForBox(board, state, beyond)) return turned;
    next = withBox(next, box, beyond);
  }
  const rider = state.robots[1 - i];
  if (rider.carried) next = withRobot(next, 1 - i, { ...rider, ...target });
  return withRobot(next, i, { ...robot, ...target, dir });
}

/**
 * The box the magnet would grab: the first one in a straight line in front of the robot.
 * The beam crosses pits but is stopped by walls, closed doors and robots.
 */
export function magnetTarget(board: Board, state: State, i: number): { box: number; distance: number } | null {
  const robot = state.robots[i];
  if (robot.module !== 'magnet' || robot.carried) return null;
  for (let d = 1; ; d++) {
    const p = step(robot, robot.dir, d);
    const box = boxAt(state, p);
    if (box >= 0) return { box, distance: d };
    if (robotAt(state, p) >= 0) return null;
    const kind = tileAt(board, p).kind;
    if (kind !== 'pit' && kind !== 'hurdle' && !passable(board, state, p)) return null;
  }
}

/** Pull the targeted box one tile. If it is already adjacent, the robot backs away and drags it along. */
function pull(board: Board, state: State, i: number): State {
  const target = magnetTarget(board, state, i);
  if (!target) return state;
  const robot = state.robots[i];
  const boxPos = state.boxes[target.box];

  if (target.distance === 1) {
    const back = step(robot, robot.dir, -1);
    if (!free(board, state, back)) return state;
    return withBox(withRobot(state, i, { ...robot, ...back }), target.box, { x: robot.x, y: robot.y });
  }
  const closer = step(boxPos, robot.dir, -1);
  if (!freeForBox(board, state, closer)) return state;
  return withBox(state, target.box, closer);
}

/** Launch the box directly in front. It slides until the next tile is not free. */
function punch(board: Board, state: State, i: number): State {
  const robot = state.robots[i];
  let at = step(robot, robot.dir);
  const box = boxAt(state, at);
  if (box < 0) return state;
  let next = state;
  // Checked tile by tile: a box leaving a button can close a door further ahead.
  while (freeForBox(board, next, step(at, robot.dir))) {
    at = step(at, robot.dir);
    next = withBox(next, box, at);
  }
  return next;
}

/** Pick up the colleague in front, or put it down there. A low barrier in between is no obstacle. */
function lift(board: Board, state: State, i: number): State {
  const robot = state.robots[i];
  const other = state.robots[1 - i];
  let at = step(robot, robot.dir);
  if (tileAt(board, at).kind === 'hurdle') at = step(at, robot.dir);

  if (other.carried) {
    if (!free(board, state, at)) return state;
    return withRobot(state, 1 - i, { ...other, ...at, carried: false });
  }
  if (!same(other, at)) return state;
  return withRobot(state, 1 - i, { ...other, x: robot.x, y: robot.y, carried: true });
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
export function canUse(state: State, i: number): boolean {
  const robot = state.robots[i];
  return !robot.carried && (robot.module !== 'none' || benchAt(state, robot) >= 0);
}

function use(board: Board, state: State, i: number): State {
  const robot = state.robots[i];
  if (robot.carried) return state;
  // Carrying comes before swapping, so nobody can leave the lift with a colleague on its back.
  if (state.robots[1 - i].carried) return lift(board, state, i);
  const bench = benchAt(state, robot);
  if (bench >= 0) return swap(state, i, bench);

  switch (robot.module) {
    case 'magnet':
      return pull(board, state, i);
    case 'piston':
      return punch(board, state, i);
    case 'lift':
      return lift(board, state, i);
    case 'none':
      return state;
  }
}

/** Returns the same object when nothing at all happened. */
export function apply(board: Board, state: State, robot: number, command: Command): State {
  return command.type === 'move' ? move(board, state, robot, command.dir) : use(board, state, robot);
}

/** True if anything moved. Just turning around is not worth an undo step. */
export function hasProgressed(a: State, b: State): boolean {
  return (
    a.robots.some((r, i) => !same(r, b.robots[i]) || r.module !== b.robots[i].module || r.carried !== b.robots[i].carried) ||
    a.boxes.some((p, i) => !same(p, b.boxes[i]))
  );
}

/** The exit opens once every socket holds a power cell. Levels without sockets are always open. */
export function isExitOpen(board: Board, state: State): boolean {
  const cells = state.boxes.filter((b) => b.cell && tileAt(board, b).kind === 'socket');
  return cells.length === board.tiles.filter((t) => t.kind === 'socket').length;
}

export function isSolved(board: Board, state: State): boolean {
  return isExitOpen(board, state) && state.robots.every((r) => !r.carried && tileAt(board, r).kind === 'exit');
}
