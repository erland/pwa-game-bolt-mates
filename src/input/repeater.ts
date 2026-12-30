/** Fires once on press, then repeats while held. Shared by keys, gamepad and touch buttons. */
export class Repeater {
  private readonly timers = new Map<string, number>();

  press(id: string, fire: () => void, delay = 230, interval = 140): void {
    if (this.timers.has(id)) return;
    fire();
    const repeat = (wait: number) =>
      this.timers.set(
        id,
        window.setTimeout(() => {
          fire();
          repeat(interval);
        }, wait),
      );
    repeat(delay);
  }

  release(id: string): void {
    window.clearTimeout(this.timers.get(id));
    this.timers.delete(id);
  }

  releaseAll(): void {
    for (const id of [...this.timers.keys()]) this.release(id);
  }
}
