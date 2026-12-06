import { describe, expect, it } from 'vitest';
import { generateRockShape, type RockShape, type Vec3 } from '../../src/game/asteroid/rockShape';

const options = { radius: 2, roughness: 0.3 };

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

  it('keeps every corner within the roughness of the radius', () => {
    for (let seed = 0; seed < 50; seed++) {
      for (const v of generateRockShape(seed, options).vertices) {
        const distance = Math.hypot(...v);
        expect(distance).toBeGreaterThanOrEqual(options.radius * (1 - options.roughness) - 1e-9);
        expect(distance).toBeLessThanOrEqual(options.radius * (1 + options.roughness) + 1e-9);
      }
    }
  });

  it('is a lump, not a smooth ball', () => {
    const distances = generateRockShape(11, options).vertices.map((v) => Math.hypot(...v));
    expect(Math.max(...distances) - Math.min(...distances)).toBeGreaterThan(options.radius * 0.2);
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
