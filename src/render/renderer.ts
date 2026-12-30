import { DELTA, isDoorOpen, isExitOpen, isPressed, kindAt, laserBeams, magnetTarget, tileAt } from '../core/rules';
import type { Session } from '../core/session';
import type { Module, Pos, Robot } from '../core/types';

export const ROBOT_COLORS = ['#ff9f43', '#4dd4c6'];
const CELL_COLOR = '#9be564';
const BADGES: Partial<Record<Module, [string, string]>> = {
  magnet: ['U', '#ff5a5a'],
  piston: ['»', '#7db8ff'],
  lift: ['⇧', '#ffe066'],
};
const DOOR_COLORS: Record<string, string> = { a: '#e8c547', b: '#c084fc', c: '#60a5fa', d: '#f472b6' };

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  /** Positions as drawn; they glide towards the real grid positions. */
  private shown: { robots: Pos[]; boxes: Pos[] } = { robots: [], boxes: [] };
  private session: Session | null = null;
  private last = 0;
  /** Where the board was last drawn inside the canvas, in CSS pixels. */
  private layout = { x: 0, y: 0, size: 0 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  draw(session: Session, activeRobots: number[], now: number): void {
    const dt = Math.min(now - this.last, 50);
    this.last = now;
    const { board, state } = session;
    if (session !== this.session) {
      this.session = session;
      this.shown = { robots: state.robots.map((p) => ({ ...p })), boxes: state.boxes.map((p) => ({ ...p })) };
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
          this.rect(px, py, s, s, '#3b4254');
          this.rect(px, py, s, s * 0.18, '#4a5268');
          continue;
        }
        const kind = kindAt(board, state, { x, y });
        if (kind === 'pit') {
          this.rect(px, py, s, s, '#07080b');
          this.rect(px, py, s, s * 0.14, '#1b1f2a');
          continue;
        }
        this.rect(px, py, s, s, '#232835');
        this.rect(px + 1, py + 1, s - 2, s - 2, '#272d3c');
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
          this.rect(px + s * 0.2, py + s * 0.2, s * 0.6, s * 0.6, '#272d3c');
          this.label('D', mid.x, mid.y, s * 0.42, DOOR_COLORS.d);
        } else if (tile.kind === 'emitter') {
          const d = DELTA[tile.dir];
          this.rect(px, py, s, s, '#3b4254');
          circle(0.26, '#14171f');
          this.rect(mid.x + d.x * s * 0.3 - s * 0.12, mid.y + d.y * s * 0.3 - s * 0.12, s * 0.24, s * 0.24, '#ff3b3b');
        }
        if (tile.kind === 'exit') {
          const open = isExitOpen(board, state);
          this.rect(px + s * 0.1, py + s * 0.1, s * 0.8, s * 0.8, open ? '#1f5c3a' : '#3a3f4d');
          this.label('▲', px + s / 2, py + s / 2, s * 0.4, open ? '#7ee2a0' : '#6b7286');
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
          const badge = BADGES[lying];
          if (badge) this.label(badge[0], px + s / 2, py + s / 2, s * 0.6, badge[1]);
        } else if (tile.kind === 'tube') {
          const flat = ['tube', 'socket'].includes(tileAt(board, { x: x - 1, y }).kind) ||
            ['tube', 'socket'].includes(tileAt(board, { x: x + 1, y }).kind);
          this.rect(px, py, s, s, '#141821');
          for (const edge of [0.08, 0.8]) {
            if (flat) this.rect(px, py + s * edge, s, s * 0.12, '#6b7a99');
            else this.rect(px + s * edge, py, s * 0.12, s, '#6b7a99');
          }
        } else if (tile.kind === 'socket') {
          ctx.strokeStyle = CELL_COLOR;
          ctx.lineWidth = s * 0.07;
          ctx.strokeRect(px + s * 0.1, py + s * 0.1, s * 0.8, s * 0.8);
          this.label('+', px + s / 2, py + s / 2, s * 0.5, CELL_COLOR);
        } else if (tile.kind === 'button') {
          const pressed = isPressed(board, state, tile.id);
          ctx.beginPath();
          ctx.arc(px + s / 2, py + s / 2, s * (pressed ? 0.3 : 0.36), 0, Math.PI * 2);
          ctx.fillStyle = DOOR_COLORS[tile.id];
          ctx.fill();
          this.label(tile.id.toUpperCase(), px + s / 2, py + s / 2, s * 0.34, '#14171f');
        } else if (tile.kind === 'door') {
          const color = DOOR_COLORS[tile.id];
          if (isDoorOpen(board, state, { x, y })) {
            ctx.strokeStyle = color;
            ctx.lineWidth = s * 0.06;
            ctx.setLineDash([s * 0.12, s * 0.1]);
            ctx.strokeRect(px + s * 0.08, py + s * 0.08, s * 0.84, s * 0.84);
            ctx.setLineDash([]);
          } else {
            this.rect(px + s * 0.04, py + s * 0.04, s * 0.92, s * 0.92, color);
            this.label(tile.id.toUpperCase(), px + s / 2, py + s / 2, s * 0.5, '#14171f');
          }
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
      if (state.boxes[i].cell) {
        this.cell(box, s, tileAt(board, state.boxes[i]).kind === 'socket');
        continue;
      }
      const px = box.x * s + s * 0.1;
      const py = box.y * s + s * 0.1;
      const b = s * 0.8;
      const glass = state.boxes[i].glass;
      this.rect(px, py, b, b, glass ? 'rgba(190, 235, 255, 0.3)' : '#a9713d');
      ctx.strokeStyle = glass ? '#d8f6ff' : '#6e4522';
      ctx.lineWidth = s * 0.07;
      ctx.strokeRect(px + s * 0.04, py + s * 0.04, b - s * 0.08, b - s * 0.08);
      ctx.beginPath();
      ctx.moveTo(px + s * 0.08, py + s * 0.08);
      ctx.lineTo(px + b - s * 0.08, py + b - s * 0.08);
      ctx.stroke();
    }

    // A carried robot is drawn last, small and on top of its carrier.
    [...state.robots.entries()]
      .sort(([, a], [, b]) => Number(a.carried) - Number(b.carried))
      .forEach(([i, robot]) => {
        const at = this.shown.robots[i];
        const scale = robot.carried ? 0.5 : robot.small ? 0.6 : 1;
        ctx.save();
        ctx.translate((at.x + 0.5) * s, (at.y + (robot.carried ? 0.22 : 0.5)) * s);
        ctx.scale(scale, scale);
        this.robot(robot, i, s, activeRobots.includes(i), now);
        ctx.restore();
      });
  }

  /** A battery: dim while loose, lit once it sits in a socket. */
  private cell(at: Pos, s: number, seated: boolean): void {
    const x = at.x * s;
    const y = at.y * s;
    this.rect(x + s * 0.4, y + s * 0.12, s * 0.2, s * 0.1, '#c9ced9');
    this.rect(x + s * 0.25, y + s * 0.2, s * 0.5, s * 0.66, seated ? CELL_COLOR : '#3f6b4f');
    this.label('⚡', x + s / 2, y + s * 0.53, s * 0.36, '#14171f');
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
    const max = dt / 90; // tiles per frame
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
  private robot(robot: Robot, i: number, s: number, active: boolean, now: number): void {
    const ctx = this.ctx;
    const cx = 0;
    const cy = 0;
    const d = DELTA[robot.dir];
    if (active) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = s * 0.05;
      ctx.beginPath();
      ctx.arc(cx, cy, s * (0.47 + Math.sin(now / 220) * 0.015), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = ROBOT_COLORS[i];
    ctx.beginPath();
    ctx.roundRect(cx - s * 0.33, cy - s * 0.33, s * 0.66, s * 0.66, s * 0.16);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#14171f';
      ctx.beginPath();
      ctx.arc(cx + d.x * s * 0.14 - d.y * side * s * 0.13, cy + d.y * s * 0.14 + d.x * side * s * 0.13, s * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    this.label(String(i + 1), cx - d.x * s * 0.16, cy - d.y * s * 0.16, s * 0.22, '#14171f');
    const badge = BADGES[robot.module];
    if (badge) this.label(badge[0], cx + s * 0.3, cy - s * 0.3, s * 0.38, badge[1]);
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
