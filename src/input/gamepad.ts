import type { Dir } from '../core/types';
import type { Emit } from './actions';
import { Repeater } from './repeater';

// Indices in the W3C "standard" mapping, which MFi, Xbox and PlayStation pads report.
const A = 0;
const B = 1;
const X = 2;
const Y = 3;
const LB = 4;
const RB = 5;
const VIEW = 8;
const MENU = 9;
const DPAD: [number, Dir][] = [
  [12, 'up'],
  [13, 'down'],
  [14, 'left'],
  [15, 'right'],
];

export const connectedGamepads = (): Gamepad[] =>
  [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => p !== null);

/**
 * Where a stick points. A direction once taken is kept until the stick is clearly elsewhere, so
 * that a trembling thumb does not start the repeat over.
 */
export function stickDirection(x: number, y: number, held: Dir | null): Dir | null {
  const size = Math.max(Math.abs(x), Math.abs(y));
  if (size < (held ? 0.35 : 0.5)) return null;
  const along = { left: -x, right: x, up: -y, down: y };
  if (held && along[held] * 1.3 >= size) return held;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
}

/** Call the returned function every frame. The first pad is player 1, the second player 2. */
export function createGamepadPoller(emit: Emit, onConfirm: () => boolean): (dt: number) => void {
  const repeater = new Repeater(() => emit({ type: 'release' }));
  const down = new Set<string>();
  const sticks: (Dir | null)[] = [null, null];

  return (dt) => {
    repeater.update(dt);
    const pads = connectedGamepads();
    if (pads.length === 0 && down.size > 0) {
      down.clear();
      sticks.fill(null);
      repeater.releaseAll();
    }
    pads.slice(0, 2).forEach((pad, player) => {
      const edge = (name: string, pressed: boolean, onPress: () => void, onRelease?: () => void) => {
        const id = `${player}:${name}`;
        if (pressed && !down.has(id)) {
          down.add(id);
          onPress();
        } else if (!pressed && down.has(id)) {
          down.delete(id);
          onRelease?.();
        }
      };
      const button = (i: number, fire: () => void) => edge(`b${i}`, !!pad.buttons[i]?.pressed, fire);

      const [x = 0, y = 0] = pad.axes;
      const stick = (sticks[player] = stickDirection(x, y, sticks[player]));

      for (const [index, dir] of DPAD) {
        const id = `${player}:${dir}`;
        edge(
          dir,
          !!pad.buttons[index]?.pressed || stick === dir,
          () => repeater.press(id, (first) => emit({ type: 'dir', player, dir, first })),
          () => repeater.release(id),
        );
      }
      button(A, () => {
        if (!onConfirm()) emit({ type: 'action', player });
      });
      button(B, () => emit({ type: 'back' }));
      for (const i of [X, Y, LB, RB]) button(i, () => emit({ type: 'switch' }));
      button(VIEW, () => emit({ type: 'restart' }));
      button(MENU, () => emit({ type: 'menu' }));
    });
  };
}
