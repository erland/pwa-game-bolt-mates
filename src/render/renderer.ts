import { DELTA, isDoorOpen, isExitOpen, isPressed, kindAt, laserBeams, magnetTarget, tileAt } from '../core/rules';
import type { Session } from '../core/session';
import type { Pos, Robot } from '../core/types';
import { sprite } from './sprites';

export const ROBOT_COLORS = ['#ff9f43', '#4dd4c6'];
const DOOR_COLORS: Record<string, string> = { a: '#e8c547', b: '#c084fc', c: '#60a5fa', d: '#f472b6' };

/** How far a drawing that faces down has to turn to face each way. */
const HEADINGS = { down: 0, left: Math.PI / 2, up: Math.PI, right: -Math.PI / 2 };

/** Narrow enough to roll through an open door without touching its posts. */
const ROBOT_SIZE = 0.82;

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  /** Positions as drawn; they glide towards the real grid positions. */
  private shown: { robots: Pos[]; boxes: Pos[] } = { robots: [], boxes: [] };
  private session: Session | null = null;
  private last = 0;
  /** The way each robot is drawn facing, in radians; it turns towards the real direction. */
  private headings: number[] = [];
  /** How far each robot's left and right tread have rolled, in animation frames. */
  private treads: [number, number][] = [];
  /** How far each door has slid open, 0 to 1, by tile. */
  private doors = new Map<string, number>();
  private frameTime = 0;
  /** Puffs of dust behind robots that are rolling. */
  private dust: { x: number; y: number; born: number }[] = [];
  /** Where the board was last drawn inside the canvas, in CSS pixels. */
  private layout = { x: 0, y: 0, size: 0 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  draw(session: Session, activeRobots: number[], now: number): void {
    const dt = Math.min(now - this.last, 50);
    this.last = now;
    this.frameTime = dt;
    const { board, state } = session;
    if (session !== this.session) {
      this.session = session;
      this.shown = { robots: state.robots.map((p) => ({ ...p })), boxes: state.boxes.map((p) => ({ ...p })) };
      this.dust = [];
      this.treads = state.robots.map(() => [0, 0]);
      this.doors.clear();
      this.headings = state.robots.map((r) => HEADINGS[r.dir]);
    }
    // Ice does the same to robots.
    this.glide(this.shown.robots, state.robots, dt, true);
    // A piston sends a box many tiles in a straight line, which should be seen.
    this.glide(this.shown.boxes, state.boxes, dt, true);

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
          // A light rim wherever the wall meets something other than wall.
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            const next = tileAt(board, { x: x + dx, y: y + dy }).kind;
            if (next === 'wall' || next === 'void') continue;
            const t = s * 0.1;
            this.rect(px + (dx > 0 ? s - t : 0), py + (dy > 0 ? s - t : 0), dx ? t : s, dy ? t : s, '#c9b29c');
          }
          // Fill in the notch where the rim turns a corner.
          for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const solid = (ox: number, oy: number) => ['wall', 'void'].includes(tileAt(board, { x: x + ox, y: y + oy }).kind);
            if (solid(dx, dy) || !solid(dx, 0) || !solid(0, dy)) continue;
            this.rect(px + (dx > 0 ? s * 0.9 : 0), py + (dy > 0 ? s * 0.9 : 0), s * 0.1, s * 0.1, '#c9b29c');
          }
          continue;
        }
        const kind = kindAt(board, state, { x, y });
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
        const circle = (r: number, color: string, width = 0) => {
          ctx.beginPath();
          ctx.arc(mid.x, mid.y, s * r, 0, Math.PI * 2);
          if (width) {
            ctx.strokeStyle = color;
            ctx.lineWidth = s * width;
            ctx.stroke();
          } else {
            ctx.fillStyle = color;
            ctx.fill();
          }
        };
        if (kind === 'fire') {
          this.rect(px + 1, py + 1, s - 2, s - 2, '#5c1f14');
          const flicker = Math.sin(now / 120 + x * 3 + y) * 0.04;
          this.label('▲', mid.x - s * 0.18, mid.y + s * 0.1, s * (0.5 + flicker), '#ff6b35');
          this.label('▲', mid.x + s * 0.18, mid.y + s * 0.1, s * (0.5 - flicker), '#ff6b35');
          this.label('▲', mid.x, mid.y, s * (0.7 + flicker), '#ffc43d');
        } else if (kind === 'ice') {
          this.rect(px + 1, py + 1, s - 2, s - 2, '#9fcde6');
          this.rect(px + s * 0.2, py + s * 0.25, s * 0.35, s * 0.07, '#e8f7ff');
          this.rect(px + s * 0.45, py + s * 0.65, s * 0.35, s * 0.07, '#e8f7ff');
        } else if (kind === 'crack') {
          ctx.strokeStyle = '#8a93ab';
          ctx.lineWidth = s * 0.05;
          ctx.beginPath();
          for (const [ax, ay, bx, by] of [[0.1, 0.3, 0.45, 0.5], [0.45, 0.5, 0.6, 0.15], [0.45, 0.5, 0.55, 0.9], [0.55, 0.65, 0.9, 0.55]]) {
            ctx.moveTo(px + s * ax, py + s * ay);
            ctx.lineTo(px + s * bx, py + s * by);
          }
          ctx.stroke();
        } else if (kind === 'vent') {
          this.rect(px, py, s, s, '#3b4254');
          for (let k = 0; k < 3; k++) this.rect(px, py + s * (0.3 + k * 0.16), s, s * 0.08, '#0d0f14');
        } else if (kind === 'shrinker') {
          this.rect(px + s * 0.08, py + s * 0.08, s * 0.84, s * 0.84, '#6d3fa0');
          this.label('⇲', mid.x, mid.y, s * 0.65, '#f0dcff');
        } else if (kind === 'teleport') {
          circle(0.38, '#35d0ff', 0.07);
          circle(0.22 + Math.sin(now / 260) * 0.03, '#35d0ff', 0.05);
          circle(0.08, '#d8f6ff');
        } else if (kind === 'sensor' && tile.kind === 'sensor') {
          this.rect(px + s * 0.1, py + s * 0.1, s * 0.8, s * 0.8, ROBOT_COLORS[tile.robot]);
          this.rect(px + s * 0.2, py + s * 0.2, s * 0.6, s * 0.6, '#5b4438');
          this.label('D', mid.x, mid.y, s * 0.42, DOOR_COLORS.d);
        } else if (tile.kind === 'emitter') {
          const d = DELTA[tile.dir];
          this.rect(px, py, s, s, '#3b4254');
          circle(0.26, '#14171f');
          this.rect(mid.x + d.x * s * 0.3 - s * 0.12, mid.y + d.y * s * 0.3 - s * 0.12, s * 0.24, s * 0.24, '#ff3b3b');
        }
        if (tile.kind === 'exit') {
          const open = isExitOpen(board, state);
          this.image(open ? 'exit-on' : 'exit-off', px, py, s);
          if (open) this.glow(mid.x, mid.y, s * 0.6, '150, 255, 140', 0.25 + Math.sin(now / 300) * 0.1);
        } else if (tile.kind === 'hurdle') {
          // A low striped bar across the way through.
          const across = tileAt(board, { x: x - 1, y }).kind !== 'wall';
          for (let k = 0; k < 6; k++) {
            const color = k % 2 ? '#14171f' : '#ffe066';
            if (across) this.rect(px + s * 0.36, py + (s * k) / 6, s * 0.28, s / 6, color);
            else this.rect(px + (s * k) / 6, py + s * 0.36, s / 6, s * 0.28, color);
          }
        } else if (tile.kind === 'bench') {
          this.rect(px + s * 0.08, py + s * 0.08, s * 0.84, s * 0.84, '#5a4a7a');
          const lying = state.benches.find((b) => b.x === x && b.y === y)!.module;
          if (lying !== 'none') this.image(`module-${lying}`, px + s * 0.18, py + s * 0.18, s * 0.64);
        } else if (tile.kind === 'tube') {
          const flat = ['tube', 'socket'].includes(tileAt(board, { x: x - 1, y }).kind) ||
            ['tube', 'socket'].includes(tileAt(board, { x: x + 1, y }).kind);
          this.image(flat ? 'tube-h' : 'tube-v', px, py, s);
        } else if (tile.kind === 'socket') {
          this.image('socket', px, py, s);
        } else if (tile.kind === 'button') {
          this.image(`button-${tile.id}${isPressed(board, state, tile.id) ? '-down' : ''}`, px, py, s);
        } else if (tile.kind === 'door') {
          this.door(board, tile.id, x, y, s, isDoorOpen(board, state, { x, y }));
        }
      }
    }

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

    for (const beam of laserBeams(board, state)) {
      const thick = s * (0.12 + Math.sin(now / 60) * 0.02);
      if (beam.horizontal) this.rect(beam.x * s, (beam.y + 0.5) * s - thick / 2, s, thick, 'rgba(255, 59, 59, 0.85)');
      else this.rect((beam.x + 0.5) * s - thick / 2, beam.y * s, thick, s, 'rgba(255, 59, 59, 0.85)');
    }

    // A crate burnt up in a fire takes its drawn position with it.
    this.shown.boxes.length = state.boxes.length;
    for (const [i, box] of this.shown.boxes.entries()) {
      const px = box.x * s;
      const py = box.y * s;
      if (state.boxes[i].cell) {
        const seated = tileAt(board, state.boxes[i]).kind === 'socket';
        if (seated) this.glow((box.x + 0.5) * s, (box.y + 0.5) * s, s * 0.7, '180, 255, 120', 0.3 + Math.sin(now / 250) * 0.12);
        this.image(seated ? 'cell-lit' : 'cell', px + s * 0.05, py, s * 0.9);
      } else if (state.boxes[i].glass) {
        this.rect(px + s * 0.1, py + s * 0.1, s * 0.8, s * 0.8, 'rgba(190, 235, 255, 0.35)');
        ctx.strokeStyle = '#d8f6ff';
        ctx.lineWidth = s * 0.07;
        ctx.strokeRect(px + s * 0.14, py + s * 0.14, s * 0.72, s * 0.72);
      } else {
        this.image('crate', px + s * 0.04, py + s * 0.03, s * 0.92);
      }
    }

    this.drawDust(s, now);

    // A carried robot is drawn last, small and on top of its carrier; otherwise the lower one is in front.
    [...state.robots.entries()]
      .sort(([, a], [, b]) => Number(a.carried) - Number(b.carried) || a.y - b.y)
      .forEach(([i, robot]) => {
        const at = this.shown.robots[i];
        const moving = !robot.carried && (at.x !== robot.x || at.y !== robot.y);
        if (moving && now - (this.dust.at(-1)?.born ?? 0) > 60) this.dust.push({ x: at.x, y: at.y, born: now });
        // Turn the shortest way round.
        const turn = Math.atan2(Math.sin(HEADINGS[robot.dir] - this.headings[i]), Math.cos(HEADINGS[robot.dir] - this.headings[i]));
        this.headings[i] += Math.sign(turn) * Math.min(Math.abs(turn), dt / 110);
        const scale = ROBOT_SIZE * (robot.carried ? 0.55 : robot.small ? 0.65 : 1);
        ctx.save();
        ctx.translate((at.x + 0.5) * s, (at.y + (robot.carried ? 0.15 : 0.5)) * s);
        ctx.scale(scale, scale);
        // Rolling drives both treads the same way; turning drives them against each other.
        const spin = Math.abs(turn) > 0.05 ? Math.sign(turn) : 0;
        const roll = moving ? 1 : 0;
        this.treads[i] = [this.treads[i][0] + (dt / 45) * (spin || roll), this.treads[i][1] + (dt / 45) * (spin ? -spin : roll)];
        this.robot(robot, i, this.headings[i], s, activeRobots.includes(i), now, moving);
        ctx.restore();
      });
  }

  /** A sliding door seen from above: two leaves that disappear into the posts at its ends. */
  private door(board: Session['board'], id: string, x: number, y: number, s: number, open: boolean): void {
    const ctx = this.ctx;
    const key = `${x},${y}`;
    const goal = open ? 1 : 0;
    const was = this.doors.get(key) ?? goal;
    const now = was + Math.sign(goal - was) * Math.min(Math.abs(goal - was), this.frameTime / 220);
    this.doors.set(key, now);
    // Walls above and below mean that the passage runs sideways and the door stands upright.
    const solid = (dy: number) => tileAt(board, { x, y: y + dy }).kind === 'wall';
    const way = solid(-1) && solid(1) ? 'v' : 'h';
    const px = x * s;
    const py = y * s;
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

  private glide(shown: Pos[], target: Pos[], dt: number, slides = false): void {
    // Undo can bring back a box that had burnt up.
    for (let i = shown.length; i < target.length; i++) shown[i] = { x: target[i].x, y: target[i].y };
    const max = dt / 125; // tiles per frame
    target.forEach((t, i) => {
      const p = shown[i];
      // Undo and restart can jump far; snap instead of sliding through walls.
      const straight = t.x === p.x || t.y === p.y;
      if (!(slides && straight) && Math.abs(t.x - p.x) + Math.abs(t.y - p.y) > 1.5) Object.assign(p, { x: t.x, y: t.y });
      p.x += Math.max(-max, Math.min(max, t.x - p.x));
      p.y += Math.max(-max, Math.min(max, t.y - p.y));
    });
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
