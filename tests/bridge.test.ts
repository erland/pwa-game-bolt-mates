import { describe, expect, it } from 'vitest';
import * as bridge from '../src/native/bridge';

describe('tvOS bridge', () => {
  it('lists the levels and reports what Swift needs to draw', () => {
    expect(JSON.parse(bridge.levels())).toHaveLength(11);
    const view = JSON.parse(bridge.load(1));
    expect(view.tiles).toHaveLength(view.width * view.height);
    expect(view.robots[0]).toMatchObject({ module: 'magnet', magnetDistance: null });
  });

  it('moves and restarts', () => {
    const start = JSON.parse(bridge.load(0));
    expect(JSON.parse(bridge.command(0, 'down')).robots).not.toEqual(start.robots);
    expect(JSON.parse(bridge.restart()).robots).toEqual(start.robots);
  });
});
