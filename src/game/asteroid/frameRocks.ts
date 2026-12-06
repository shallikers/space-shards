import type { FrameRider } from '../../shell/frame/frameArt';
import { Asteroid, type AsteroidSettings } from './asteroid';
import { AsteroidView } from './asteroidView';

/** Where one rock sits in the frame artwork. */
export interface FrameRockPlacement {
  readonly seed: number;
  /** Radius, in frame units. The screen is 9 frame units tall. */
  readonly radius: number;
  /** Which ring the rock rides, counting from 0. */
  readonly ring: number;
  /** How far round its ring it starts, in degrees. */
  readonly angle: number;
}

/**
 * Make the game's own rocks into riders for the frame's rings. Each tumbles at
 * its rest spin, in a colour of its own so it is not mistaken for a rock in play.
 *
 * This lives with the game, not the frame, so the frame stays reusable by
 * later games in the series, which can pass riders of their own.
 */
export function makeFrameRocks(
  placements: readonly FrameRockPlacement[],
  settings: Omit<AsteroidSettings, 'radius'>,
  colour: number,
): FrameRider[] {
  return placements.map((placed) => {
    const rock = new Asteroid(placed.seed, { ...settings, radius: placed.radius });
    const view = new AsteroidView(rock, colour);
    return {
      object: view.object,
      ring: placed.ring,
      angle: placed.angle,
      update(seconds: number): void {
        rock.update(seconds);
        view.update();
      },
      dispose(): void {
        view.dispose();
      },
    };
  });
}
