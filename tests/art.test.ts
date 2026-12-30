/// <reference types="node" />
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('tvOS drawings', () => {
  const drawings = readdirSync('art').filter((f) => f.endsWith('.svg')).sort();

  it('are rendered from the current art (run: npm run build:art)', () => {
    const rendered = JSON.parse(readFileSync('art/rendered.json', 'utf8'));
    const current = Object.fromEntries(
      drawings.map((f) => [f, createHash('sha256').update(readFileSync(`art/${f}`, 'utf8')).digest('hex').slice(0, 16)]),
    );
    expect(rendered).toEqual(current);
  });

  it('all exist in the app', () => {
    for (const file of drawings) expect(existsSync(`tvos/BoltMates/Art/${file.replace('.svg', '.png')}`), file).toBe(true);
  });
});
