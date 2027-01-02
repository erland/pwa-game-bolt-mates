import type { Bench, Board, Box, LevelData, Pos, State, Tile } from './types';

/**
 * Level legend:
 *   ' ' void    '#' wall    '.' floor    '~' pit
 *   '5' '6' exit for robot 1 or 2, one of each
 *   '1' '2' robot start    '$' box
 *   '%' power cell   '+' socket for a power cell
 *   '=' tube: boxes and cells pass through, robots do not fit
 *   '^' low barrier: only the lift reaches across   '&' workbench
 *   '!' fire   '-' ice   'x' cracked floor   'G' glass crate
 *   'm' shrinking machine   ':' vent   'o' teleport (a pair)
 *   '>' '<' 'v' 'n' laser pointing that way   '3' '4' plate that lights the lasers for robot 1 or 2
 *   '}' '{' 'W' 'M' blinking laser pointing right, left, down or up
 *   'P' 'Q' 'R' 'S' elevator lowered by button a, b, c or d   'u' tunnel
 *   '(' ')' '[' ']' conveyor belt moving left, right, up or down
 *   '/' '\\' mirror on a crate   'Y' 'Z' light receiver acting as button a or b
 *   '?' hidden floor, there only in lantern light
 *   '7' '8' '9' '0' camera looking right, left, down or up; door C is shut while one sees a robot
 *   '@' radar
 *   'a'-'d' button         'A'-'D' door opened by the button with the same letter
 */
export function parseLevel(data: LevelData): { board: Board; state: State } {
  const height = data.rows.length;
  const width = Math.max(...data.rows.map((r) => r.length));
  const tiles: Tile[] = [];
  const boxes: Box[] = [];
  const starts: Pos[] = [];
  const benches: Bench[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = data.rows[y][x] ?? ' ';
      let tile: Tile = { kind: 'floor' };
      if (c === ' ') tile = { kind: 'void' };
      else if (c === '#') tile = { kind: 'wall' };
      else if (c === '~') tile = { kind: 'pit' };
      else if (c === '5' || c === '6') tile = { kind: 'exit', robot: c === '5' ? 0 : 1 };
      else if (c >= 'a' && c <= 'd') tile = { kind: 'button', id: c };
      else if (c >= 'A' && c <= 'D') tile = { kind: 'door', id: c.toLowerCase() };
      else if (c >= 'P' && c <= 'S') tile = { kind: 'elevator', id: 'abcd'['PQRS'.indexOf(c)] };
      else if (c === 'u') tile = { kind: 'tunnel' };
      else if (c === '(') tile = { kind: 'belt', dir: 'left' };
      else if (c === ')') tile = { kind: 'belt', dir: 'right' };
      else if (c === '[') tile = { kind: 'belt', dir: 'up' };
      else if (c === ']') tile = { kind: 'belt', dir: 'down' };
      else if (c === 'Y' || c === 'Z') tile = { kind: 'receiver', id: c === 'Y' ? 'a' : 'b' };
      else if (c === '?') tile = { kind: 'hidden' };
      else if (c === '/' || c === '\\') boxes.push({ id: boxes.length, x, y, cell: false, glass: false, mirror: c });
      else if (c === '1' || c === '2') starts[Number(c) - 1] = { x, y };
      else if (c === '+') tile = { kind: 'socket' };
      else if (c === '=') tile = { kind: 'tube' };
      else if (c === '^') tile = { kind: 'hurdle' };
      else if (c === '&') {
        tile = { kind: 'bench' };
        benches.push({ x, y, module: data.benches?.[benches.length] ?? 'none' });
      }
      else if (c === '$' || c === '%' || c === 'G') boxes.push({ id: boxes.length, x, y, cell: c === '%', glass: c === 'G' });
      else if (c === '!') tile = { kind: 'fire' };
      else if (c === '-') tile = { kind: 'ice' };
      else if (c === 'x') tile = { kind: 'crack' };
      else if (c === 'm') tile = { kind: 'shrinker' };
      else if (c === ':') tile = { kind: 'vent' };
      else if (c === 'o') tile = { kind: 'teleport' };
      else if (c === '>') tile = { kind: 'emitter', dir: 'right', blinking: false };
      else if (c === '<') tile = { kind: 'emitter', dir: 'left', blinking: false };
      else if (c === 'v') tile = { kind: 'emitter', dir: 'down', blinking: false };
      else if (c === 'n') tile = { kind: 'emitter', dir: 'up', blinking: false };
      else if (c === '}') tile = { kind: 'emitter', dir: 'right', blinking: true };
      else if (c === '{') tile = { kind: 'emitter', dir: 'left', blinking: true };
      else if (c === 'W') tile = { kind: 'emitter', dir: 'down', blinking: true };
      else if (c === 'M') tile = { kind: 'emitter', dir: 'up', blinking: true };
      else if (c === '7') tile = { kind: 'camera', dir: 'right' };
      else if (c === '8') tile = { kind: 'camera', dir: 'left' };
      else if (c === '9') tile = { kind: 'camera', dir: 'down' };
      else if (c === '0') tile = { kind: 'camera', dir: 'up' };
      else if (c === '@') tile = { kind: 'radar' };
      else if (c === '3' || c === '4') tile = { kind: 'sensor', robot: c === '3' ? 0 : 1 };
      else if (c !== '.') throw new Error(`${data.id}: unknown tile '${c}'`);
      tiles.push(tile);
    }
  }
  if (!starts[0] || !starts[1]) throw new Error(`${data.id}: needs both '1' and '2'`);

  const count = (kind: Tile['kind']) => tiles.filter((t) => t.kind === kind).length;
  if (count('socket') !== boxes.filter((b) => b.cell).length) {
    throw new Error(`${data.id}: needs as many sockets '+' as power cells '%'`);
  }

  if (benches.length !== (data.benches?.length ?? 0)) {
    throw new Error(`${data.id}: needs one module in 'benches' per workbench '&'`);
  }

  if (![0, 2].includes(count('teleport'))) throw new Error(`${data.id}: teleports 'o' come in pairs`);

  // Cameras decide door C by themselves, so nothing else may go by that letter.
  if (count('camera') && tiles.some((t) => (t.kind === 'button' || t.kind === 'elevator' || t.kind === 'receiver') && t.id === 'c')) {
    throw new Error(`${data.id}: with cameras, the letter c is theirs`);
  }

  return {
    board: { id: data.id, name: data.name, hint: data.hint, width, height, tiles, beltButton: data.belts, cameraButton: data.turns },
    state: {
      robots: [
        { ...starts[0], dir: 'right', module: data.modules[0], carried: false, small: false },
        { ...starts[1], dir: 'right', module: data.modules[1], carried: false, small: false },
      ],
      boxes,
      benches,
      doused: [],
      broken: [],
      frozen: [],
      lit: false,
      sweep: 0,
      lost: null,
    },
  };
}
