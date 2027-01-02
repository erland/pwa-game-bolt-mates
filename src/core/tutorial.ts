/**
 * Short tips shown while playing, one at a time, until the player has done the thing or had time
 * to read it. This is the one place that names the buttons of a device: a new player cannot know
 * what "Använd" is. Level hints never do.
 */
import { canUse, isPressed, isSolved, tileAt } from './rules';
import type { Board, Command, State, Tile } from './types';

export type Device = 'gamepad' | 'remote' | 'keyboard' | 'touch';

const MOVE: Record<Device, string> = {
  gamepad: 'styrkorset eller spaken',
  remote: 'klick i kanten på fjärrkontrollen',
  keyboard: 'piltangenterna',
  touch: 'svep från roboten, eller tryck dit den ska',
};
const USE: Record<Device, string> = {
  gamepad: 'tryck A',
  remote: 'klicka i mitten',
  keyboard: 'tryck mellanslag',
  touch: 'tryck på roboten',
};
const SWITCH: Record<Device, string> = {
  gamepad: 'tryck X',
  remote: 'tryck Spela/Paus',
  keyboard: 'tryck Tab',
  touch: 'tryck på den andra roboten',
};

/** How many commands a tip that is only to be read stays for. */
const READ_MOVES = 10;

interface Context {
  board: Board;
  state: State;
  /** The robots that are being steered right now. */
  robots: number[];
  coop: boolean;
  device: Device;
}

interface Tip {
  id: string;
  when: (c: Context) => boolean;
  text: (c: Context) => string;
  /** The player has done it. A tip without this is gone after `READ_MOVES`. */
  done?: (board: Board, before: State, after: State, robot: number, command: Command) => boolean;
}

/** What "Använd" would do for a robot, as far as a tip needs to know. */
function useOf(board: Board, state: State, i: number): string | null {
  if (!canUse(board, state, i)) return null;
  const robot = state.robots[i];
  const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[robot.dir];
  const ahead = { x: robot.x + dir[0], y: robot.y + dir[1] };
  if (tileAt(board, robot).kind === 'teleport') return 'teleport';
  if (tileAt(board, robot).kind === 'bench') return 'bench';
  if (state.boxes.some((b) => b.mirror && b.x === ahead.x && b.y === ahead.y)) return 'mirror';
  return robot.module === 'none' || robot.module === 'lantern' ? null : robot.module;
}

const used = (id: string, text: (d: Device) => string): Tip => ({
  id,
  when: (c) => c.robots.some((i) => useOf(c.board, c.state, i) === id),
  text: (c) => text(c.device),
  done: (board, before, after, robot, command) => command.type === 'action' && before !== after && useOf(board, before, robot) === id,
});

const has = (kind: Tile['kind']) => (c: Context) => c.board.tiles.some((t) => t.kind === kind);

const read = (id: string, when: (c: Context) => boolean, text: string): Tip => ({ id, when, text: () => text });

const TIPS: Tip[] = [
  {
    id: 'move',
    when: () => true,
    text: (c) => `Kör roboten: ${MOVE[c.device]}. Första trycket i en ny riktning vänder bara.`,
    done: (_, before, after) => after.robots.some((r, i) => r.x !== before.robots[i].x || r.y !== before.robots[i].y),
  },
  {
    id: 'switch',
    when: (c) => !c.coop,
    text: (c) => `Ni är två robotar. Byt till den andra: ${SWITCH[c.device]}.`,
    // Done by `Tutor.switched`.
    done: () => false,
  },
  read('goal', () => true, 'Målet: kör varje robot till utgången med samma nummer och färg.'),
  {
    id: 'button',
    when: has('button'),
    text: () => 'Ställ en robot på en knapp, så öppnas dörren med samma bokstav för den andra.',
    done: (board, _, after) => board.tiles.some((t) => t.kind === 'button' && isPressed(board, after, t.id)),
  },
  used('magnet', (d) => `Magneten drar lådan framför roboten närmare: ${USE[d]}.`),
  used('piston', (d) => `Kolven skjuter iväg lådan framför roboten: ${USE[d]}.`),
  used('lift', (d) => `Lyften tar upp kollegan framför roboten, och sätter ner den igen: ${USE[d]}.`),
  used('ice', (d) => `Isstrålen fryser golv och gropar framåt: ${USE[d]}.`),
  used('bench', (d) => `Byt modul vid arbetsbänken: ${USE[d]}.`),
  used('mirror', (d) => `Vrid spegeln: ${USE[d]}.`),
  used('teleport', (d) => `Skicka genom teleporten: ${USE[d]}.`),
  read('box', (c) => c.state.boxes.some((b) => !b.cell), 'Kör mot en låda för att knuffa den, om det är ledigt bakom.'),
  read('cell', (c) => c.state.boxes.some((b) => b.cell), 'Knuffa varje kraftcell till ett uttag (+). Då får utgångarna ström.'),
  read('fire', has('fire'), 'Eld förstör en robot. En trälåda släcker den.'),
  read('ice-floor', has('ice'), 'På is glider allt tills något tar emot.'),
  read('crack', has('crack'), 'Sprucket golv rasar när en robot lämnar det, eller står kvar för länge.'),
  read('laser', (c) => c.board.tiles.some((t) => t.kind === 'emitter' && !t.blinking), 'Lasern förstör robotar. Trälådor stoppar den.'),
  read('blink', (c) => c.board.tiles.some((t) => t.kind === 'emitter' && t.blinking), 'Den blinkande lasern går i takt. Passera medan den är släckt.'),
  read('shrinker', has('shrinker'), 'Krympmaskinen gör roboten liten, så att den kommer genom smala gångar.'),
  read('elevator', has('elevator'), 'Hissen åker ner till tunneln medan någon står på dess knapp.'),
  read('camera', has('camera'), 'Så länge kameran ser en robot är dörr C stängd. En låda skymmer sikten.'),
  read('radar', has('radar'), 'Stå still när radarns svep går över er. En liten robot syns inte.'),
  read('belt', has('belt'), 'Rullbandet flyttar allt som står på det.'),
  read('lantern', (c) => c.state.robots.some((r) => r.module === 'lantern'), 'Lyktan visar dolda golv rakt framför roboten.'),
];

/** Which tips have been seen, and which one is showing. */
export class Tutor {
  private seen = new Set<string>();
  private showing: string | null = null;
  private moves = 0;

  /** The tips seen so far, to be stored between visits. */
  get list(): string[] {
    return [...this.seen];
  }

  load(seen: string[]): void {
    this.seen = new Set(seen);
    this.showing = null;
  }

  /** The tip to show now, or null. */
  tip(board: Board, state: State, robots: number[], coop: boolean, device: Device): string | null {
    const context = { board, state, robots, coop, device };
    const next = state.lost || isSolved(board, state) ? undefined : TIPS.find((t) => !this.seen.has(t.id) && t.when(context));
    const id = next?.id ?? null;
    if (id !== this.showing) this.moves = 0;
    this.showing = id;
    return next ? next.text(context) : null;
  }

  /** Called after every command that changed something. */
  observe(board: Board, before: State, after: State, robot: number, command: Command): void {
    for (const tip of TIPS) if (tip.done?.(board, before, after, robot, command)) this.seen.add(tip.id);
    const showing = TIPS.find((t) => t.id === this.showing);
    if (!showing || showing.done) return;
    const byPlayer = command.type !== 'wait' && command.type !== 'tick';
    if (byPlayer) this.moves++;
    if (this.moves >= READ_MOVES || isSolved(board, after)) this.seen.add(showing.id);
  }

  /** The player changed which robot to steer. */
  switched(): void {
    this.seen.add('switch');
  }
}

/** The lines of "Så spelar man". */
export function howToPlay(device: Device): string[] {
  return [
    'Kör båda robotarna till utgången med samma nummer och färg.',
    `Kör: ${MOVE[device]}. Första trycket i en ny riktning vänder bara.`,
    `Byt robot: ${SWITCH[device]}.`,
    `Använd modul, bänk, spegel eller teleport: ${USE[device]}.`,
    'Knappar öppnar dörren med samma bokstav så länge något står på dem.',
    'Går det fel? Börja om. Ni har obegränsat med försök.',
  ];
}
