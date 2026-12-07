import { Group, Mesh, MeshStandardMaterial, OctahedronGeometry } from 'three';
import type { Bullets } from './bullets';

export interface BulletLook {
  readonly length: number;
  readonly colour: number;
  /** How long a bullet flies, so it can fade at the end of its flight. */
  readonly lifetime: number;
}

/**
 * Draws the bullets: one glowing gold shard for each bullet in the pool,
 * pointing the way it flies and fading as its flight ends.
 */
export class BulletsView {
  readonly object = new Group();
  readonly #bullets: Bullets;
  readonly #look: BulletLook;
  readonly #geometry = new OctahedronGeometry(0.5, 0);
  readonly #meshes: Mesh<OctahedronGeometry, MeshStandardMaterial>[];

  constructor(bullets: Bullets, look: BulletLook) {
    this.#bullets = bullets;
    this.#look = look;
    this.#meshes = bullets.all.map(() => {
      const material = new MeshStandardMaterial({
        color: look.colour, emissive: look.colour, emissiveIntensity: 1.2, transparent: true, flatShading: true,
      });
      const mesh = new Mesh(this.#geometry, material);
      // Long and thin along its own y axis.
      mesh.scale.set(look.length * 0.3, look.length, look.length * 0.3);
      mesh.visible = false;
      this.object.add(mesh);
      return mesh;
    });
  }

  update(): void {
    this.#bullets.all.forEach((bullet, i) => {
      const mesh = this.#meshes[i];
      if (!mesh) return;
      mesh.visible = bullet.active;
      if (!bullet.active) return;
      mesh.position.set(bullet.x, bullet.y, 0);
      mesh.rotation.z = Math.atan2(-bullet.vx, bullet.vy);
      const left = 1 - bullet.age / this.#look.lifetime;
      mesh.material.opacity = Math.min(1, left * 4);
    });
  }

  dispose(): void {
    this.#geometry.dispose();
    for (const mesh of this.#meshes) mesh.material.dispose();
  }
}
