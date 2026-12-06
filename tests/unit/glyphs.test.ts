import { describe, expect, it } from 'vitest';
import { GLYPH_HEIGHT, GLYPH_WIDTH, GLYPHS, glyphFor, type Point } from '../../src/shell/text/glyphs';

/** The area inside an outline, by the shoelace formula. Positive when the outline runs anticlockwise. */
function area(points: readonly Point[]): number {
  let sum = 0;
  points.forEach(([x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length] ?? [0, 0];
    sum += x1 * y2 - x2 * y1;
  });
  return sum / 2;
}

/** True if two line segments cross, not counting segments that only share an end. */
function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = side(c, d, a);
  const d2 = side(c, d, b);
  const d3 = side(a, b, c);
  const d4 = side(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function selfCrossing(points: readonly Point[]): boolean {
  const edges = points.map((p, i) => [p, points[(i + 1) % points.length] ?? p] as const);
  return edges.some(([a, b], i) => edges.some(([c, d], j) => j > i + 1 && !(i === 0 && j === edges.length - 1) && crosses(a, b, c, d)));
}

describe('the frame letters', () => {
  it('has a glyph for every letter, digit and symbol the game shows', () => {
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,-©') expect(() => glyphFor(letter)).not.toThrow();
  });

  it('says clearly when a letter has not been drawn', () => {
    expect(() => glyphFor('#')).toThrow(/No glyph/);
  });

  for (const [letter, glyph] of Object.entries(GLYPHS)) {
    describe(letter, () => {
      it('stays within the letter grid', () => {
        for (const [x, y] of [glyph.outline, ...glyph.holes, ...(glyph.islands ?? []).flatMap((i) => [i.outline, ...i.holes])].flat()) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(GLYPH_WIDTH);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(GLYPH_HEIGHT);
        }
      });

      it('has a solid outline that runs anticlockwise and never crosses itself', () => {
        expect(area(glyph.outline)).toBeGreaterThan(0.05);
        expect(selfCrossing(glyph.outline)).toBe(false);
      });

      it('has holes that are smaller than the letter and never cross themselves', () => {
        for (const hole of glyph.holes) {
          expect(Math.abs(area(hole))).toBeGreaterThan(0);
          expect(Math.abs(area(hole))).toBeLessThan(area(glyph.outline));
          expect(selfCrossing(hole)).toBe(false);
        }
      });
    });
  }
});
