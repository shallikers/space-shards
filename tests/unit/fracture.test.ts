import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../../src/core/random';
import { breakShape, centreOf, chipShape, isClosed, volumeOf } from '../../src/game/asteroid/fracture';
import { generateRockShape, NEVER_BROKEN, type RockShape } from '../../src/game/asteroid/rockShape';
import { tuning } from '../../src/tuning';

const { largeRadius, ...shapeOptions } = tuning.rock;
const options = { ...shapeOptions, radius: largeRadius };
const settings = { spacing: 1, roughness: 0.3 };
const rock = (seed: number): RockShape => generateRockShape(seed, options);

describe('breakShape', () => {
  it('cuts a rock into closed pieces that together hold all of it', () => {
    let pieces = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const shape = rock(seed);
      const parts = breakShape(shape, 3, new SeededRandom(seed), settings, 5);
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
    const [piece] = breakShape(rock(3), 2, new SeededRandom(3), settings, 7);
    if (!piece) throw new Error('No piece');
    const broken = piece.faces.filter((_, f) => piece.brokenAt[f] === 7);
    const weathered = piece.faces.filter((_, f) => piece.brokenAt[f] === NEVER_BROKEN);
    expect(broken.length).toBeGreaterThan(4);
    expect(weathered.length).toBeGreaterThan(10);
    expect(piece.shades).toHaveLength(piece.faces.length);
  });

  it('breaks pieces again', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const half of breakShape(rock(seed), 2, new SeededRandom(seed), settings, 1)) {
        const again = breakShape(half, 3, new SeededRandom(seed + 100), settings, 2);
        expect(again.length).toBeGreaterThanOrEqual(2);
        for (const part of again) expect(isClosed(part)).toBe(true);
      }
    }
  });

  it('is the same every time for the same seed', () => {
    const a = breakShape(rock(9), 3, new SeededRandom(4), settings, 0);
    const b = breakShape(rock(9), 3, new SeededRandom(4), settings, 0);
    expect(a).toEqual(b);
  });
});

describe('chipShape', () => {
  it('knocks a small chip off the side it is hit from', () => {
    let chipped = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const shape = rock(seed);
      const result = chipShape(shape, [1, 0, 0], 0.25, new SeededRandom(seed), settings, 2);
      if (!result) continue;
      chipped++;
      expect(isClosed(result.rest)).toBe(true);
      expect(isClosed(result.chip)).toBe(true);
      expect(volumeOf(result.rest) + volumeOf(result.chip)).toBeCloseTo(volumeOf(shape), 6);
      expect(volumeOf(result.chip)).toBeLessThan(volumeOf(shape) * 0.12);
      expect(centreOf(result.chip)[0]).toBeGreaterThan(0);
    }
    expect(chipped).toBeGreaterThan(36);
  });
});
