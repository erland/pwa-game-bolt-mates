import type { Dir } from '../core/types';
import type { Emit } from './actions';
import { Repeater } from './repeater';

const ARROWS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const WASD: Record<string, Dir> = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };

/** Solo: WASD or arrows. Two players: WASD + E for robot 1, arrows + Enter for robot 2. */
export function bindKeyboard(emit: Emit, coop: () => boolean, menuOpen: () => boolean): void {
  const repeater = new Repeater();

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') return emit({ type: 'menu' });
    if (menuOpen()) return; // the browser handles focus and Enter in menus

    const dir = ARROWS[e.code] ?? WASD[e.code];
    if (dir) {
      e.preventDefault();
      const player = coop() && ARROWS[e.code] ? 1 : 0;
      if (!e.repeat) repeater.press(e.code, () => emit({ type: 'dir', player, dir }));
      return;
    }
    if (['Space', 'Enter', 'KeyE', 'Tab', 'KeyQ', 'KeyZ', 'Backspace', 'KeyR'].includes(e.code)) e.preventDefault();
    if (e.repeat && e.code !== 'KeyZ' && e.code !== 'Backspace') return;

    if (e.code === 'Space' || e.code === 'KeyE') emit({ type: 'action', player: 0 });
    else if (e.code === 'Enter') emit({ type: 'action', player: coop() ? 1 : 0 });
    else if (e.code === 'Tab' || e.code === 'KeyQ') emit({ type: 'switch' });
    else if (e.code === 'KeyZ' || e.code === 'Backspace') emit({ type: 'undo' });
    else if (e.code === 'KeyR') emit({ type: 'restart' });
  });

  window.addEventListener('keyup', (e) => repeater.release(e.code));
  window.addEventListener('blur', () => repeater.releaseAll());
}
