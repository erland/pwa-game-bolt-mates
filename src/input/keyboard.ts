import type { Dir } from '../core/types';
import type { Emit } from './actions';
import { Repeater } from './repeater';

const ARROWS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const WASD: Record<string, Dir> = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };

/** The keyboard is one player's: two players take two gamepads. */
export function bindKeyboard(emit: Emit, menuOpen: () => boolean): Repeater {
  const repeater = new Repeater(() => emit({ type: 'release' }));

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') return emit({ type: 'menu' });
    if (menuOpen()) return; // the browser handles focus and Enter in menus

    const dir = ARROWS[e.code] ?? WASD[e.code];
    if (dir) {
      e.preventDefault();
      if (!e.repeat) repeater.press(e.code, (first) => emit({ type: 'dir', player: 0, dir, first }));
      return;
    }
    if (['Space', 'Enter', 'KeyE', 'Tab', 'KeyQ', 'KeyR'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;

    if (['Space', 'Enter', 'KeyE'].includes(e.code)) emit({ type: 'action', player: 0 });
    else if (e.code === 'Tab' || e.code === 'KeyQ') emit({ type: 'switch' });
    else if (e.code === 'KeyR') emit({ type: 'restart' });
  });

  window.addEventListener('keyup', (e) => repeater.release(e.code));
  window.addEventListener('blur', () => repeater.releaseAll());
  return repeater;
}
