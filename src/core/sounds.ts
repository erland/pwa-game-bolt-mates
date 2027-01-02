import { alarmed, beltsRun, isBelow, isDoorOpen, isExitOpen, isSolved, kindAt, laserBeams, tileAt, radarEchoes } from './rules';
import type { Board, Command, Pos, State } from './types';

/** Every sound the game can make. Each has a file of the same name in tvos/BoltMates/Sound. */
export const SOUNDS = [
  'kor', 'knuff', 'magnet', 'kolv', 'lyft', 'byte', 'dorr', 'hiss-ner', 'hiss-upp', 'spegel', 'band', 'lykta', 'frys', 'uttag', 'utgang', 'klar', 'teleport', 'krymp',
  'larm', 'radar', 'eko', 'sedd', 'laser', 'spricka', 'ras', 'dod-eld', 'dod-laser', 'dod-fall',
] as const;
export type Sound = (typeof SOUNDS)[number];

const DEATHS = { fire: 'dod-eld', laser: 'dod-laser', fall: 'dod-fall', radar: 'dod-laser' } as const;

const moved = (a: Pos, b: Pos): boolean => a.x !== b.x || a.y !== b.y;

/**
 * What is heard when the game goes from one state to the next. `command` is what the robot did,
 * or null when the floor gave way by itself. 'spricka' is a countdown and is started by whoever
 * runs the clock.
 */
export function soundsFor(board: Board, before: State, after: State, robot = 0, command: Command | null = null): Sound[] {
  if (before === after) return [];
  const heard = new Set<Sound>();
  const was = new Map(before.boxes.map((b) => [b.id, b]));
  const boxesMoved = after.boxes.length !== before.boxes.length || after.boxes.some((b) => moved(b, was.get(b.id)!));
  const robotsMoved = after.robots.filter((r, i) => !r.carried && moved(r, before.robots[i]));

  if (command?.type === 'move' || command?.type === 'steer') {
    if (robotsMoved.length) heard.add('kor');
    if (boxesMoved) heard.add('knuff');
  } else if (command?.type === 'action') {
    const module = before.robots[robot].module;
    if (after.boxes.some((b) => b.mirror !== was.get(b.id)?.mirror) && !boxesMoved) heard.add('spegel');
    else if (after.frozen.length > before.frozen.length) heard.add('frys');
    else if (after.robots[robot].module !== module) heard.add('byte');
    else if (module === 'magnet' && boxesMoved) heard.add('magnet');
    else if (module === 'piston' && boxesMoved) heard.add('kolv');
  }
  if (after.robots.some((r, i) => r.carried !== before.robots[i].carried)) heard.add('lyft');
  if (board.tiles.some((t) => t.kind === 'belt') && !beltsRun(board, before) && beltsRun(board, after)) heard.add('band');
  // Hidden floor coming into the light.
  if (board.tiles.some((t, i) => {
    const p = { x: i % board.width, y: Math.floor(i / board.width) };
    return t.kind === 'hidden' && kindAt(board, before, p) === 'pit' && kindAt(board, after, p) !== 'pit';
  })) heard.add('lykta');
  if (after.robots.some((r, i) => r.small !== before.robots[i].small)) heard.add('krymp');

  // Coming out of a teleport pad somewhere else than next door.
  const jumped = (from: Pos, to: Pos) => tileAt(board, to).kind === 'teleport' && Math.abs(to.x - from.x) + Math.abs(to.y - from.y) > 1;
  if (
    after.robots.some((r, i) => jumped(before.robots[i], r)) ||
    after.boxes.some((b) => jumped(was.get(b.id)!, b))
  ) heard.add('teleport');

  board.tiles.forEach((tile, i) => {
    const p = { x: i % board.width, y: Math.floor(i / board.width) };
    if (tile.kind === 'door' && isDoorOpen(board, before, p) !== isDoorOpen(board, after, p)) heard.add('dorr');
    if (tile.kind === 'elevator' && isBelow(board, before, p) !== isBelow(board, after, p)) {
      heard.add(isBelow(board, after, p) ? 'hiss-ner' : 'hiss-upp');
    }
  });
  const seated = (state: State) => state.boxes.filter((b) => b.cell && kindAt(board, state, b) === 'socket').length;
  if (seated(after) > seated(before)) heard.add('uttag');
  if (!isExitOpen(board, before) && isExitOpen(board, after)) heard.add('utgang');
  if (!laserBeams(board, before).length && laserBeams(board, after).length) heard.add('laser');

  if (!alarmed(board, before) && alarmed(board, after)) heard.add('larm');

  // A ping each time the sweep comes round, and its own alarm when it has caught someone.
  if (command?.type === 'sweep' && after.sweep < before.sweep) heard.add('radar');
  if (radarEchoes(board, before, after).length) heard.add('eko');
  if (after.lost === 'radar') heard.add('sedd');

  if (after.lost) heard.add(DEATHS[after.lost]);
  else if (after.broken.length > before.broken.length) heard.add('ras');
  if (isSolved(board, after)) heard.add('klar');
  return [...heard];
}
