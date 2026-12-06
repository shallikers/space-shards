import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { Asteroid, MAX_SPIN_AXIS_SHARE } from '../../src/game/asteroid/asteroid';
import { tuning } from '../../src/tuning';

const settings = { ...tuning.rock, radius: tuning.rock.largeRadius };

describe('Asteroid', () => {
  it('gives the same spin axis, spin speed and starting facing for the same seed', () => {
    const a = new Asteroid(42, settings);
    const b = new Asteroid(42, settings);
    expect(a.spinAxis.equals(b.spinAxis)).toBe(true);
    expect(a.restSpinSpeed).toBe(b.restSpinSpeed);
    expect(a.orientation.equals(b.orientation)).toBe(true);
  });

  it('gives different spin axes and speeds for different seeds', () => {
    const rocks = [1, 2, 3, 4, 5].map((seed) => new Asteroid(seed, settings));
    expect(new Set(rocks.map((r) => r.restSpinSpeed)).size).toBe(rocks.length);
    expect(new Set(rocks.map((r) => r.spinAxis.toArray().join())).size).toBe(rocks.length);
  });

  it('picks a rest spin speed within the tuned range', () => {
    for (let seed = 0; seed < 200; seed++) {
      const speed = new Asteroid(seed, settings).restSpinSpeed;
      expect(speed).toBeGreaterThanOrEqual(settings.restSpinSpeed.slowest);
      expect(speed).toBeLessThanOrEqual(settings.restSpinSpeed.fastest);
    }
  });

  it('spins on all three axes', () => {
    for (let seed = 0; seed < 200; seed++) {
      const axis = new Asteroid(seed, settings).spinAxis;
      expect(axis.length()).toBeCloseTo(1, 10);
      for (const share of axis.toArray()) {
        expect(Math.abs(share)).toBeGreaterThanOrEqual(settings.minSpinAxisShare);
      }
    }
  });

  it('refuses a spin tilt that no direction could meet, instead of freezing', () => {
    expect(() => new Asteroid(1, { ...settings, minSpinAxisShare: 0.6 })).toThrow(/minSpinAxisShare/);
  });

  it('accepts the largest possible spin tilt', () => {
    const axis = new Asteroid(1, { ...settings, minSpinAxisShare: MAX_SPIN_AXIS_SHARE }).spinAxis;
    for (const share of axis.toArray()) expect(Math.abs(share)).toBeGreaterThanOrEqual(MAX_SPIN_AXIS_SHARE);
  });

  it('turns at its rest spin speed', () => {
    const rock = new Asteroid(7, settings);
    const start = rock.orientation.clone();
    const seconds = 2;
    rock.update(seconds);
    const expected = rock.restSpinSpeed * Math.PI * 2 * seconds;
    expect(rock.orientation.angleTo(start)).toBeCloseTo(expected, 6);
  });

  it('turns about its spin axis', () => {
    const rock = new Asteroid(9, settings);
    const start = rock.orientation.clone();
    rock.update(1.5);
    // The turn taken, as seen in the world, is a rotation about the spin axis.
    const turn = rock.orientation.clone().multiply(start.clone().invert());
    const axis = new Vector3(turn.x, turn.y, turn.z).normalize();
    expect(Math.abs(axis.dot(rock.spinAxis))).toBeCloseTo(1, 6);
  });

  it('comes back to where it started after one full turn', () => {
    const rock = new Asteroid(3, settings);
    const start = new Quaternion().copy(rock.orientation);
    for (let i = 0; i < 1000; i++) rock.update(1 / rock.restSpinSpeed / 1000);
    expect(rock.orientation.angleTo(start)).toBeLessThan(1e-6);
  });
});
