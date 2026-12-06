import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';
import type { Asteroid } from './asteroid';

/**
 * Draws an Asteroid. It builds a three.js mesh from the rock's shape once,
 * then copies the rock's facing on every frame.
 *
 * The material is a placeholder until the art test settles the rocks' look.
 * A different colour can be passed in, for example for rocks shown as
 * decoration in the frame, so they stand apart from the rocks in play.
 */
export class AsteroidView {
  /** The three.js object to add to a scene. */
  readonly object = new Group();
  readonly #asteroid: Asteroid;
  readonly #mesh: Mesh<BufferGeometry, MeshStandardMaterial>;

  constructor(asteroid: Asteroid, colour = 0x8c8c8c) {
    this.#asteroid = asteroid;
    this.#mesh = new Mesh(buildGeometry(asteroid), new MeshStandardMaterial({
      color: colour,
      roughness: 0.9,
      metalness: 0,
      flatShading: true,
    }));
    this.object.add(this.#mesh);
    this.update();
  }

  /** Copy the rock's current state into the drawing. Call once per frame. */
  update(): void {
    this.#mesh.quaternion.copy(this.#asteroid.orientation);
  }

  /** Free the graphics memory. Call when the rock is removed for good. */
  dispose(): void {
    this.#mesh.geometry.dispose();
    this.#mesh.material.dispose();
  }
}

/**
 * Each face gets its own copy of its three corners, so each face can have
 * its own flat lighting. This is what gives the faceted low-poly look.
 */
function buildGeometry(asteroid: Asteroid): BufferGeometry {
  const { vertices, faces } = asteroid.shape;
  const positions: number[] = [];
  for (const face of faces) {
    for (const index of face) {
      const corner = vertices[index];
      if (!corner) throw new Error(`Rock ${asteroid.seed}: face uses missing corner ${index}`);
      positions.push(...corner);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
