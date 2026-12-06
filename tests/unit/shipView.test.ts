import { describe, expect, it } from 'vitest';
import type { Mesh, MeshStandardMaterial } from 'three';
import { Ship } from '../../src/game/play/ship';
import { ShipView } from '../../src/game/play/shipView';
import { ShipModel } from '../../src/game/ship/shipModel';
import { tuning } from '../../src/tuning';

const STEP = 1 / 60;
const { invulnerable } = tuning.play;

describe('ShipView safety shell', () => {
  it('shows steadily while the ship is safe, fades smoothly over the last second, and never blinks', () => {
    const ship = new Ship(tuning.play.ship, { halfWidth: 10, halfHeight: 10 });
    const view = new ShipView(ship, new ShipModel(tuning.ship), {
      length: tuning.ship.length, bank: 20, bankRate: 6,
      invulnerable: { look: 'shield', colour: invulnerable.colour, breathe: invulnerable.breathe },
    });
    const shell = view.object.children[1] as Mesh<never, MeshStandardMaterial>;
    const { opacity, opacityBreath } = invulnerable.breathe;
    for (let left = invulnerable.seconds; left > 0; left -= STEP) {
      view.update(STEP, left);
      // Never hidden while the ship is safe: no blinking.
      expect(shell.visible).toBe(true);
      const fade = Math.min(1, left);
      expect(shell.material.opacity).toBeGreaterThanOrEqual(opacity * fade - 1e-9);
      expect(shell.material.opacity).toBeLessThanOrEqual((opacity + opacityBreath) * fade + 1e-9);
    }
    view.update(STEP, 0);
    expect(shell.visible).toBe(false);
    view.dispose();
  });
});
