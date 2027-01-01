import type { Dir } from '../core/types';
import type { Emit } from './actions';
import { Repeater } from './repeater';

/**
 * On-screen pads (elements with data-dir / data-do), swiping on the board and tapping it.
 * `tap` and `swipe` get the position inside the board element, for a swipe where it began.
 */
export function bindTouch(
  root: HTMLElement,
  board: HTMLElement,
  emit: Emit,
  tap: (x: number, y: number) => void,
  swipe: (x: number, y: number, dir: Dir) => void,
): Repeater {
  const repeater = new Repeater(() => emit({ type: 'release' }));

  root.addEventListener('pointerdown', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-dir], [data-do]');
    if (!el) return;
    e.preventDefault();
    const player = Number(el.closest<HTMLElement>('[data-player]')?.dataset.player ?? 0);
    const dir = el.dataset.dir as Dir | undefined;
    if (dir) {
      const id = String(e.pointerId);
      repeater.press(id, (first) => emit({ type: 'dir', player, dir, first }));
      const release = (up: PointerEvent) => {
        if (up.pointerId !== e.pointerId) return;
        repeater.release(id);
        window.removeEventListener('pointerup', release);
        window.removeEventListener('pointercancel', release);
      };
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    } else {
      const type = el.dataset.do as 'action' | 'switch' | 'restart' | 'menu';
      emit(type === 'action' ? { type, player } : { type });
    }
  });

  // Keyboard or assistive activation of the same buttons (no pointer events are sent then).
  root.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const type = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (type === 'restart' || type === 'menu' || type === 'switch') emit({ type });
  });

  // One entry per finger, so that two players can tap their robots at the same time.
  const starts = new Map<number, { x: number; y: number }>();
  board.addEventListener('pointerdown', (e) => {
    starts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointercancel', (e) => starts.delete(e.pointerId));
  board.addEventListener('pointerup', (e) => {
    const start = starts.get(e.pointerId);
    if (!start) return;
    starts.delete(e.pointerId);
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const box = board.getBoundingClientRect();
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) {
      tap(e.clientX - box.left, e.clientY - box.top);
      return;
    }
    const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    swipe(start.x - box.left, start.y - box.top, dir);
  });
  return repeater;
}
