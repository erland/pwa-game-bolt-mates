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

/** Call the returned function every frame. The first pad is player 1, the second player 2. */
export function createGamepadPoller(emit: Emit, onConfirm: () => boolean): () => void {
  const repeater = new Repeater();
  const down = new Set<string>();

  return () => {
    const pads = connectedGamepads();
    if (pads.length === 0 && down.size > 0) {
      down.clear();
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
      const stick: Dir | null =
        Math.max(Math.abs(x), Math.abs(y)) < 0.5
          ? null
          : Math.abs(x) > Math.abs(y)
            ? x > 0 ? 'right' : 'left'
            : y > 0 ? 'down' : 'up';

      for (const [index, dir] of DPAD) {
        const id = `${player}:${dir}`;
        edge(
          dir,
          !!pad.buttons[index]?.pressed || stick === dir,
          () => repeater.press(id, () => emit({ type: 'dir', player, dir })),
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
