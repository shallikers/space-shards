import { describe, expect, it } from 'vitest';
import { Starfield } from '../../src/shell/stars/starfield';
import { tuning } from '../../src/tuning';

const settings = tuning.stars;
const bounds = { halfWidth: 13, halfHeight: 10 };
const STEP = 1 / 60;

describe('the starfield', () => {
  it('makes the same sky from the same seed, with each layer\'s count', () => {
    const a = new Starfield(settings, 7);
    const b = new Starfield(settings, 7);
    expect(a.stars).toEqual(b.stars);
    expect(new Starfield(settings, 8).stars).not.toEqual(a.stars);
    settings.layers.forEach((layer, i) => {
      expect(a.stars.filter((star) => star.layer === i)).toHaveLength(layer.count);
    });
  });

  it('gives each star a size, brightness and tint from its layer', () => {
    for (const star of new Starfield(settings, 3).stars) {
      const layer = settings.layers[star.layer]!;
      expect(star.size).toBeGreaterThanOrEqual(layer.size.smallest);
      expect(star.size).toBeLessThanOrEqual(layer.size.largest);
      expect(star.brightness).toBeGreaterThanOrEqual(layer.brightness.dimmest);
      expect(star.brightness).toBeLessThanOrEqual(layer.brightness.brightest);
      expect(settings.tints).toContain(star.tint);
    }
  });

  it('drifts each layer the way and speed set, the near ones faster, and wraps round the edges', () => {
    const sky = new Starfield(settings, 5);
    const start = sky.stars.map((star) => Starfield.place(star, bounds));
    const length = Math.hypot(settings.direction.x, settings.direction.y);
    sky.update(1, bounds);
    sky.stars.forEach((star, i) => {
      const speed = settings.layers[star.layer]!.speed;
      const now = Starfield.place(star, bounds);
      // The short way round, as a star may have wrapped.
      const dx = ((now.x - start[i]!.x + bounds.halfWidth * 3) % (bounds.halfWidth * 2)) - bounds.halfWidth;
      const dy = ((now.y - start[i]!.y + bounds.halfHeight * 3) % (bounds.halfHeight * 2)) - bounds.halfHeight;
      expect(dx).toBeCloseTo((settings.direction.x / length) * speed, 5);
      expect(dy).toBeCloseTo((settings.direction.y / length) * speed, 5);
    });
    // Far below near.
    const speeds = settings.layers.map((layer) => layer.speed);
    expect([...speeds].sort((x, y) => x - y)).toEqual(speeds);
    // A long drift keeps every star inside the play area.
    for (let t = 0; t < 600; t += 0.5) sky.update(0.5, bounds);
    for (const star of sky.stars) {
      const { x, y } = Starfield.place(star, bounds);
      expect(Math.abs(x)).toBeLessThanOrEqual(bounds.halfWidth);
      expect(Math.abs(y)).toBeLessThanOrEqual(bounds.halfHeight);
    }
  });

  it('twinkles each star within its own brightness, not all together, and never brighter than set', () => {
    const sky = new Starfield(settings, 9);
    const star = sky.stars[0]!;
    const seen: number[] = [];
    for (let t = 0; t < 20; t += STEP) {
      sky.update(STEP, bounds);
      seen.push(sky.shine(star));
    }
    expect(Math.max(...seen)).toBeLessThanOrEqual(star.brightness);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(star.brightness * (1 - settings.twinkle.depth) - 1e-9);
    // It really twinkles: over 20 seconds it reaches near both ends.
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(star.brightness * settings.twinkle.depth * 0.9);
    // Stars twinkle at their own rates.
    expect(new Set(sky.stars.map((s) => s.rate.toFixed(4))).size).toBeGreaterThan(sky.stars.length / 2);
  });

  it('keeps the stars dim, so the rocks, ship and bullets stay the brightest things', () => {
    for (const layer of settings.layers) expect(layer.brightness.brightest).toBeLessThanOrEqual(0.85);
  });
});
