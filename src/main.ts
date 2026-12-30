import './style.css';
import { canUse } from './core/rules';
import { Session } from './core/session';
import type { InputAction } from './input/actions';
import { createGamepadPoller } from './input/gamepad';
import { bindKeyboard } from './input/keyboard';
import { bindTouch } from './input/touch';
import { LEVELS } from './levels';
import { Renderer } from './render/renderer';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const app = $('#app');
const canvas = $<HTMLCanvasElement>('#board');
const overlay = $('#overlay');
const renderer = new Renderer(canvas);

// Storage can be unavailable (private mode); the game works without it.
const store = {
  get: (key: string) => {
    try {
      return localStorage.getItem(`boltmates.${key}`);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(`boltmates.${key}`, value);
    } catch {
      /* ignore */
    }
  },
};

let players = store.get('players') === '2' ? 2 : 1;
let levelIndex = Math.min(Number(store.get('level') ?? 0) || 0, LEVELS.length - 1);
let session = new Session(LEVELS[levelIndex]);
let active = 0;

const coop = () => players === 2;
const menuOpen = () => !overlay.hidden;

function load(index: number): void {
  levelIndex = index;
  store.set('level', String(index));
  session = new Session(LEVELS[index]);
  active = 0;
  close();
  refresh();
}

function refresh(): void {
  app.dataset.players = String(players);
  $('#title').textContent = `${levelIndex + 1}. ${session.board.name}`;
  $('#hint').textContent = session.board.hint;
  $<HTMLButtonElement>('[data-do="undo"]').disabled = !session.canUndo;
  for (const b of app.querySelectorAll<HTMLButtonElement>('[data-do="action"]')) {
    const player = Number(b.closest<HTMLElement>('[data-player]')!.dataset.player);
    b.disabled = !canUse(session.state, coop() ? player : active);
  }
}

function open(title: string, buttons: [string, () => void][]): void {
  overlay.innerHTML = '';
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.append(Object.assign(document.createElement('h2'), { textContent: title }));
  for (const [text, onClick] of buttons) {
    const b = Object.assign(document.createElement('button'), { textContent: text });
    b.addEventListener('click', onClick);
    panel.append(b);
  }
  if (app.classList.contains('touch')) {
    const help = coop()
      ? 'Tryck på din robot för att använda modulen.'
      : 'Tryck på en robot för att välja den. Tryck igen för att använda modulen.';
    panel.append(Object.assign(document.createElement('p'), { textContent: help }));
  }
  overlay.append(panel);
  overlay.hidden = false;
  panel.querySelector('button')?.focus();
}

function close(): void {
  overlay.hidden = true;
}

function menu(): void {
  open('Bolt Mates', [
    ['Fortsätt', close],
    ...LEVELS.map((l, i): [string, () => void] => [`Bana ${i + 1}: ${l.name}`, () => load(i)]),
    [
      `Spelare: ${players}`,
      () => {
        players = players === 1 ? 2 : 1;
        store.set('players', String(players));
        refresh();
        menu();
      },
    ],
  ]);
}

function won(): void {
  const next = levelIndex + 1;
  open('Utgången nådd!', [
    next < LEVELS.length ? ['Nästa bana', () => load(next)] : ['Spela från början', () => load(0)],
    ['Spela banan igen', () => load(levelIndex)],
  ]);
}

/** In the menu the gamepad and arrow keys move focus between buttons. */
function moveFocus(step: number): void {
  const buttons = [...overlay.querySelectorAll('button')];
  const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
  buttons[(i + step + buttons.length) % buttons.length]?.focus();
}

function handle(input: InputAction): void {
  if (menuOpen()) {
    if (input.type === 'dir') moveFocus(input.dir === 'up' || input.dir === 'left' ? -1 : 1);
    else if (input.type === 'menu' && !session.solved) close();
    return;
  }
  // Solo, every device steers the active robot. With two players, each steers their own.
  const robot = (player: number) => (coop() ? player : active);
  switch (input.type) {
    case 'dir':
      session.command(robot(input.player), { type: 'move', dir: input.dir });
      break;
    case 'action':
      session.command(robot(input.player), { type: 'action' });
      break;
    case 'switch':
      if (!coop()) active = 1 - active;
      break;
    case 'undo':
      session.undo();
      break;
    case 'restart':
      session.restart();
      break;
    case 'menu':
      menu();
      return;
  }
  refresh();
  if (session.solved) won();
}

bindKeyboard(handle, coop, menuOpen);
/** Tapping the other robot selects it; tapping your own uses its module. */
function tap(x: number, y: number): void {
  const robot = renderer.robotNear(x, y);
  if (robot === null) return;
  if (coop()) handle({ type: 'action', player: robot });
  else handle(robot === active ? { type: 'action', player: 0 } : { type: 'switch' });
}

bindTouch(app, canvas, handle, () => active, tap);
const pollGamepads = createGamepadPoller(handle, () => {
  if (!menuOpen()) return false;
  (document.activeElement as HTMLElement | null)?.click();
  return true;
});

window.addEventListener('keydown', (e) => {
  if (!menuOpen() || (e.code !== 'ArrowUp' && e.code !== 'ArrowDown')) return;
  e.preventDefault();
  moveFocus(e.code === 'ArrowUp' ? -1 : 1);
});

// Show the on-screen controls on touch devices.
window.addEventListener('touchstart', () => app.classList.add('touch'), { passive: true, once: true });
if (window.matchMedia('(pointer: coarse)').matches) app.classList.add('touch');

function frame(now: number): void {
  pollGamepads();
  renderer.draw(session, coop() ? [0, 1] : [active], now);
  requestAnimationFrame(frame);
}

refresh();
requestAnimationFrame(frame);
