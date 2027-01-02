import { HOLD_MS, STEP_MS } from '../input/repeater';
import { alarmed, radarPosts, radarTime, RADAR_BEAM, RADAR_RANGE, RADAR_TURN, cameraDir, cameraViews, BELT_MS, type Beam, type CameraView, beltsRun, crackingRobot, DELTA, destroyed, isBelow, isDoorOpen, isExitOpen, isPressed, kindAt, laserBeams, lanternLight, magnetTarget, tileAt } from '../core/rules';
import type { Session } from '../core/session';
import type { Box, Pos, Robot } from '../core/types';
import { sprite } from './sprites';


/** How far a drawing that faces down has to turn to face each way. */
const HEADINGS = { down: 0, left: Math.PI / 2, up: Math.PI, right: -Math.PI / 2 };

/** Narrow enough to roll through an open door without touching its posts. */
const ROBOT_SIZE = 0.82;

/** How long it takes for a robot to be destroyed. */
export const DEATH_MS = 1300;
/** The outline of what a camera sees, in squares ahead of it and to its right. */
const CONE: [number, number][] = [[0.4, 0.25], [1.6, 1.5], [4.5, 1.5], [4.5, -1.5], [1.6, -1.5], [0.4, -0.25]];

/** How long the ring round a robot that a radar has reached lasts. */
const ECHO_MS = 500;
/** How long a radar points out whoever it has seen, before that robot is destroyed. */
export const SPOT_MS = 700;

/** How long an elevator takes, and how big a robot looks down at tunnel level. */
const ELEVATOR_MS = 500;
const BELOW_SIZE = 0.68;

/** A piece as drawn: where it is, where it is heading and its time per square. */
type Shown = Pos & { to?: Pos; pace?: number; warp?: { from: Pos; born: number } };

/** How long it takes to vanish from one teleport pad and appear on the other. */
const WARP_MS = 440;
/** How long the robots celebrate before it is time to choose what to do next. */
export const WIN_MS = 1700;
const CHEER = ['#f7943e', '#45c2b4'];
/** The last step rolls in before the celebration starts. */
const ARRIVE_MS = 250;

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  /** Positions as drawn; they glide towards the real grid positions. */
  private shown: { robots: Shown[]; boxes: Map<number, Shown> } = { robots: [], boxes: new Map() };
  /** Crates on their way into a fire. */
  /** The angle each camera is drawn at, on its way to where it looks. */
  private lenses = new Map<number, number>();
  private burning: { box: Box; from: Pos; to: Pos; born: number }[] = [];
  private doused: number[] = [];
  private wonAt = 0;
  /** Time per square for what moves next. */
  private nextPace = STEP_MS;
  private session: Session | null = null;
  private last = 0;
  /** The way each robot is drawn facing, in radians; it turns towards the real direction. */
  private headings: number[] = [];
  /** How far each robot's left and right tread have rolled, in animation frames. */
  private treads: [number, number][] = [];
  /** How far each door has slid open, 0 to 1, by tile. */
  private doors = new Map<string, number>();
  /** How far each elevator has gone down, 0 to 1, by tile, and each robot likewise. */
  private elevators = new Map<string, number>();
  private depths: number[] = [];
  /** How far light and frost have come in on each square, 0 to 1. */
  private glows = new Map<string, number>();
  private frosts = new Map<number, number>();
  /** The way each mirror is drawn leaning, in radians. */
  private leans: number[] = [];
  private frameTime = 0;
  /** When a robot was destroyed, for the animation of it. */
  private diedAt = 0;
  /** The rings round robots that a radar has reached. */
  private echoes: { robot: number; born: number }[] = [];
  /** Puffs of dust behind robots that are rolling. */
  private dust: { x: number; y: number; born: number }[] = [];
  /** Where the board was last drawn inside the canvas, in CSS pixels. */
  private layout = { x: 0, y: 0, size: 0 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  /** `crumbling` is how close a cracked floor is to giving way under a robot, 0 to 1. */
  /** `warning` is how close the blinking lasers are to lighting up, once that should be shown. */
  /** `sweeping` is how far the radars have got towards their next turn. */
  draw(session: Session, activeRobots: number[], now: number, crumbling = 0, warning = 0, sweeping = 0): void {
    const dt = Math.min(now - this.last, 50);
    this.last = now;
    this.frameTime = dt;
    const { board, state } = session;
    if (session !== this.session) {
      this.session = session;
      this.shown = { robots: state.robots.map((p) => ({ ...p })), boxes: new Map(state.boxes.map((b) => [b.id, { x: b.x, y: b.y }])) };
      this.burning = [];
      this.lenses.clear();
      this.wonAt = 0;
      this.doused = state.doused;
      this.dust = [];
      this.treads = state.robots.map(() => [0, 0]);
      this.doors.clear();
      this.elevators.clear();
      this.glows.clear();
      this.frosts.clear();
      this.leans = [];
      this.depths = state.robots.map((r) => (isBelow(board, state, r) ? 1 : 0));
      this.diedAt = 0;
      this.headings = state.robots.map((r) => HEADINGS[r.dir]);
    }
    this.follow(board, state, dt, now);

    const dpr = window.devicePixelRatio || 1;
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const s = Math.floor(Math.min(w / board.width, h / board.height));
    this.layout = { x: Math.round((w - s * board.width) / 2), y: Math.round((h - s * board.height) / 2), size: s };
    ctx.translate(this.layout.x, this.layout.y);

    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        const tile = tileAt(board, { x, y });
        const px = x * s;
        const py = y * s;
        if (tile.kind === 'void') continue;
        if (tile.kind === 'wall') {
          // The stone pattern covers two tiles each way.
          const stone = sprite('wall');
          if (stone) ctx.drawImage(stone, (x % 2) * 256, (y % 2) * 256, 256, 256, px, py, s, s);
          // A light rim wherever the wall meets something other than wall. The sides of a narrow
          // passage are wall too.
          const solid = (ox: number, oy: number) => {
            const kind = tileAt(board, { x: x + ox, y: y + oy }).kind;
            if (kind === 'vent') return (oy !== 0) === this.liesFlat(board, x + ox, y + oy);
            return kind === 'wall' || kind === 'void';
          };
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            if (solid(dx, dy)) continue;
            const t = s * 0.1;
            this.rect(px + (dx > 0 ? s - t : 0), py + (dy > 0 ? s - t : 0), dx ? t : s, dy ? t : s, '#c9b29c');
          }
          // Fill in the notch where the rim turns a corner.
          for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            if (solid(dx, dy) || !solid(dx, 0) || !solid(0, dy)) continue;
            this.rect(px + (dx > 0 ? s * 0.9 : 0), py + (dy > 0 ? s * 0.9 : 0), s * 0.1, s * 0.1, '#c9b29c');
          }
          continue;
        }
        const kind = kindAt(board, state, { x, y });
        if (kind === 'wall') continue;
        const index = y * board.width + x;
        if (tile.kind === 'hidden' && !state.frozen.includes(index)) {
          this.image(kind === 'floor' ? 'hidden-lit' : 'hidden', px, py, s);
          continue;
        }
        if (kind === 'ice' && (tile.kind === 'pit' || tile.kind === 'hidden' || state.broken.includes(index))) {
          this.rect(px, py, s, s, '#1a0d08');
          this.frost(index, 'ice-bridge', px, py, s);
          continue;
        }
        if (kind === 'tunnel') {
          this.tunnel(board, x, y, s);
          continue;
        }
        if (kind === 'pit') {
          this.rect(px, py, s, s, '#1a0d08');
          // The far edge of the drop is visible where the floor ends above.
          if (kindAt(board, state, { x, y: y - 1 }) !== 'pit') this.rect(px, py, s, s * 0.22, '#4a2c1f');
          continue;
        }
        this.image((x * 7 + y * 3) % 5 === 0 ? 'floor-2' : 'floor-1', px, py, s);
        // Walls cast a short shadow onto the floor.
        if (tileAt(board, { x, y: y - 1 }).kind === 'wall') this.rect(px, py, s, s * 0.1, 'rgba(40, 18, 8, 0.3)');
        if (tileAt(board, { x: x - 1, y }).kind === 'wall') this.rect(px, py, s * 0.1, s, 'rgba(40, 18, 8, 0.3)');
        const mid = { x: px + s / 2, y: py + s / 2 };
        const solid = (ox: number, oy: number) => tileAt(board, { x: x + ox, y: y + oy }).kind === 'wall';
        if (kind === 'fire') {
          this.fire(x, y, s, now);
        } else if (kind === 'ice') {
          if (state.frozen.includes(index)) this.frost(index, 'ice', px, py, s);
          else this.image('ice', px, py, s);
        } else if (tile.kind === 'belt') {
          const frame = beltsRun(board, state) ? Math.floor((now / BELT_MS) * 8) % 4 : 0;
          this.turned(`belt-${frame}`, mid.x, mid.y, s, Math.atan2(DELTA[tile.dir].y, DELTA[tile.dir].x));
        } else if (tile.kind === 'receiver') {
          const lit = laserBeams(board, state).some((b) => b.x === x && b.y === y);
          this.image(`receiver-${tile.id}${lit ? '-lit' : ''}`, px, py, s);
        } else if (kind === 'crack') {
          this.image('crack', px, py, s);
        } else if (kind === 'vent') {
          this.passage(x, y, s, this.liesFlat(board, x, y));
        } else if (kind === 'shrinker') {
          this.image('shrinker', px, py, s);
        } else if (kind === 'teleport') {
          this.image('teleport', px, py, s);
          this.turned('teleport-swirl', mid.x, mid.y, s, now / 500);
        } else if (tile.kind === 'sensor') {
          this.image(`sensor-${tile.robot + 1}`, px, py, s);
        } else if (tile.kind === 'emitter') {
          this.turned(tile.blinking ? 'emitter-blink' : 'emitter', mid.x, mid.y, s, Math.atan2(DELTA[tile.dir].y, DELTA[tile.dir].x));
        } else if (tile.kind === 'radar') {
          this.image('radar', px, py, s);
        } else if (tile.kind === 'camera') {
          const dir = DELTA[cameraDir(board, state, tile.dir)];
          const aim = Math.atan2(dir.y, dir.x);
          const from = this.lenses.get(index) ?? aim;
          // The shorter way round, a little at a time.
          const angle = from + Math.atan2(Math.sin(aim - from), Math.cos(aim - from)) * 0.25;
          this.lenses.set(index, angle);
          this.turned(alarmed(board, state) ? 'camera-alert' : 'camera', mid.x, mid.y, s, angle);
        } else if (tile.kind === 'exit') {
          const open = isExitOpen(board, state);
          this.image(`exit-${tile.robot + 1}-${open ? 'on' : 'off'}`, px, py, s);
          if (open) this.glow(mid.x, mid.y, s * 0.6, '150, 255, 140', 0.25 + Math.sin(now / 300) * 0.1);
        } else if (tile.kind === 'hurdle') {
          // Turned a quarter when the way through runs up and down.
          this.turned('hurdle', mid.x, mid.y, s, solid(-1, 0) && solid(1, 0) ? Math.PI / 2 : 0);
        } else if (tile.kind === 'bench') {
          this.image('bench', px, py, s);
          const lying = state.benches.find((b) => b.x === x && b.y === y)!.module;
          if (lying !== 'none') this.image(`module-${lying}`, px + s * 0.22, py + s * 0.22, s * 0.56);
        } else if (tile.kind === 'tube') {
          const flat = ['tube', 'socket'].includes(tileAt(board, { x: x - 1, y }).kind) ||
            ['tube', 'socket'].includes(tileAt(board, { x: x + 1, y }).kind);
          this.image(flat ? 'tube-h' : 'tube-v', px, py, s);
        } else if (tile.kind === 'socket') {
          this.image('socket', px, py, s);
        } else if (tile.kind === 'button') {
          this.image(`button-${tile.id}${isPressed(board, state, tile.id) ? '-down' : ''}`, px, py, s);
        } else if (tile.kind === 'elevator') {
          this.elevator(tile.id, `${x},${y}`, px, py, s, isBelow(board, state, { x, y }));
        } else if (tile.kind === 'door') {
          this.door(board, tile.id, x, y, s, isDoorOpen(board, state, { x, y }));
        }
      }
    }

    // What the cameras see, red when that is a robot.
    const seen = alarmed(board, state);
    const pulse = Math.sin(now / (seen ? 90 : 400)) * 0.05;
    const color = seen ? `rgba(255, 60, 50, ${0.36 + pulse})` : `rgba(255, 226, 90, ${0.24 + pulse})`;
    for (const view of cameraViews(board, state)) this.cone(view, s, color);

    if (radarTime(board)) this.radar(board, state.sweep, sweeping, s, now, state.lost === 'radar');

    const cracking = crackingRobot(board, state);
    if (cracking) this.warn(cracking.x * s, cracking.y * s, s, crumbling, now);
    if (!state.lost) this.diedAt = 0;
    else this.diedAt ||= now;
    const dead = destroyed(board, state);
    if (!session.solved) this.wonAt = 0;
    else this.wonAt ||= now;
    // From 0 to 1 while the robots celebrate.
    const party = this.wonAt ? Math.max(0, Math.min((now - this.wonAt - ARRIVE_MS) / (WIN_MS - ARRIVE_MS), 1)) : 0;

    state.robots.forEach((robot, i) => {
      const target = magnetTarget(board, state, i);
      if (!target || !activeRobots.includes(i)) return;
      const d = DELTA[robot.dir];
      const from = this.shown.robots[i];
      ctx.strokeStyle = 'rgba(255, 90, 90, 0.75)';
      ctx.lineWidth = s * 0.08;
      ctx.setLineDash([s * 0.15, s * 0.12]);
      ctx.lineDashOffset = -now / 40;
      ctx.beginPath();
      ctx.moveTo((from.x + 0.5) * s, (from.y + 0.5) * s);
      ctx.lineTo((from.x + 0.5 + d.x * target.distance) * s, (from.y + 0.5 + d.y * target.distance) * s);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    for (const i of this.frosts.keys()) if (!state.frozen.includes(i)) this.frosts.delete(i);
    this.lantern(board, state, s);

    // A blinking laser that is about to light up flashes; its beam is not seen until then.
    if (warning > 0 && !state.lit && Math.floor(now / 90) % 2 === 0) {
      board.tiles.forEach((tile, i) => {
        if (tile.kind !== 'emitter' || !tile.blinking) return;
        const x = (i % board.width) + 0.5 + DELTA[tile.dir].x * 0.3;
        const y = Math.floor(i / board.width) + 0.5 + DELTA[tile.dir].y * 0.3;
        this.glow(x * s, y * s, s * 0.45, '255, 70, 70', 0.9);
      });
    }

    // A red beam with a hot core.
    for (const beam of laserBeams(board, state)) {
      if (tileAt(board, beam).kind === 'receiver') continue;
      this.beam(beam, s, s * (0.16 + Math.sin(now / 60) * 0.025), 'rgba(255, 59, 59, 0.75)');
      this.beam(beam, s, s * 0.05, '#ffe3e3');
    }

    for (const box of state.boxes) {
      const shown = this.shown.boxes.get(box.id)!;
      const at = this.warped(shown, s, now);
      this.box(board, state, box, at, s, now);
    }
    this.burning = this.burning.filter((b) => now - b.born < WARP_MS);
    for (const { box, from, to, born } of this.burning) {
      // Into the fire, and then gone.
      const t = (now - born) / WARP_MS;
      const slid = Math.min(t * 2.5, 1);
      const at = { x: from.x + (to.x - from.x) * slid, y: from.y + (to.y - from.y) * slid, k: 1 - Math.max(0, t - 0.4) / 0.6, spin: 0 };
      this.box(board, state, box, at, s, now);
      this.glow((to.x + 0.5) * s, (to.y + 0.5) * s, s * 0.8, '255, 150, 40', 0.7 * (1 - t));
    }

    this.drawDust(s, now);
    this.drawEchoes(s, now);

    // A carried robot is drawn last, small and on top of its carrier; otherwise the lower one is in front.
    [...state.robots.entries()]
      .sort(([, a], [, b]) => Number(a.carried) - Number(b.carried) || a.y - b.y)
      .forEach(([i, robot]) => {
        const shown = this.shown.robots[i];
        const at = this.warped(shown, s, now);
        const moving = !robot.carried && (shown.x !== robot.x || shown.y !== robot.y || !!shown.warp);
        // A belt carries a robot without its treads turning.
        const driving = moving && !shown.warp && shown.pace !== BELT_MS;
        if (driving && now - (this.dust.at(-1)?.born ?? 0) > 60) this.dust.push({ x: at.x, y: at.y, born: now });
        // Turn the shortest way round.
        const turn = Math.atan2(Math.sin(HEADINGS[robot.dir] - this.headings[i]), Math.cos(HEADINGS[robot.dir] - this.headings[i]));
        this.headings[i] += Math.sign(turn) * Math.min(Math.abs(turn), dt / 110);
        // Further away, and in the shade, down at tunnel level.
        const depth = (this.depths[i] = this.approach(this.depths[i], isBelow(board, state, robot) ? 1 : 0));
        const scale = ROBOT_SIZE * (robot.carried ? 0.55 : robot.small ? 0.65 : 1) * (1 - depth * (1 - BELOW_SIZE));
        const shake = cracking?.robot === i ? Math.sin(now / 22) * crumbling * 0.035 : 0;
        ctx.save();
        ctx.translate((at.x + 0.5 + shake) * s, (at.y + (robot.carried ? 0.15 : 0.5)) * s);
        // Two hops with a spin, and then up and away through the exit.
        const hop = party ? Math.abs(Math.sin(Math.min(party / 0.6, 1) * Math.PI * 2)) : 0;
        const gone = Math.max(0, (party - 0.65) / 0.35);
        const size = scale * at.k * (1 + hop * 0.3) * (1 - gone);
        ctx.scale(size, size);
        ctx.rotate(at.spin + Math.min(party / 0.6, 1) * Math.PI * 2);
        ctx.globalAlpha = (1 - depth * 0.3) * (1 - gone);
        // Rolling drives both treads the same way; turning drives them against each other.
        const spin = Math.abs(turn) > 0.05 ? Math.sign(turn) : 0;
        const roll = driving ? 1 : 0;
        this.treads[i] = [this.treads[i][0] + (dt / 45) * (spin || roll), this.treads[i][1] + (dt / 45) * (spin ? -spin : roll)];
        // The death starts when the robot has rolled into what kills it.
        const spot = state.lost === 'radar' ? SPOT_MS : 0;
        const death = dead.includes(i) && !moving ? Math.max(0, Math.min((now - this.diedAt - spot) / DEATH_MS, 1)) : 0;
        if (death > 0) this.death(state.lost!, robot, i, s, death, now);
        else this.robot(robot, i, this.headings[i], s, activeRobots.includes(i), now, driving);
        ctx.restore();
      });
    if (party) this.cheer(state, s, party);
    if (state.lost === 'radar') this.spotted(board, dead, s, now);
  }

  /** What a camera sees: a cone from the lens, cut short in each lane where something is in the way. */
  private cone(view: CameraView, s: number, color: string): void {
    const ctx = this.ctx;
    const ahead = DELTA[view.dir];
    const [x, y] = [(view.x + 0.5) * s, (view.y + 0.5) * s];
    // A point so many squares ahead of the camera and so many to its right.
    const at = (d: number, side: number): [number, number] => [x + (ahead.x * d - ahead.y * side) * s, y + (ahead.y * d + ahead.x * side) * s];
    ctx.save();
    ctx.beginPath();
    view.lanes.forEach((clear, i) => {
      if (!clear) return;
      const [ax, ay] = at(0.5, i - 1.5);
      const [bx, by] = at(clear + 0.5, i - 0.5);
      ctx.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(ax - bx), Math.abs(ay - by));
    });
    ctx.clip();
    ctx.fillStyle = color;
    ctx.beginPath();
    CONE.forEach(([d, side], i) => (i ? ctx.lineTo(...at(d, side)) : ctx.moveTo(...at(d, side))));
    ctx.fill();
    ctx.restore();
  }

  /** The radar beams, cut off where the radars' reach ends. What they cover is what is watched. */
  private radar(board: Session['board'], sweep: number, progress: number, s: number, now: number, alarm: boolean): void {
    const ctx = this.ctx;
    // It glides on between the turns, never more than half a turn from what the rules go by. Canvas
    // angles start to the right, not straight up.
    const middle = sweep * RADAR_TURN + RADAR_BEAM / 2 + (alarm ? 0 : (progress - 0.5) * RADAR_TURN) - 90;
    const [from, to] = [((middle - RADAR_BEAM / 2) * Math.PI) / 180, ((middle + RADAR_BEAM / 2) * Math.PI) / 180];
    // Red and blinking once it has seen someone.
    const strength = alarm && Math.floor(now / 110) % 2 ? 0.55 : 0.34;
    for (const at of radarPosts(board)) {
      const [x, y] = [(at.x + 0.5) * s, (at.y + 0.5) * s];
      const half = (RADAR_RANGE + 0.5) * s;
      ctx.save();
      ctx.beginPath();
      const [left, top] = [Math.max(x - half, s), Math.max(y - half, s)];
      ctx.rect(left, top, Math.min(x + half, (board.width - 1) * s) - left, Math.min(y + half, (board.height - 1) * s) - top);
      ctx.clip();
      ctx.fillStyle = alarm ? `rgba(255, 60, 50, ${strength})` : `rgba(140, 255, 170, ${strength})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, half * 1.5, from, to);
      ctx.fill();
      // The leading edge.
      ctx.strokeStyle = alarm ? 'rgba(255, 120, 110, 0.9)' : 'rgba(210, 255, 220, 0.9)';
      ctx.lineWidth = s * 0.07;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(to) * half * 1.5, y + Math.sin(to) * half * 1.5);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** One ring that spreads from each robot the radars have just reached, and fades. */
  private drawEchoes(s: number, now: number): void {
    this.echoes = this.echoes.filter((e) => now - e.born < ECHO_MS);
    const ctx = this.ctx;
    for (const { robot, born } of this.echoes) {
      const at = this.shown.robots[robot];
      const t = Math.max(0, (now - born) / ECHO_MS);
      ctx.strokeStyle = `rgba(190, 255, 200, ${0.8 * (1 - t)})`;
      ctx.lineWidth = s * 0.06;
      ctx.beginPath();
      ctx.arc((at.x + 0.5) * s, (at.y + 0.5) * s, s * (0.35 + 0.4 * t), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** A beam from the nearest radar to each robot it has seen, and a ring closing on it. */
  private spotted(board: Session['board'], seen: number[], s: number, now: number): void {
    const ctx = this.ctx;
    const t = (now - this.diedAt) / SPOT_MS;
    if (t >= 1.4) return;
    ctx.save();
    ctx.globalAlpha = t < 1 ? 1 : 1 - (t - 1) / 0.4;
    ctx.strokeStyle = '#ff3c32';
    for (const i of seen) {
      const robot = this.shown.robots[i];
      const far = (p: Pos) => Math.hypot(p.x - robot.x, p.y - robot.y);
      const [post] = radarPosts(board).sort((a, b) => far(a) - far(b));
      const [x, y] = [(robot.x + 0.5) * s, (robot.y + 0.5) * s];
      ctx.lineWidth = s * 0.1;
      ctx.beginPath();
      ctx.moveTo((post.x + 0.5) * s, (post.y + 0.5) * s);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, s * (0.5 + 0.7 * Math.max(0, 1 - t * 2)), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Rings and sparks in each robot's colour, around its exit. */
  private cheer(state: Session['state'], s: number, t: number): void {
    const ctx = this.ctx;
    state.robots.forEach((robot, i) => {
      const [x, y] = [(robot.x + 0.5) * s, (robot.y + 0.5) * s];
      const color = CHEER[i];
      for (const delay of [0, 0.25, 0.5]) {
        const age = (t - delay) / 0.5;
        if (age <= 0 || age >= 1) continue;
        ctx.globalAlpha = 1 - age;
        ctx.strokeStyle = color;
        ctx.lineWidth = s * 0.09;
        ctx.beginPath();
        ctx.arc(x, y, s * (0.3 + age * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let n = 0; n < 14; n++) {
        const angle = (n / 14) * Math.PI * 2 + i;
        const out = s * (0.3 + t * (1 + (n % 3) * 0.45));
        ctx.globalAlpha = 1 - t * t;
        ctx.fillStyle = n % 2 ? color : '#fff3b0';
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * out, y + Math.sin(angle) * out + t * t * s * 0.6, s * 0.06, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  /** A narrow passage runs sideways unless it has walls on its left and right. */
  private liesFlat(board: Session['board'], x: number, y: number): boolean {
    const wall = (dx: number) => tileAt(board, { x: x + dx, y }).kind === 'wall';
    return !(wall(-1) && wall(1));
  }

  /** Stone narrows the floor to a gap that only a small robot gets through. */
  private passage(x: number, y: number, s: number, flat: boolean): void {
    const ctx = this.ctx;
    const stone = sprite('wall');
    ctx.save();
    ctx.translate((x + 0.5) * s, (y + 0.5) * s);
    this.rect(-s / 2, -s / 2, s, s, 'rgba(30, 12, 4, 0.18)');
    if (!flat) ctx.rotate(Math.PI / 2);
    for (const side of [0, 1]) {
      const top = side ? s / 4 : -s / 2;
      if (stone) ctx.drawImage(stone, (x % 2) * 256, (y % 2) * 256 + side * 192, 256, 64, -s / 2, top, s, s / 4);
      // Rims along the gap and at both ends.
      this.rect(-s / 2, side ? top : top + s * 0.15, s, s * 0.1, '#c9b29c');
      for (const end of [-s / 2, s * 0.4]) this.rect(end, top, s * 0.1, s / 4, '#c9b29c');
    }
    this.rect(-s / 2, -s / 4, s, s * 0.07, 'rgba(40, 18, 8, 0.35)');
    ctx.restore();
  }

  /** Flickering flames on scorched floor, with sparks flying off. */
  private fire(x: number, y: number, s: number, now: number): void {
    const ctx = this.ctx;
    const mid = { x: (x + 0.5) * s, y: (y + 0.5) * s };
    const frame = Math.floor(now / 70 + x * 5 + y * 3) % 12;
    this.image(`fire-${frame}`, x * s, y * s, s);
    this.glow(mid.x, mid.y, s * 0.85, '255, 140, 40', 0.22 + Math.sin(now / 97 + x) * 0.06 + Math.sin(now / 41 + y) * 0.04);
    for (let i = 0; i < 5; i++) {
      const age = (now / (620 + i * 90) + i * 0.37 + x * 0.21) % 1;
      const angle = i * 2.4 + Math.floor(now / (620 + i * 90) + i * 0.37) * 1.7;
      const out = s * (0.15 + age * 0.45);
      ctx.fillStyle = `rgba(255, ${Math.round(230 - age * 140)}, 90, ${1 - age})`;
      ctx.beginPath();
      ctx.arc(mid.x + Math.cos(angle) * out, mid.y + Math.sin(angle) * out, s * 0.035 * (1 - age * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** The cracks widen and the edge glows while a floor is about to give way. */
  private warn(x: number, y: number, s: number, progress: number, now: number): void {
    const ctx = this.ctx;
    ctx.globalAlpha = Math.min(1, 0.25 + progress);
    this.image('crack-wide', x + Math.sin(now / 25) * progress * s * 0.03, y, s);
    ctx.globalAlpha = progress * (0.6 + Math.sin(now / 70) * 0.4);
    ctx.strokeStyle = '#ff6a3d';
    ctx.lineWidth = s * 0.08;
    ctx.strokeRect(x + s * 0.04, y + s * 0.04, s * 0.92, s * 0.92);
    ctx.globalAlpha = 1;
  }

  /** In a passage, two leaves that slide into the posts at its ends; out in the open, a sinking block. */
  private door(board: Session['board'], id: string, x: number, y: number, s: number, open: boolean): void {
    const ctx = this.ctx;
    const key = `${x},${y}`;
    const goal = open ? 1 : 0;
    const was = this.doors.get(key) ?? goal;
    const now = was + Math.sign(goal - was) * Math.min(Math.abs(goal - was), this.frameTime / 220);
    this.doors.set(key, now);
    const px = x * s;
    const py = y * s;
    // Walls above and below mean that the passage runs sideways and the door stands upright.
    const solid = (dx: number, dy: number) => tileAt(board, { x: x + dx, y: y + dy }).kind === 'wall';
    const upright = solid(0, -1) && solid(0, 1);
    if (!upright && !(solid(-1, 0) && solid(1, 0))) {
      // Reachable from several sides: a block that sinks into the floor.
      this.image(`door-${id}-sunk`, px, py, s);
      if (now < 1) {
        const size = s * (1 - now * 0.45);
        ctx.globalAlpha = 1 - now;
        this.image(`door-${id}-block`, px + (s - size) / 2, py + (s - size) / 2, size);
        ctx.globalAlpha = 1;
      }
      return;
    }
    const way = upright ? 'v' : 'h';
    const slide = now * s * 0.38;
    this.image(`door-${id}-track-${way}`, px, py, s);
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, s, s);
    ctx.clip();
    const [dx, dy] = way === 'v' ? [0, slide] : [slide, 0];
    // Turned a quarter, the first leaf ends up on the right.
    const sign = way === 'v' ? 1 : -1;
    this.image(`door-${id}-leaf-${way}`, px - dx * sign, py - dy * sign, s);
    this.image(`door-${id}-leaf2-${way}`, px + dx * sign, py + dy * sign, s);
    ctx.restore();
    this.image(`door-${id}-post-${way}`, px, py, s);
    ctx.globalAlpha = 1 - now;
    this.image(`door-${id}-tag`, px, py, s);
    ctx.globalAlpha = 1;
  }

  /** A drawing turned around its own centre. */
  private turned(name: string, x: number, y: number, size: number, angle: number): void {
    this.ctx.save();
    this.ctx.translate(x, y);
    this.ctx.rotate(angle);
    this.image(name, -size / 2, -size / 2, size);
    this.ctx.restore();
  }

  private image(name: string, x: number, y: number, size: number): void {
    const img = sprite(name);
    if (img) this.ctx.drawImage(img, x, y, size, size);
  }

  private glow(x: number, y: number, radius: number, rgb: string, alpha: number): void {
    const gradient = this.ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  private drawDust(s: number, now: number): void {
    const LIFE = 350;
    this.dust = this.dust.filter((puff) => now - puff.born < LIFE);
    for (const puff of this.dust) {
      const age = (now - puff.born) / LIFE;
      this.ctx.fillStyle = `rgba(245, 222, 195, ${0.45 * (1 - age)})`;
      for (const side of [-1, 1]) {
        this.ctx.beginPath();
        this.ctx.arc((puff.x + 0.5 + side * (0.2 + age * 0.15)) * s, (puff.y + 0.82 - age * 0.1) * s, s * (0.05 + age * 0.08), 0, Math.PI * 2);
        this.ctx.fill();
      }
    }
  }

  /**
   * The robot under a finger, given in canvas coordinates. The target is at least 48 px wide, since
   * tiles get small on a phone. A carried robot cannot do anything, so its carrier is picked.
   */
  robotNear(px: number, py: number): number | null {
    const { x, y, size } = this.layout;
    let best: number | null = null;
    let reach = Math.max(size * 0.7, 24);
    this.session?.state.robots.forEach((robot, i) => {
      const distance = Math.hypot(px - x - (robot.x + 0.5) * size, py - y - (robot.y + 0.5) * size);
      if (!robot.carried && distance <= reach) {
        best = i;
        reach = distance;
      }
    });
    return best;
  }

  /** The grid square under a finger, given in canvas coordinates. */
  tileUnder(px: number, py: number): Pos | null {
    const { x, y, size } = this.layout;
    const board = this.session?.board;
    if (!board || !size) return null;
    const tile = { x: Math.floor((px - x) / size), y: Math.floor((py - y) / size) };
    return tileAt(board, tile).kind === 'void' ? null : tile;
  }

  /**
   * Sets the time per square for what moves next. The step a press begins with rolls until the
   * repeat takes over, and a belt takes its whole tick, so that both carry on without a stop.
   */
  pace(ms: number): void {
    this.nextPace = ms;
  }

  /** The direction was let go before it repeated: finish the step at the ordinary speed. */
  hurry(): void {
    for (const p of [...this.shown.robots, ...this.shown.boxes.values()]) {
      if (p.pace === HOLD_MS) p.pace = STEP_MS;
    }
    this.nextPace = STEP_MS;
  }

  /** The robots that are still on their way to where they are. */
  rolling(state: Session['state']): number[] {
    return [0, 1].filter((i) => {
      const [shown, robot] = [this.shown.robots[i], state.robots[i]];
      return !!shown && !robot.carried && (shown.x !== robot.x || shown.y !== robot.y);
    });
  }

  /** Rings round the robots that a radar has heard of, but not seen. */
  echo(robots: number[], now: number): void {
    for (const robot of robots) this.echoes.push({ robot, born: now });
  }

  /** Puts everything where it is, as when a level is started over. */
  reset(): void {
    this.session = null;
    this.echoes = [];
  }

  /** Moves the drawn pieces towards where they really are. */
  private follow(board: Session['board'], state: Session['state'], dt: number, now: number): void {
    state.robots.forEach((robot, i) => this.glide(board, this.shown.robots[i], robot, dt, now));
    const left = new Map(this.shown.boxes);
    for (const box of state.boxes) {
      const shown = left.get(box.id);
      left.delete(box.id);
      // A restart brings back a box that had burnt up.
      if (shown) this.glide(board, shown, box, dt, now);
      else this.shown.boxes.set(box.id, { x: box.x, y: box.y });
    }
    // A box that is gone went into the fire that has just gone out.
    const fire = state.doused.find((n) => !this.doused.includes(n));
    for (const [id, from] of left) {
      this.shown.boxes.delete(id);
      if (fire === undefined) continue;
      const to = { x: fire % board.width, y: Math.floor(fire / board.width) };
      this.burning.push({ box: { id, ...from, cell: false, glass: false }, from, to, born: now });
    }
    this.doused = state.doused;
    this.nextPace = STEP_MS;
  }

  private glide(board: Session['board'], p: Shown, t: Pos, dt: number, now: number): void {
    const dx = Math.abs(t.x - p.x);
    const dy = Math.abs(t.y - p.y);
    if (p.to?.x !== t.x || p.to.y !== t.y) {
      const pad = (at: Pos) => tileAt(board, at).kind === 'teleport';
      const from = p.to ?? p;
      if (pad(from) && pad(t) && Math.abs(t.x - from.x) + Math.abs(t.y - from.y) > 1) {
        p.warp = { from: { x: from.x, y: from.y }, born: now };
        Object.assign(p, { x: t.x, y: t.y });
      }
      p.to = { x: t.x, y: t.y };
      // Ice and pistons send things several squares, which keep the ordinary speed.
      p.pace = dx + dy > 1.25 ? STEP_MS : this.nextPace;
    }
    // A restart can jump far; snap instead of sliding through walls. Ice and pistons go straight.
    if (dx > 0.01 && dy > 0.01 && dx + dy > 1.5) Object.assign(p, { x: t.x, y: t.y });
    const max = dt / (p.pace ?? STEP_MS); // tiles per frame
    p.x += Math.max(-max, Math.min(max, t.x - p.x));
    p.y += Math.max(-max, Math.min(max, t.y - p.y));
  }

  /** Where and how large to draw a piece that may be on its way through a teleport. */
  private warped(p: Shown, s: number, now: number): Pos & { k: number; spin: number } {
    const t = p.warp ? (now - p.warp.born) / WARP_MS : 1;
    if (t >= 1) {
      p.warp = undefined;
      return { x: p.x, y: p.y, k: 1, spin: 0 };
    }
    // Vanishes on the first pad, then appears on the second, with a ring of light at each.
    const at = t < 0.5 ? p.warp!.from : p;
    const k = Math.abs(1 - 2 * t);
    const ctx = this.ctx;
    ctx.strokeStyle = `rgba(120, 230, 255, ${1 - k})`;
    ctx.lineWidth = s * 0.08;
    ctx.beginPath();
    ctx.arc((at.x + 0.5) * s, (at.y + 0.5) * s, s * (0.15 + 0.45 * k), 0, Math.PI * 2);
    ctx.stroke();
    return { x: at.x, y: at.y, k, spin: (1 - k) * Math.PI * 2 };
  }

  private box(board: Session['board'], state: Session['state'], box: Box, at: Pos & { k: number; spin: number }, s: number, now: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate((at.x + 0.5) * s, (at.y + 0.5) * s);
    ctx.scale(at.k, at.k);
    ctx.rotate(at.spin);
    const [px, py] = [-s / 2, -s / 2];
    if (box.cell) {
      const seated = tileAt(board, box).kind === 'socket';
      if (seated) this.glow(0, 0, s * 0.7, '180, 255, 120', 0.3 + Math.sin(now / 250) * 0.12);
      this.image(seated ? 'cell-lit' : 'cell', px + s * 0.05, py, s * 0.9);
    } else if (box.mirror) {
      // It swings round to its new lean.
      const goal = box.mirror === '/' ? 0 : Math.PI / 2;
      const from = this.leans[box.id] ?? goal;
      const lean = (this.leans[box.id] = from + Math.sign(goal - from) * Math.min(Math.abs(goal - from), this.frameTime / 120));
      this.turned('mirror', 0, 0, s * 0.92, lean);
    } else if (box.glass) {
      this.image('glass', px + s * 0.04, py + s * 0.03, s * 0.92);
    } else {
      this.image('crate', px + s * 0.04, py + s * 0.03, s * 0.92);
    }
    ctx.restore();
  }

  private beam(beam: Beam, s: number, thick: number, color: string): void {
    const [cx, cy] = [(beam.x + 0.5) * s, (beam.y + 0.5) * s];
    if (beam.half) {
      // From the middle of a mirror square to one of its sides.
      const d = DELTA[beam.half];
      const [ex, ey] = [cx + (d.x * s) / 2, cy + (d.y * s) / 2];
      this.rect(Math.min(cx, ex) - (d.x ? 0 : thick / 2), Math.min(cy, ey) - (d.y ? 0 : thick / 2), d.x ? s / 2 : thick, d.y ? s / 2 : thick, color);
    } else if (beam.horizontal) this.rect(beam.x * s, cy - thick / 2, s, thick, color);
    else this.rect(cx - thick / 2, beam.y * s, thick, s, color);
  }

  /** Warm light on the squares that lanterns reach, fading in and out. */
  private lantern(board: Session['board'], state: Session['state'], s: number): void {
    const lit = new Set(lanternLight(board, state).map((p) => `${p.x},${p.y}`));
    for (const key of new Set([...lit, ...this.glows.keys()])) {
      const from = this.glows.get(key) ?? 0;
      const to = lit.has(key) ? 1 : 0;
      const level = from + Math.sign(to - from) * Math.min(Math.abs(to - from), this.frameTime / 250);
      if (level <= 0) {
        this.glows.delete(key);
        continue;
      }
      this.glows.set(key, level);
      const [x, y] = key.split(',').map(Number);
      this.rect(x * s, y * s, s, s, `rgba(255, 212, 92, ${level * 0.22})`);
    }
  }

  /** Ice spreading over a square that has just been frozen, with a white flash. */
  private frost(index: number, name: string, px: number, py: number, s: number): void {
    const level = Math.min(1, (this.frosts.get(index) ?? 0) + this.frameTime / 350);
    this.frosts.set(index, level);
    this.ctx.globalAlpha = level;
    this.image(name, px, py, s);
    this.ctx.globalAlpha = 1;
    if (level < 1) this.rect(px, py, s, s, `rgba(255, 255, 255, ${(1 - level) * 0.6})`);
  }

  private elevator(id: string, key: string, px: number, py: number, s: number, down: boolean): void {
    const goal = down ? 1 : 0;
    const depth = this.approach(this.elevators.get(key) ?? goal, goal);
    this.elevators.set(key, depth);
    if (depth > 0) this.image(`elevator-${id}-down`, px, py, s);
    if (depth === 1) return;
    // The platform sinks away into the shaft that the lowered drawing shows.
    const size = s * (1 - depth * 0.28);
    this.ctx.globalAlpha = 1 - depth;
    this.image(`elevator-${id}`, px + (s - size) / 2, py + (s - size) / 2 + s * depth * 0.05, size);
    this.ctx.globalAlpha = 1;
  }

  /** One frame's step towards going fully up or down. */
  private approach(from: number, to: number): number {
    return from + Math.sign(to - from) * Math.min(Math.abs(to - from), this.frameTime / ELEVATOR_MS);
  }

  /** A channel under the wall, open at the top so that whoever is in it can be seen. */
  private tunnel(board: Session['board'], x: number, y: number, s: number): void {
    const [px, py] = [x * s, y * s];
    const joins = (dx: number) => ['tunnel', 'elevator'].includes(tileAt(board, { x: x + dx, y }).kind);
    const flat = joins(-1) || joins(1);
    this.rect(px, py, s, s, '#3d332e');
    this.rect(flat ? px : px + s * 0.1, flat ? py + s * 0.1 : py, flat ? s : s * 0.8, flat ? s * 0.8 : s, '#1a0d08');
    // Grating across it.
    for (const at of [0.17, 0.5, 0.83]) {
      this.rect(flat ? px + s * (at - 0.03) : px + s * 0.1, flat ? py + s * 0.1 : py + s * (at - 0.03), flat ? s * 0.06 : s * 0.8, flat ? s * 0.8 : s * 0.06, '#4a3b36');
    }
  }

  /** Draws around the origin. */
  private robot(robot: Robot, i: number, heading: number, s: number, active: boolean, now: number, moving: boolean): void {
    const ctx = this.ctx;
    // Shadow and, for a steered robot, a ring around it.
    ctx.fillStyle = 'rgba(30, 12, 4, 0.35)';
    ctx.beginPath();
    ctx.arc(s * 0.04, s * 0.07, s * 0.38, 0, Math.PI * 2);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = s * 0.05;
      ctx.beginPath();
      ctx.arc(0, 0, s * (0.46 + Math.sin(now / 220) * 0.012), 0, Math.PI * 2);
      ctx.stroke();
    }
    // Breathing while idle; rolling stretches the body a little.
    const stretch = moving ? Math.sin(now / 45) * 0.025 : Math.sin(now / 420 + i * 2) * 0.015;
    // Now and then they blink, not both at once.
    const blink = (now + i * 1700) % 3400 < 130 ? '-blink' : '';
    ctx.save();
    ctx.rotate(heading);
    // The drawing faces down, so its right-hand tread is the robot's left one.
    for (const [side, offset] of [[1, s * 0.633], [0, 0]]) {
      const frame = ((Math.floor(this.treads[i][side]) % 4) + 4) % 4;
      this.image(`tread-${frame}`, -s / 2 + offset, -s / 2, s);
    }
    ctx.scale(1 - stretch, 1 + stretch);
    this.image(`robot-${i + 1}${blink}`, -s / 2, -s / 2, s);
    ctx.restore();
    // The number and the module stay upright.
    this.label(String(i + 1), 0, s * 0.01, s * 0.18, '#3a2418');
    if (robot.module !== 'none') this.image(`module-${robot.module}`, s * 0.1, -s * 0.46, s * 0.38);
  }

  /** The end of a robot, drawn around the origin. `t` runs from 0 to 1. */
  private death(cause: 'fire' | 'laser' | 'fall' | 'radar', robot: Robot, i: number, s: number, t: number, now: number): void {
    const ctx = this.ctx;
    const circle = (x: number, y: number, r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(r, 0), 0, Math.PI * 2);
      ctx.fill();
    };
    const body = (scale: number, angle: number, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      this.image('tread-0', -s / 2 + s * 0.633, -s / 2, s);
      this.image('tread-0', -s / 2, -s / 2, s);
      this.image(`robot-${i + 1}-blink`, -s / 2, -s / 2, s);
      ctx.restore();
    };
    const heading = HEADINGS[robot.dir];

    if (cause === 'fall') {
      // Spinning away into the dark, with dust around the edge of the hole.
      body(1 - t * 0.95, heading + t * t * 9, 1 - t * t);
      for (let n = 0; n < 8; n++) {
        const a = n * 0.785;
        circle(Math.cos(a) * s * (0.35 + t * 0.35), Math.sin(a) * s * (0.35 + t * 0.35), s * 0.09 * (1 - t), `rgba(245, 222, 195, ${0.6 * (1 - t)})`);
      }
    } else if (cause === 'fire') {
      // Trembling, blackened and finally ash, with flames on top and smoke rising.
      const left = 1 - Math.max(0, t - 0.45) / 0.55;
      body(0.4 + left * 0.6, heading + Math.sin(now / 25) * 0.12 * (1 - t), left);
      circle(0, 0, s * (0.34 - t * 0.1), `rgba(25, 12, 8, ${Math.min(t * 1.6, 0.85)})`);
      this.image(`fire-${Math.floor(now / 60) % 12}`, -s * 0.55 * left, -s * 0.55 * left, s * 1.1 * left);
      for (let n = 0; n < 6; n++) {
        const age = t * 1.8 - n * 0.13;
        if (age > 0 && age < 1) circle(Math.sin(n * 2.3) * s * 0.3 * age, -s * 0.8 * age, s * (0.08 + age * 0.16), `rgba(70, 60, 55, ${0.55 * (1 - age)})`);
      }
    } else {
      // Zapped: it flashes, then bursts into its parts over a scorch mark.
      if (t < 0.35) {
        body(1 + t * 0.3, heading + Math.sin(now / 12) * 0.15, 1);
        if (Math.floor(now / 60) % 2) circle(0, 0, s * 0.4, 'rgba(255, 240, 240, 0.8)');
      } else {
        const burst = (t - 0.35) / 0.65;
        circle(0, 0, s * 0.32, 'rgba(30, 12, 8, 0.6)');
        const out = s * (0.2 + burst * 0.7);
        for (const [n, angle] of [[0, 0.3], [1, 3.5]]) {
          ctx.save();
          ctx.globalAlpha = 1 - burst;
          ctx.translate(Math.cos(angle) * out, Math.sin(angle) * out);
          ctx.rotate(burst * 7 * (n ? -1 : 1));
          this.image('tread-0', -s * 0.18, -s / 2, s);
          ctx.restore();
        }
        for (let n = 0; n < 10; n++) {
          const a = n * 2.4;
          const far = out * (0.6 + (n % 3) * 0.35);
          ctx.globalAlpha = 1 - burst;
          this.rect(Math.cos(a) * far - s * 0.04, Math.sin(a) * far - s * 0.04, s * 0.08, s * 0.08, n % 2 ? ['#ff9f43', '#4dd4c6'][i] : '#fff1d6');
          ctx.globalAlpha = 1;
        }
        circle(0, 0, s * 0.45 * (1 - burst * 3), '#ffffff');
      }
    }
  }

  private rect(x: number, y: number, w: number, h: number, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }

  private label(text: string, x: number, y: number, size: number, color: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }
}
