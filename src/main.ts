import './style.css';
import { HOLD_MS } from './input/repeater';
import { play, setSoundEnabled, stop, unlockAudio } from './audio';
import { beltTime, BLINK_WARN_MS, blinkTime, radarTime, canUse, CRACK_MS, crackingRobot, DELTA } from './core/rules';
import { Session } from './core/session';
import { howToPlay, Tutor, type Device } from './core/tutorial';
import type { Dir, Pos, Robot } from './core/types';
import type { InputAction } from './input/actions';
import { connectedGamepads, createGamepadPoller } from './input/gamepad';
import { bindKeyboard } from './input/keyboard';
import { bindTouch } from './input/touch';
import { LEVELS } from './levels';
import { DEATH_MS, Renderer, SPOT_MS, WIN_MS } from './render/renderer';
import { spriteUrl } from './render/sprites';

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

/** The stored choice. It only takes effect while there are gamepads enough for it. */
let wantsTwo = store.get('players') === '2';
/** Swiping and tapping cover everything, so the on-screen buttons start hidden. */
let pads = store.get('pads') === '1';
let sound = store.get('sound') !== '0';
setSoundEnabled(sound);
let levelIndex = Math.min(Number(store.get('level') ?? 0) || 0, LEVELS.length - 1);
const tutor = new Tutor();
tutor.load((store.get('tips') ?? '').split(',').filter(Boolean));
let session = new Session(LEVELS[levelIndex], tutor);
/** What was last played with, so that the tips name the right buttons. */
let device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
let active = 0;

const canPlayTwo = () => connectedGamepads().length >= 2;
const coop = () => wantsTwo && canPlayTwo();
/** How long the blinking lasers have been as they are. */
let blinked = 0;
/** How long since the belts last moved. */
let rolled = 0;
/** How long the radar beams have stayed where they are. */
let swept = 0;

function restart(): void {
  session.restart();
  renderer.reset();
  blinked = rolled = swept = 0;
  stop();
}
const menuOpen = () => !overlay.hidden;

/** The next step of each robot that is on its way to a tapped square. */
const drives: (ReturnType<typeof setTimeout> | undefined)[] = [];
/** A little longer than it takes to draw one tile of movement. */
const STEP_MS = 140;

function stopDriving(robot?: number): void {
  for (const i of robot === undefined ? [0, 1] : [robot]) clearTimeout(drives[i]);
}

/**
 * Drives straight ahead, along the longer way to the square, until level with it or stopped by
 * something. Boxes are pushed and fire and lasers destroy, as with any other move: the player has
 * to look out for them.
 */
function driveTo(robot: number, goal: Pos): void {
  stopDriving(robot);
  const from = session.state.robots[robot];
  const [dx, dy] = [goal.x - from.x, goal.y - from.y];
  const dir: Dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  const ahead = DELTA[dir];
  const left = (p: Pos) => (goal.x - p.x) * ahead.x + (goal.y - p.y) * ahead.y;
  const attempt = session;
  const step = () => {
    if (session !== attempt || menuOpen()) return;
    const before = session.state.robots[robot];
    if (left(before) <= 0 || session.state.lost) return;
    session.command(robot, { type: 'move', dir });
    session.sounds.forEach((name) => play(name));
    afterInput();
    // Stopped by something, or carried off the line by a teleport.
    const now = session.state.robots[robot];
    const [mx, my] = [now.x - before.x, now.y - before.y];
    if (mx * ahead.x + my * ahead.y <= 0 || mx * ahead.y !== my * ahead.x) return;
    drives[robot] = setTimeout(step, STEP_MS);
  };
  step();
}

function load(index: number): void {
  stopDriving();
  stop();
  levelIndex = index;
  store.set('level', String(index));
  store.set('started', '1');
  session = new Session(LEVELS[index], tutor);
  blinked = rolled = swept = 0;
  active = 0;
  close();
  refresh();
}

const MODULES = {
  none: ['Ingen modul', 'kan gå och knuffa'],
  magnet: ['Magnet', 'drar lådor'],
  piston: ['Kolv', 'skjuter iväg lådor'],
  lift: ['Lyft', 'bär kollegan'],
  lantern: ['Lykta', 'lyser fram dolda golv'],
  ice: ['Isstråle', 'fryser golv och gropar'],
};

/** One robot in the row under the board: its module, or what stops it from using one. */
function statusItem(robot: Robot, i: number): HTMLLIElement {
  const [name, does] = robot.carried ? ['Blir buren', 'väntar'] : robot.small ? ['Liten', 'orkar ingenting'] : MODULES[robot.module];
  const picture = (sprite: string) => Object.assign(document.createElement('img'), { src: spriteUrl(sprite), alt: '' });
  const text = document.createElement('span');
  text.append(
    Object.assign(document.createElement('b'), { textContent: name }),
    Object.assign(document.createElement('small'), { textContent: does }),
  );
  const item = document.createElement('li');
  item.classList.toggle('active', !coop() && i === active);
  item.ariaLabel = `Robot ${i + 1}: ${name}, ${does}`;
  item.append(picture(`robot-${i + 1}-full`));
  if (robot.module !== 'none') item.append(picture(`module-${robot.module}`));
  item.append(text);
  return item;
}

function refresh(): void {
  // The on-screen buttons are for one player: two players have a gamepad each.
  app.classList.toggle('pads', pads && !coop() && app.classList.contains('touch'));
  $('#title').textContent = `${levelIndex + 1}. ${session.board.name}`;
  // A tip for a new player takes the place of the level's hint while it shows.
  const tip = tutor.tip(session.board, session.state, coop() ? [0, 1] : [active], coop(), device);
  store.set('tips', tutor.list.join(','));
  $('#hint').textContent = tip ?? session.board.hint;
  $('#hint').classList.toggle('tip', !!tip);
  $('#status').replaceChildren(...session.state.robots.map(statusItem));
  $<HTMLButtonElement>('[data-do="action"]').disabled = !canUse(session.board, session.state, active);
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
  /** Draws the screen again when gamepads come or go. */
  redraw?: () => void;
}

let redrawScreen: (() => void) | undefined;

function open(screen: Screen): void {
  back = screen.back;
  redrawScreen = screen.redraw;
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
      ? 'Svep från din robot, eller tryck en bit bort i rak linje, för att köra. Tryck på roboten för att använda modulen.'
      : 'Tryck en bit bort för att köra den valda roboten, eller svep från en robot. Tryck på en robot för att välja, och igen för att använda modulen.';
    panel.append(Object.assign(document.createElement('p'), { textContent: help }));
  }
  overlay.append(panel);
  overlay.hidden = false;
  overlay.scrollTop = 0;
  panel.querySelector('button')?.focus();
}

function close(): void {
  overlay.hidden = true;
  redrawScreen = undefined;
}

/** Only offered when there are gamepads for two. */
function playersButtons(redraw: () => void): [string, () => void][] {
  if (!canPlayTwo()) return [];
  const toggle = () => {
    wantsTwo = !wantsTwo;
    store.set('players', wantsTwo ? '2' : '1');
    refresh();
    redraw();
  };
  return [[`Spelare: ${wantsTwo ? 2 : 1}`, toggle]];
}

function soundButton(redraw: () => void): [string, () => void] {
  return [
    `Ljud: ${sound ? 'på' : 'av'}`,
    () => {
      sound = !sound;
      store.set('sound', sound ? '1' : '0');
      setSoundEnabled(sound);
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

function helpScreen(back: () => void): void {
  open({
    title: 'Så spelar man',
    text: howToPlay(device).join('\n'),
    back,
    buttons: [
      ['Tillbaka', back],
      ['Visa tipsen igen', () => {
        tutor.load([]);
        refresh();
        back();
      }],
    ],
  });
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
    redraw: titleScreen,
    buttons: [
      ...buttons,
      ['Välj bana', () => levelSelect(titleScreen)],
      ['Så spelar man', () => helpScreen(titleScreen)],
      ...playersButtons(titleScreen),
      soundButton(titleScreen),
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
    redraw: menu,
    buttons: [
      ['Fortsätt', close],
      ['Välj bana', () => levelSelect(menu)],
      ['Så spelar man', () => helpScreen(menu)],
      ...playersButtons(menu),
      soundButton(menu),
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

const LOST = { fire: 'Roboten brann upp!', laser: 'Lasern träffade!', fall: 'Golvet gav vika!', radar: 'Radarn upptäckte er!' };

function lost(): void {
  const again = () => {
    restart();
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
  if (input.type === 'release') {
    renderer.hurry();
    return;
  }
  if (menuOpen()) {
    if (input.type === 'dir') moveFocus(input.dir === 'up' || input.dir === 'left' ? -1 : 1);
    else if (input.type === 'menu' || input.type === 'back') back?.();
    return;
  }
  // Solo, every device steers the active robot. With two players, each steers their own.
  const robot = (player: number) => (coop() ? player : active);
  // Any new input takes over from a robot on its way somewhere.
  stopDriving(input.type === 'dir' || input.type === 'action' ? robot(input.player) : undefined);
  switch (input.type) {
    case 'dir':
      if (input.first) renderer.pace(HOLD_MS);
      session.command(robot(input.player), { type: 'steer', dir: input.dir });
      session.sounds.forEach((name) => play(name));
      break;
    case 'action':
      session.command(robot(input.player), { type: 'action' });
      session.sounds.forEach((name) => play(name));
      break;
    case 'switch':
      if (!coop()) {
        active = 1 - active;
        tutor.switched();
      }
      break;
    case 'back':
      return;
    case 'restart':
      restart();
      break;
    case 'menu':
      menu();
      return;
  }
  afterInput();
}

function afterInput(): void {
  refresh();
}

const keys = bindKeyboard(handle, menuOpen);
for (const change of ['gamepadconnected', 'gamepaddisconnected']) {
  window.addEventListener(change, () => {
    refresh();
    redrawScreen?.();
  });
}
for (const gesture of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(gesture, unlockAudio, true);
/**
 * Tapping the other robot selects it; tapping your own uses its module; tapping anywhere else drives
 * there. With two players, the one in line with the square goes.
 */
function tap(x: number, y: number): void {
  const robot = renderer.robotNear(x, y);
  if (robot === null) {
    const goal = renderer.tileUnder(x, y);
    if (!goal || menuOpen()) return;
    if (!coop()) return driveTo(active, goal);
    const away = (r: Pos) => Math.abs(r.x - goal.x) + Math.abs(r.y - goal.y);
    const [nearest] = [0, 1]
      .map((i) => ({ i, at: session.state.robots[i] }))
      .filter(({ at }) => at.x === goal.x || at.y === goal.y)
      .sort((a, b) => away(a.at) - away(b.at));
    if (nearest) driveTo(nearest.i, goal);
    return;
  }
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

const touches = bindTouch(app, canvas, handle, tap, swipe);
window.addEventListener('keydown', () => (device = 'keyboard'), true);
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') device = 'touch';
}, true);

const pollGamepads = createGamepadPoller((input) => {
  device = 'gamepad';
  handle(input);
}, () => {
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
let crack = { key: '', time: 0, heard: false };
let lastFrame = 0;

/** Returns how close the floor is to giving way, 0 to 1. Time stands still while a menu is open. */
function crumble(now: number): number {
  const dt = Math.min(now - lastFrame, 100);
  lastFrame = now;
  const at = crackingRobot(session.board, session.state);
  const key = at ? `${levelIndex},${at.robot},${at.x},${at.y}` : '';
  if (key !== crack.key) {
    crack = { key, time: 0, heard: false };
    stop('spricka');
  }
  if (!at) return 0;
  // The creaking waits in menus, like the countdown it belongs to.
  if (menuOpen()) {
    if (crack.heard) stop('spricka');
    crack.heard = false;
  } else {
    if (!crack.heard) play('spricka', crack.time / 1000);
    crack.heard = true;
    crack.time += dt;
  }
  if (crack.time < CRACK_MS) return crack.time / CRACK_MS;
  session.collapse();
  stop('spricka');
  session.sounds.forEach((name) => play(name));
  refresh();
  return 0;
}

/** Turns the radars, which wait in menus. Returns how far they are towards the next turn, 0 to 1. */
function scan(dt: number): number {
  const time = radarTime(session.board);
  if (!time || menuOpen() || session.state.lost || session.solved) return time ? swept / time : 0;
  swept += dt;
  if (swept >= time) {
    swept -= time;
    session.command(0, { type: 'sweep', rolling: renderer.rolling(session.state) });
    session.sounds.forEach((name) => play(name));
    renderer.echo(session.echoes, performance.now());
    if (session.state.lost) refresh();
  }
  return Math.min(swept / time, 1);
}

/**
 * Runs the blinking lasers, which wait in menus. Returns how close they are to lighting up, 0 to 1,
 * once it is time to warn about it.
 */
function pulse(dt: number): number {
  const time = blinkTime(session.board, session.state);
  if (!time || menuOpen() || session.state.lost || session.solved) return 0;
  blinked += dt;
  if (blinked >= time) {
    blinked = 0;
    session.command(0, { type: 'wait' });
    session.sounds.forEach((name) => play(name));
    refresh();
  }
  const left = blinkTime(session.board, session.state) - blinked;
  return session.state.lit ? 0 : Math.max(0, 1 - left / BLINK_WARN_MS);
}

/** Runs the conveyor belts, which wait in menus too. */
function convey(dt: number): void {
  const time = beltTime(session.board, session.state);
  if (!time || menuOpen() || session.state.lost || session.solved) {
    // A belt that has just started moves after a full interval.
    if (!time) rolled = 0;
    return;
  }
  rolled += dt;
  if (rolled < time) return;
  // What is left over counts towards the next tick, so that the things roll without a stop.
  rolled -= time;
  if (!session.command(0, { type: 'tick' })) return;
  renderer.pace(time);
  session.sounds.forEach((name) => play(name));
  afterInput();
}

/** How long a robot has been destroyed for. */
let deadFor = 0;

/** Shows the lost screen once the robot's end has played out. */
function mourn(dt: number): void {
  if (!session.state.lost) {
    deadFor = 0;
    return;
  }
  if (menuOpen()) return;
  deadFor += dt;
  if (deadFor >= DEATH_MS + (session.state.lost === 'radar' ? SPOT_MS : 0)) lost();
}

/** How long the level has been solved for. */
let wonFor = 0;

/** Asks what to do next once the robots have celebrated. */
function celebrate(dt: number): void {
  if (!session.solved) {
    wonFor = 0;
    return;
  }
  if (menuOpen()) return;
  wonFor += dt;
  if (wonFor >= WIN_MS) won();
}

function frame(now: number): void {
  const dt = Math.min(now - lastFrame, 100);
  // Held directions step before drawing, so that the next roll starts in the same frame.
  keys.update(dt);
  touches.update(dt);
  pollGamepads(dt);
  const warning = pulse(dt);
  convey(dt);
  renderer.draw(session, coop() ? [0, 1] : [active], now, crumble(now), warning, scan(dt));
  mourn(dt);
  celebrate(dt);
  requestAnimationFrame(frame);
}

refresh();
titleScreen();
requestAnimationFrame(frame);
