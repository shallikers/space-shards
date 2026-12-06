import { Group, type Object3D } from 'three';
import type { AsteroidView } from '../asteroid/asteroidView';
import type { Rock } from './rock';
import type { PlayBounds } from './wrap';

/** How far past its radius a rock can reach, as it is stretched and lumpy: ghosts show within this. */
const REACH = 1.8;

/**
 * Draws a rock in play, wrapping smoothly round the edges. Near an edge, a
 * copy of the rock shows past the opposite edge too, so the part that has
 * gone off one side is already coming on at the other. The copies share the
 * rock's shape and material, so they cost almost nothing.
 */
export class RockView {
  readonly object = new Group();
  readonly #rock: Rock;
  readonly #view: AsteroidView;
  readonly #bounds: PlayBounds;
  /** The copies: across, up or down, and diagonally, for a rock near a corner. */
  readonly #ghosts: Object3D[];

  constructor(rock: Rock, view: AsteroidView, bounds: PlayBounds) {
    this.#rock = rock;
    this.#view = view;
    this.#bounds = bounds;
    this.object.add(view.object);
    this.#ghosts = [0, 1, 2].map(() => {
      const ghost = view.object.clone();
      ghost.visible = false;
      this.object.add(ghost);
      return ghost;
    });
    this.update();
  }

  update(): void {
    const rock = this.#rock;
    this.#view.update();
    this.#view.object.position.set(rock.x, rock.y, 0);
    const reach = rock.radius * REACH;
    const { halfWidth, halfHeight } = this.#bounds;
    // Which way a copy sits: the far side, if the rock is near an edge.
    const across = rock.entering || Math.abs(rock.x) < halfWidth - reach ? 0 : -Math.sign(rock.x) * halfWidth * 2;
    const upDown = rock.entering || Math.abs(rock.y) < halfHeight - reach ? 0 : -Math.sign(rock.y) * halfHeight * 2;
    const offsets = [
      [across, 0],
      [0, upDown],
      [across, upDown],
    ] as const;
    const mesh = this.#view.object.children[0];
    this.#ghosts.forEach((ghost, i) => {
      const [dx, dy] = offsets[i] ?? [0, 0];
      ghost.visible = dx !== 0 || dy !== 0 ? (i < 2 || (across !== 0 && upDown !== 0)) : false;
      if (!ghost.visible) return;
      ghost.position.set(rock.x + dx, rock.y + dy, 0);
      // The copies turn with the rock.
      const ghostMesh = ghost.children[0];
      if (mesh && ghostMesh) ghostMesh.quaternion.copy(mesh.quaternion);
    });
  }

  dispose(): void {
    this.#view.dispose();
  }
}
