import { describe, expect, it } from 'vitest';
import { MenuRocks } from '../../src/game/asteroid/menuRocks';
import { ROCK_LOOKS, ROCK_SHAPE, SAUCER_LOOK } from '../../src/game/shardsSetup';
import { tuning } from '../../src/tuning';

const bounds = { halfWidth: 40 / 3, halfHeight: 10 };
const STEP = 1 / 60;

function makeBackdrop(seed = 3): MenuRocks {
  return new MenuRocks(tuning.menuRocks, {
    rocks: tuning.play.rocks, shape: ROCK_SHAPE, rockLooks: ROCK_LOOKS, saucer: tuning.play.saucers, saucerLook: SAUCER_LOOK, bounds,
  }, seed);
}

describe('MenuRocks', () => {
  it("shows the tuning file's number of the game's rocks", () => {
    const backdrop = makeBackdrop();
    expect(backdrop.rocks.length).toBe(tuning.menuRocks.count);
    // Only sizes the game really makes for each material.
    for (const rock of backdrop.rocks) expect(tuning.play.rocks.materials[rock.material].sizes).toContain(rock.size);
    backdrop.dispose();
  });

  it('wraps its rocks round the edges, as in play, so they never drift away', () => {
    const backdrop = makeBackdrop();
    for (let t = 0; t < 60; t += STEP) backdrop.update(STEP);
    for (const view of backdrop.object.children) {
      // Each rock's own drawing sits inside the play area; only its wrap-round copies reach past the edge.
      const [own] = view.children;
      expect(Math.abs(own?.position.x ?? 0)).toBeLessThanOrEqual(bounds.halfWidth);
      expect(Math.abs(own?.position.y ?? 0)).toBeLessThanOrEqual(bounds.halfHeight);
    }
    backdrop.dispose();
  });

  it('has a saucer pass now and then, which leaves again', () => {
    const backdrop = makeBackdrop();
    let passed = false;
    let left = false;
    for (let t = 0; t < tuning.menuRocks.saucerGap.most * 3; t += STEP) {
      backdrop.update(STEP);
      if (backdrop.saucerPassing) passed = true;
      else if (passed) left = true;
    }
    expect(passed).toBe(true);
    expect(left).toBe(true);
    backdrop.dispose();
  });

  it('mixes the materials, across a few home screens', () => {
    const materials = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5]) {
      const backdrop = makeBackdrop(seed);
      for (const rock of backdrop.rocks) materials.add(rock.material);
      backdrop.dispose();
    }
    expect([...materials].sort()).toEqual(['grey', 'iron', 'slate']);
  });

  it('starts with no rocks overlapping, and they bounce apart when they meet', () => {
    const backdrop = makeBackdrop();
    const rocks = backdrop.rocks;
    for (let i = 0; i < rocks.length; i++) {
      for (let j = i + 1; j < rocks.length; j++) {
        expect(rocks[i]!.distanceTo(rocks[j]!.x, rocks[j]!.y)).toBeGreaterThan(rocks[i]!.reach * 0.6);
      }
    }
    // Two rocks sent at each other change direction.
    const [a, b] = rocks;
    Object.assign(a!, { x: -3, y: 0, vx: 1, vy: 0 });
    Object.assign(b!, { x: 3, y: 0, vx: -1, vy: 0 });
    for (let t = 0; t < 12 && a!.vx > 0; t += STEP) backdrop.update(STEP);
    expect(a!.vx).toBeLessThan(0);
    backdrop.dispose();
  });
});
