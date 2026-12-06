import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../../src/core/random';
import { breakShape, centreOf, heatFaces, isClosed, volumeOf } from '../../src/game/asteroid/fracture';
import { generateRockShape, NEVER_BROKEN, type RockShape } from '../../src/game/asteroid/rockShape';
import { tuning } from '../../src/tuning';

const { largeRadius, ...shapeOptions } = tuning.rock;
const options = { ...shapeOptions, radius: largeRadius };
const settings = { spacing: 1, roughness: 0.3 };
const VIEW: [number, number, number] = [0, 0, 1];
const ALONG: [number, number, number] = [0, 1, 0];
const rock = (seed: number): RockShape => generateRockShape(seed, options);

describe('breakShape', () => {
  it('cuts a rock into closed pieces that together hold all of it', () => {
    let pieces = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const shape = rock(seed);
      const parts = breakShape(shape, 3, new SeededRandom(seed), settings, 5, VIEW, ALONG);
      pieces += parts.length;
      expect(parts.length).toBeGreaterThanOrEqual(2);
      for (const part of parts) expect(isClosed(part)).toBe(true);
      const total = parts.reduce((sum, part) => sum + volumeOf(part), 0);
      expect(total).toBeCloseTo(volumeOf(shape), 6);
    }
    // Nearly every rock should give all three pieces.
    expect(pieces).toBeGreaterThan(40 * 2.8);
  });

  it('gives the broken faces a rough surface, marked with when they broke', () => {
    const [piece] = breakShape(rock(3), 2, new SeededRandom(3), settings, 7, VIEW, ALONG);
    if (!piece) throw new Error('No piece');
    const broken = piece.faces.filter((_, f) => piece.brokenAt[f] === 7);
    const weathered = piece.faces.filter((_, f) => piece.brokenAt[f] === NEVER_BROKEN);
    expect(broken.length).toBeGreaterThan(4);
    expect(weathered.length).toBeGreaterThan(10);
    expect(piece.shades).toHaveLength(piece.faces.length);
  });

  it('breaks pieces again', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const half of breakShape(rock(seed), 2, new SeededRandom(seed), settings, 1, VIEW, ALONG)) {
        const again = breakShape(half, 3, new SeededRandom(seed + 100), settings, 2, VIEW, ALONG);
        expect(again.length).toBeGreaterThanOrEqual(2);
        for (const part of again) expect(isClosed(part)).toBe(true);
      }
    }
  });

  it('cuts upright to the viewer, so the pieces lie side by side on screen', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const [a, b] = breakShape(rock(seed), 2, new SeededRandom(seed), settings, 0, VIEW, ALONG);
      if (!a || !b) throw new Error('No pieces');
      const ca = centreOf(a);
      const cb = centreOf(b);
      const across = Math.hypot(ca[0] - cb[0], ca[1] - cb[1]);
      const deep = Math.abs(ca[2] - cb[2]);
      expect(across).toBeGreaterThan(deep * 1.5);
      expect(across).toBeGreaterThan(0.8);
    }
  });

  it('is the same every time for the same seed', () => {
    const a = breakShape(rock(9), 3, new SeededRandom(4), settings, 0, VIEW, ALONG);
    const b = breakShape(rock(9), 3, new SeededRandom(4), settings, 0, VIEW, ALONG);
    expect(a).toEqual(b);
  });
});

describe('heatFaces', () => {
  it('heats the faces turned towards a shot, and only those', () => {
    const shape = rock(5);
    const heated = heatFaces(shape, [1, 0, 0], 3, 0.25);
    const hot = heated.faces.filter((_, f) => heated.heatedAt[f] === 3);
    expect(hot.length).toBeGreaterThanOrEqual(1);
    expect(hot.length).toBeLessThan(10);
    for (const face of hot) {
      const middle = face.reduce((sum, i) => sum + (shape.vertices[i]?.[0] ?? 0), 0) / 3;
      expect(middle).toBeGreaterThan(0);
    }
    // The shape itself does not change.
    expect(heated.vertices).toBe(shape.vertices);
    expect(heated.faces).toBe(shape.faces);
  });
});
