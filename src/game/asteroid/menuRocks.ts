import { Group } from 'three';
import type { Backdrop } from '../../shell/shell';
import { SeededRandom } from '../../core/random';
import { Asteroid, type AsteroidSettings } from './asteroid';
import { AsteroidView } from './asteroidView';

export interface MenuRocksSettings {
  readonly seeds: readonly number[];
  readonly radius: number;
  readonly driftSpeed: number;
  readonly colour: number;
}

/**
 * A few dark rocks drifting slowly behind the menu screens, wrapping round
 * the play area's edges, so the home screens never look still.
 */
export class MenuRocks implements Backdrop {
  readonly object = new Group();
  readonly #rocks: { rock: Asteroid; view: AsteroidView; vx: number; vy: number }[];
  readonly #halfWidth: number;
  readonly #halfHeight: number;

  constructor(settings: MenuRocksSettings, rockSettings: Omit<AsteroidSettings, 'radius'>, width: number, height: number) {
    this.#halfWidth = width / 2 + settings.radius;
    this.#halfHeight = height / 2 + settings.radius;
    this.#rocks = settings.seeds.map((seed) => {
      const random = new SeededRandom(seed);
      const rock = new Asteroid(seed, { ...rockSettings, radius: settings.radius });
      const view = new AsteroidView(rock, settings.colour);
      // Behind the text.
      view.object.position.set(random.range(-width / 2, width / 2), random.range(-height / 2, height / 2), -6);
      const angle = random.range(0, Math.PI * 2);
      this.object.add(view.object);
      return { rock, view, vx: Math.cos(angle) * settings.driftSpeed, vy: Math.sin(angle) * settings.driftSpeed };
    });
  }

  update(seconds: number): void {
    for (const { rock, view, vx, vy } of this.#rocks) {
      rock.update(seconds);
      view.update();
      const position = view.object.position;
      position.x = wrap(position.x + vx * seconds, this.#halfWidth);
      position.y = wrap(position.y + vy * seconds, this.#halfHeight);
    }
  }

  dispose(): void {
    for (const { view } of this.#rocks) view.dispose();
  }
}

/** Wrap a position round to the far side once it passes either edge. */
function wrap(value: number, half: number): number {
  if (value > half) return value - half * 2;
  if (value < -half) return value + half * 2;
  return value;
}
