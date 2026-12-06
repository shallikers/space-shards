import { describe, expect, it } from 'vitest';
import { bevelFaces, type BevelFace } from '../../src/shell/frame/bevel';

const inner = { x: 10, y: 20, width: 40, height: 30 };
const shadeOf = (faces: BevelFace[], side: BevelFace['side']): number => faces.find((f) => f.side === side)?.shade ?? -1;

describe('bevelFaces', () => {
  it('shades a screen set into the plastic, lit from the upper left', () => {
    const faces = bevelFaces(inner, 2, 135);
    // The slopes facing the light are bright. Those facing away are dark.
    expect(shadeOf(faces, 'bottom')).toBeGreaterThan(0.5);
    expect(shadeOf(faces, 'right')).toBeGreaterThan(0.5);
    expect(shadeOf(faces, 'top')).toBeLessThan(0.5);
    expect(shadeOf(faces, 'left')).toBeLessThan(0.5);
  });

  it('swaps the shading when the light moves to the lower right', () => {
    const faces = bevelFaces(inner, 2, 315);
    expect(shadeOf(faces, 'top')).toBeGreaterThan(0.5);
    expect(shadeOf(faces, 'bottom')).toBeLessThan(0.5);
  });

  it('keeps every shade between 0 and 1', () => {
    for (let angle = 0; angle < 360; angle += 15) {
      for (const face of bevelFaces(inner, 2, angle)) {
        expect(face.shade).toBeGreaterThanOrEqual(0);
        expect(face.shade).toBeLessThanOrEqual(1);
      }
    }
  });

  it('meets the play area exactly on its inner edge and spreads out by the bevel width', () => {
    const faces = bevelFaces(inner, 2, 135);
    const xs = faces.flatMap((f) => f.corners.map(([x]) => x));
    const ys = faces.flatMap((f) => f.corners.map(([, y]) => y));
    expect(Math.min(...xs)).toBe(8);
    expect(Math.max(...xs)).toBe(52);
    expect(Math.min(...ys)).toBe(18);
    expect(Math.max(...ys)).toBe(52);
    const top = faces.find((f) => f.side === 'top');
    expect(top?.corners).toContainEqual([10, 20]);
    expect(top?.corners).toContainEqual([50, 20]);
  });
});
