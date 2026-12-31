import './style.css';
import { canUse, CRACK_MS, crackingRobot } from './core/rules';
import { Session } from './core/session';
import type { Dir } from './core/types';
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
/** Swiping and tapping cover everything, so the on-screen buttons start hidden. */
let pads = store.get('pads') === '1';
let levelIndex = Math.min(Number(store.get('level') ?? 0) || 0, LEVELS.length - 1);
let session = new Session(LEVELS[levelIndex]);
let active = 0;

const coop = () => players === 2;
const menuOpen = () => !overlay.hidden;

function load(index: number): void {
  levelIndex = index;
  store.set('level', String(index));
  store.set('started', '1');
  session = new Session(LEVELS[index]);
  active = 0;
  close();
  refresh();
}

function refresh(): void {
  app.dataset.players = String(players);
  app.classList.toggle('pads', pads && app.classList.contains('touch'));
  $('#title').textContent = `${levelIndex + 1}. ${session.board.name}`;
  $('#hint').textContent = session.board.hint;
  $<HTMLButtonElement>('[data-do="undo"]').disabled = !session.canUndo;
  for (const b of app.querySelectorAll<HTMLButtonElement>('[data-do="action"]')) {
    const player = Number(b.closest<HTMLElement>('[data-player]')!.dataset.player);
    b.disabled = !canUse(session.state, coop() ? player : active);
  }
}

/** What "back" (Esc, Menu or B) does on the open screen; nothing on the title and win screens. */
let back: (() => void) | undefined;

interface Screen {
  title: string;
  buttons: [string, () => void][];
  back?: () => void;
  /** Title and end screens cover the board and show the two robots. */
  full?: boolean;
  text?: string;
  /** Explain tapping the robots, on touch devices. */
  help?: boolean;
}

function open(screen: Screen): void {
  back = screen.back;
  overlay.innerHTML = '';
  overlay.classList.toggle('full', !!screen.full);
  const panel = document.createElement('div');
  panel.className = 'panel';
  if (screen.full) {
    const bots = Object.assign(document.createElement('div'), { className: 'bots', ariaHidden: 'true' });
    bots.append(document.createElement('span'), document.createElement('span'));
    panel.append(bots);
  }
  panel.append(Object.assign(document.createElement('h2'), { textContent: screen.title }));
  if (screen.text) panel.append(Object.assign(document.createElement('p'), { textContent: screen.text }));
  for (const [text, onClick] of screen.buttons) {
    const b = Object.assign(document.createElement('button'), { textContent: text });
    b.addEventListener('click', onClick);
    panel.append(b);
  }
  if (screen.help && app.classList.contains('touch')) {
    const help = coop()
      ? 'Svep från din robot för att köra den. Tryck på den för att använda modulen.'
      : 'Svep från en robot för att köra den. Tryck på den för att välja, och igen för att använda modulen.';
    panel.append(Object.assign(document.createElement('p'), { textContent: help }));
  }
  overlay.append(panel);
  overlay.hidden = false;
  overlay.scrollTop = 0;
  panel.querySelector('button')?.focus();
}

function close(): void {
  overlay.hidden = true;
}

function playersButton(redraw: () => void): [string, () => void] {
  return [
    `Spelare: ${players}`,
    () => {
      players = players === 1 ? 2 : 1;
      store.set('players', String(players));
      refresh();
      redraw();
    },
  ];
}

/** Only offered on touch devices. */
function padsButtons(redraw: () => void): [string, () => void][] {
  if (!app.classList.contains('touch')) return [];
  const toggle = () => {
    pads = !pads;
    store.set('pads', pads ? '1' : '0');
    refresh();
    redraw();
  };
  return [[`Skärmknappar: ${pads ? 'på' : 'av'}`, toggle]];
}

function titleScreen(): void {
  const started = store.get('started') === '1';
  const buttons: [string, () => void][] = started
    ? [
        [`Fortsätt: bana ${levelIndex + 1}`, () => load(levelIndex)],
        ['Nytt spel', () => load(0)],
      ]
    : [['Spela', () => load(0)]];
  open({
    title: 'Bolt Mates',
    text: 'Två små robotar. En nedstängd fabrik.',
    full: true,
    help: true,
    buttons: [
      ...buttons,
      ['Välj bana', () => levelSelect(titleScreen)],
      playersButton(titleScreen),
      ...padsButtons(titleScreen),
    ],
  });
}

function levelSelect(from: () => void): void {
  open({
    title: 'Välj bana',
    back: from,
    full: from === titleScreen,
    buttons: [
      ...LEVELS.map((l, i): [string, () => void] => [`Bana ${i + 1}: ${l.name}`, () => load(i)]),
      ['Tillbaka', from],
    ],
  });
}

function menu(): void {
  open({
    title: 'Paus',
    back: close,
    help: true,
    buttons: [
      ['Fortsätt', close],
      ['Välj bana', () => levelSelect(menu)],
      playersButton(menu),
      ...padsButtons(menu),
      ['Till startskärmen', titleScreen],
    ],
  });
}

function won(): void {
  const next = levelIndex + 1;
  if (next === LEVELS.length) return endScreen();
  open({
    title: 'Utgången nådd!',
    buttons: [
      ['Nästa bana', () => load(next)],
      ['Spela banan igen', () => load(levelIndex)],
    ],
  });
}

const LOST = { fire: 'Roboten brann upp!', laser: 'Lasern träffade!', fall: 'Golvet gav vika!' };

function lost(): void {
  const again = () => {
    session.restart();
    close();
    refresh();
  };
  open({
    title: LOST[session.state.lost!],
    back: again,
    buttons: [['Börja om', again]],
  });
}

/** After the last level. The next visit to the title screen starts from the beginning. */
function endScreen(): void {
  store.set('started', '0');
  levelIndex = 0;
  store.set('level', '0');
  open({
    title: 'Fabriken är igång!',
    text: `Ni klarade alla ${LEVELS.length} banorna. Tack för att ni spelade – fler banor kommer.`,
    full: true,
    buttons: [
      ['Till startskärmen', titleScreen],
      ['Välj bana', () => levelSelect(titleScreen)],
    ],
  });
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
    else if (input.type === 'menu' || input.type === 'undo') back?.();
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
  else if (session.state.lost) lost();
}

bindKeyboard(handle, coop, menuOpen);
/** Tapping the other robot selects it; tapping your own uses its module. */
function tap(x: number, y: number): void {
  const robot = renderer.robotNear(x, y);
  if (robot === null) return;
  if (coop()) handle({ type: 'action', player: robot });
  else handle(robot === active ? { type: 'action', player: 0 } : { type: 'switch' });
}

/** A swipe that begins on a robot moves that one, selecting it first; elsewhere the selected one. */
function swipe(x: number, y: number, dir: Dir): void {
  const robot = renderer.robotNear(x, y);
  if (coop()) {
    handle({ type: 'dir', player: robot ?? active, dir });
    return;
  }
  if (robot !== null && robot !== active) handle({ type: 'switch' });
  handle({ type: 'dir', player: 0, dir });
}

bindTouch(app, canvas, handle, tap, swipe);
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

// Touch devices get help texts about tapping, and may turn on the on-screen buttons.
window.addEventListener(
  'touchstart',
  () => {
    app.classList.add('touch');
    refresh();
  },
  { passive: true, once: true },
);
if (window.matchMedia('(pointer: coarse)').matches) app.classList.add('touch');

/** The robot standing on a cracked floor, and for how long it has stood there. */
let crack = { key: '', time: 0 };
let lastFrame = 0;

/** Returns how close the floor is to giving way, 0 to 1. Time stands still while a menu is open. */
function crumble(now: number): number {
  const dt = Math.min(now - lastFrame, 100);
  lastFrame = now;
  const at = crackingRobot(session.board, session.state);
  const key = at ? `${levelIndex},${at.robot},${at.x},${at.y}` : '';
  if (key !== crack.key) crack = { key, time: 0 };
  if (!at) return 0;
  if (!menuOpen()) crack.time += dt;
  if (crack.time < CRACK_MS) return crack.time / CRACK_MS;
  session.collapse();
  refresh();
  // Let the fall be seen first.
  const fallen = session;
  setTimeout(() => {
    if (session === fallen && session.state.lost === 'fall' && !menuOpen()) lost();
  }, 700);
  return 0;
}

function frame(now: number): void {
  pollGamepads();
  renderer.draw(session, coop() ? [0, 1] : [active], now, crumble(now));
  requestAnimationFrame(frame);
}

refresh();
titleScreen();
requestAnimationFrame(frame);
