/**
 * The game core as seen by the tvOS app, which runs it in JavaScriptCore. Every function returns
 * JSON so that Swift only has to decode and draw: all rules stay on this side.
 *
 * Built to tvos/BoltMates/Resources/core.js with `npm run build:core`.
 */
import { alarmed, radarPosts, radarSight, radarTime, RADAR_STEPS, cameraDir, cameraSight, beltsRun, beltTime, BLINK_WARN_MS, blinkTime, CRACK_MS, crackingRobot, destroyed, isBelow, isDoorOpen, isExitOpen, isPressed, kindAt, laserBeams, lanternLight, magnetTarget, tileAt } from '../core/rules';
import { Session } from '../core/session';
import { howToPlay, Tutor, type Device } from '../core/tutorial';
import type { Dir } from '../core/types';
import { LEVELS } from '../levels';

let index = 0;
const tutor = new Tutor();
let session = new Session(LEVELS[0], tutor);

function view(): string {
  const { board, state } = session;
  return JSON.stringify({
    index,
    name: board.name,
    hint: board.hint,
    width: board.width,
    height: board.height,
    tiles: board.tiles.map((tile, i) => {
      const p = { x: i % board.width, y: Math.floor(i / board.width) };
      const kind = kindAt(board, state, p);
      const frozen = state.frozen.includes(i);
      if (tile.kind === 'hidden' && !frozen) return { kind: tile.kind, active: kind === 'floor' };
      // Ice over what used to be a gap is a bridge.
      if (kind === 'ice') return { kind, frozen, bridge: tile.kind === 'pit' || tile.kind === 'hidden' || state.broken.includes(i) };
      if (tile.kind === 'belt') return { kind: tile.kind, dir: tile.dir, active: beltsRun(board, state) };
      if (tile.kind === 'receiver') {
        return { kind: tile.kind, id: tile.id, active: laserBeams(board, state).some((b) => b.x === p.x && b.y === p.y) };
      }
      if (tile.kind === 'button') return { ...tile, active: isPressed(board, state, tile.id) };
      if (tile.kind === 'elevator') return { ...tile, active: isBelow(board, state, p) };
      if (tile.kind === 'door') return { ...tile, active: isDoorOpen(board, state, p) };
      if (tile.kind === 'bench') return { kind: tile.kind, module: state.benches.find((b) => b.x === p.x && b.y === p.y)?.module };
      if (tile.kind === 'exit') return { ...tile, active: isExitOpen(board, state) };
      if (tile.kind === 'emitter') return { kind: tile.kind, dir: tile.dir, blinking: tile.blinking };
      if (tile.kind === 'camera') return { kind: tile.kind, dir: cameraDir(board, state, tile.dir), active: alarmed(board, state) };
      if (tile.kind === 'sensor') return { kind: tile.kind, robot: tile.robot };
      // A smothered fire is floor and a broken floor is a pit.
      return { kind };
    }),
    robots: state.robots.map((robot, i) => {
      const target = magnetTarget(board, state, i);
      return { ...robot, below: isBelow(board, state, robot), magnetDistance: target?.distance ?? null };
    }),
    boxes: state.boxes,
    beams: laserBeams(board, state).filter((b) => tileAt(board, b).kind !== 'receiver'),
    light: lanternLight(board, state),
    sight: cameraSight(board, state),
    alarm: alarmed(board, state),
    radars: radarPosts(board),
    swept: radarSight(board, state.sweep),
    sweepsNext: radarSight(board, (state.sweep + 3) % RADAR_STEPS),
    sweep: state.sweep,
    radarTime: radarTime(board) / 1000,
    beltTime: beltTime(board, state) / 1000,
    lit: state.lit,
    blinkTime: blinkTime(board, state) / 1000,
    blinkWarn: BLINK_WARN_MS / 1000,
    lost: state.lost,
    destroyed: destroyed(board, state),
    cracking: crackingRobot(board, state),
    crackTime: CRACK_MS / 1000,
    solved: session.solved,
    sounds: session.sounds,
  });
}

/** The tip to show, and the tips seen so far so that the app can store them. */
export function tip(active: number, coop: boolean, device: Device): string {
  const robots = coop ? [0, 1] : [active];
  return JSON.stringify({ text: tutor.tip(session.board, session.state, robots, coop, device), seen: tutor.list });
}

/** The stored tips, as a comma separated list; an empty one shows them all again. */
export function loadTips(seen: string): string {
  tutor.load(seen.split(',').filter(Boolean));
  return view();
}

export function switched(): string {
  tutor.switched();
  return view();
}

export function help(device: Device): string {
  return JSON.stringify(howToPlay(device));
}

export function levels(): string {
  return JSON.stringify(LEVELS.map(({ name }) => name));
}

export function load(level: number): string {
  index = Math.max(0, Math.min(Math.trunc(level) || 0, LEVELS.length - 1));
  session = new Session(LEVELS[index], tutor);
  return view();
}

export function command(robot: number, input: Dir | 'action'): string {
  session.command(robot, input === 'action' ? { type: 'action' } : { type: 'move', dir: input });
  return view();
}

/** A press of a direction: turns first, unlike `command`, which the solutions in the tests use. */
export function steer(robot: number, dir: Dir): string {
  session.command(robot, { type: 'steer', dir });
  return view();
}

/** Called when the blinking lasers have been off, or on, for long enough. */
export function blink(): string {
  session.command(0, { type: 'wait' });
  return view();
}

/** Called each time the radar beams are due to turn on. The tests turn them further at once. */
export function sweep(turns = 1): string {
  session.command(0, { type: 'sweep', turns });
  return view();
}

/** Called each time the running belts should move a step. */
export function tick(): string {
  session.command(0, { type: 'tick' });
  return view();
}

/** Called when a robot has stood on a cracked floor for too long. */
export function collapse(): string {
  session.collapse();
  return view();
}

export function restart(): string {
  session.restart();
  return view();
}
