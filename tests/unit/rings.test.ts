import { describe, expect, it } from 'vitest';
import { MAX_RINGS, pointOnRing } from '../../src/shell/frame/rings';
import { tuning } from '../../src/tuning';

const rings = { ...tuning.frame.rings, centre: { x: 1, y: 2 }, tilt: 0, flatness: 0.5, radii: [4, 6] };

describe('pointOnRing', () => {
  it('puts angle 0 at the end of the long axis', () => {
    expect(pointOnRing(rings, 0, 0)).toEqual({ x: 5, y: 2 });
  });

  it('flattens the ring across its short axis', () => {
    const top = pointOnRing(rings, 1, 90);
    expect(top.x).toBeCloseTo(1, 10);
    expect(top.y).toBeCloseTo(2 + 6 * 0.5, 10);
  });

  it('turns the ring by its tilt', () => {
    const tilted = pointOnRing({ ...rings, tilt: 90 }, 0, 0);
    expect(tilted.x).toBeCloseTo(1, 10);
    expect(tilted.y).toBeCloseTo(6, 10);
  });

  it('refuses a ring that does not exist', () => {
    expect(() => pointOnRing(rings, 2, 0)).toThrow(/no ring 2/);
  });

  it('puts every rock in the tuning file on a ring that exists, within what the frame can draw', () => {
    expect(tuning.frame.rings.radii.length).toBeLessThanOrEqual(MAX_RINGS);
    for (const rock of tuning.frame.rocks) {
      expect(() => pointOnRing(tuning.frame.rings, rock.ring, rock.angle)).not.toThrow();
    }
  });
});
