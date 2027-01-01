/** How long a piece takes to roll one square, and so the time between steps while held. */
export const STEP_MS = 1000 / 6;
/** How long a direction has to be held before it repeats, so that a tap is one step. */
export const HOLD_MS = 300;

interface Held {
  fire: (first: boolean) => void;
  wait: number;
}

/**
 * Fires once on press, then repeats while held. Shared by keys, gamepad and touch buttons.
 * `update` is called every frame, so that the steps keep time with what is drawn.
 */
export class Repeater {
  private readonly held = new Map<string, Held>();

  constructor(private readonly letGo: () => void = () => {}) {}

  press(id: string, fire: (first: boolean) => void): void {
    if (this.held.has(id)) return;
    // Registered before firing, so that `fire` may release it again (a menu opening, say).
    this.held.set(id, { fire, wait: HOLD_MS });
    fire(true);
  }

  update(dt: number): void {
    for (const [id, key] of [...this.held]) {
      if (this.held.get(id) !== key) continue;
      key.wait -= dt;
      // The margin swallows rounding errors in the frame times.
      if (key.wait > 0.5) continue;
      // What is left over counts towards the next step, so the pace does not drift.
      key.wait = Math.max(0, key.wait + STEP_MS);
      key.fire(false);
    }
  }

  release(id: string): void {
    if (this.held.delete(id)) this.letGo();
  }

  releaseAll(): void {
    this.held.clear();
  }
}
