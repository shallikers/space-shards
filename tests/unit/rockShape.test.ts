import { describe, expect, it } from 'vitest';
import { generateRockShape, type RockShape, type Vec3 } from '../../src/game/asteroid/rockShape';

const options = {
  radius: 2,
  roughness: 0.3,
  stretch: { least: 1.25, most: 1.7 },
  eggTaper: { least: 0, most: 0.3 },
  bumpCount: { fewest: 5, most: 9 },
  bumpWidth: { narrowest: 35, widest: 70 },
  cornerWobble: 0.25,
};
/** The same, with no stretch and no egg shape, so the rock is a lumpy ball. */
const ballOptions = { ...options, stretch: { least: 1, most: 1 }, eggTaper: { least: 0, most: 0 } };

/** How far the rock reaches along each axis, from one side to the other. */
const extents = (shape: RockShape): Vec3 => {
  const span = (axis: 0 | 1 | 2): number => {
    const values = shape.vertices.map((v) => v[axis]);
    return Math.max(...values) - Math.min(...values);
  };
  return [span(0), span(1), span(2)];
};

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const corner = (shape: RockShape, i: number): Vec3 => {
  const v = shape.vertices[i];
  if (!v) throw new Error(`No corner ${i}`);
  return v;
};

describe('generateRockShape', () => {
  it('gives exactly the same rock for the same seed', () => {
    expect(generateRockShape(42, options)).toEqual(generateRockShape(42, options));
  });

  it('gives different rocks for different seeds', () => {
    const seeds = [1, 2, 3, 42, 1000, 4294967295];
    const shapes = seeds.map((seed) => JSON.stringify(generateRockShape(seed, options).vertices));
    expect(new Set(shapes).size).toBe(seeds.length);
  });

  it('is low-poly: 42 corners and 80 faces', () => {
    const shape = generateRockShape(7, options);
    expect(shape.vertices).toHaveLength(42);
    expect(shape.faces).toHaveLength(80);
  });

  it('keeps every corner within the roughness of the radius, before stretching', () => {
    for (let seed = 0; seed < 50; seed++) {
      for (const v of generateRockShape(seed, ballOptions).vertices) {
        const distance = Math.hypot(...v);
        expect(distance).toBeGreaterThanOrEqual(options.radius * (1 - options.roughness) - 1e-9);
        expect(distance).toBeLessThanOrEqual(options.radius * (1 + options.roughness) + 1e-9);
      }
    }
  });

  it('is a lump, not a smooth ball', () => {
    const distances = generateRockShape(11, ballOptions).vertices.map((v) => Math.hypot(...v));
    expect(Math.max(...distances) - Math.min(...distances)).toBeGreaterThan(options.radius * 0.2);
  });

  it('is stretched: longer one way than another', () => {
    for (let seed = 0; seed < 50; seed++) {
      const [x, y, z] = extents(generateRockShape(seed, options));
      expect(Math.max(x, y, z) / Math.min(x, y, z)).toBeGreaterThan(1.1);
    }
  });

  it('keeps its overall size when stretched', () => {
    for (let seed = 0; seed < 50; seed++) {
      const [x, y, z] = extents(generateRockShape(seed, options));
      // Average width, as the diameter of a ball with the same bulk.
      const averageWidth = Math.cbrt(x * y * z);
      expect(averageWidth).toBeGreaterThan(options.radius * 2 * 0.8);
      expect(averageWidth).toBeLessThan(options.radius * 2 * 1.25);
    }
  });

  it('is egg-shaped: one end fatter than the other', () => {
    const eggOptions = { ...options, stretch: { least: 1, most: 1 }, eggTaper: { least: 0.3, most: 0.3 } };
    const shape = generateRockShape(5, eggOptions);
    const girthAt = (end: 1 | -1): number =>
      Math.max(...shape.vertices.filter((v) => v[0] * end > 0.5).map((v) => Math.hypot(v[1], v[2])));
    expect(girthAt(1)).toBeGreaterThan(girthAt(-1));
  });

  it('has every face pointing outwards, so it draws correctly', () => {
    for (let seed = 0; seed < 50; seed++) {
      const shape = generateRockShape(seed, options);
      for (const [a, b, c] of shape.faces) {
        const pa = corner(shape, a);
        const normal = cross(sub(corner(shape, b), pa), sub(corner(shape, c), pa));
        expect(dot(normal, pa)).toBeGreaterThan(0);
      }
    }
  });
});
