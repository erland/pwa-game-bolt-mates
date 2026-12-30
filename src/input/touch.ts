import type { Dir } from '../core/types';
import type { Emit } from './actions';
import { Repeater } from './repeater';

/** On-screen pads (elements with data-dir / data-do) and swiping on the board. */
export function bindTouch(root: HTMLElement, board: HTMLElement, emit: Emit, active: () => number): void {
  const repeater = new Repeater();

  root.addEventListener('pointerdown', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-dir], [data-do]');
    if (!el) return;
    e.preventDefault();
    const player = Number(el.closest<HTMLElement>('[data-player]')?.dataset.player ?? 0);
    const dir = el.dataset.dir as Dir | undefined;
    if (dir) {
      const id = String(e.pointerId);
      repeater.press(id, () => emit({ type: 'dir', player, dir }));
      const release = (up: PointerEvent) => {
        if (up.pointerId !== e.pointerId) return;
        repeater.release(id);
        window.removeEventListener('pointerup', release);
        window.removeEventListener('pointercancel', release);
      };
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    } else {
      const type = el.dataset.do as 'action' | 'switch' | 'undo' | 'restart' | 'menu';
      emit(type === 'action' ? { type, player } : { type });
    }
  });

  // Keyboard or assistive activation of the same buttons (no pointer events are sent then).
  root.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const type = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (type === 'undo' || type === 'restart' || type === 'menu' || type === 'switch') emit({ type });
  });

  let start: { x: number; y: number; id: number } | null = null;
  board.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointerup', (e) => {
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    emit({ type: 'dir', player: active(), dir });
  });
}
