import { describe, expect, it } from 'vitest';
import { SeededRandom } from '../../src/core/random';

const take = (random: SeededRandom, count: number): number[] =>
  Array.from({ length: count }, () => random.next());

describe('SeededRandom', () => {
  it('gives the same stream for the same seed', () => {
    expect(take(new SeededRandom(99), 100)).toEqual(take(new SeededRandom(99), 100));
  });

  it('gives different streams for different seeds', () => {
    expect(take(new SeededRandom(1), 10)).not.toEqual(take(new SeededRandom(2), 10));
  });

  it('stays between 0 and 1', () => {
    for (const n of take(new SeededRandom(5), 10000)) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });

  it('gives directions of length 1', () => {
    const random = new SeededRandom(8);
    for (let i = 0; i < 1000; i++) {
      expect(Math.hypot(...random.direction())).toBeCloseTo(1, 10);
    }
  });
});
