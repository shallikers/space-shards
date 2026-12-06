import { DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, RingGeometry } from 'three';

export interface ExplosionLook {
  readonly flashSeconds: number;
  readonly flashSize: number;
  readonly ringSeconds: number;
  readonly ringSize: number;
  readonly colour: number;
}

/**
 * The flash and shock ring when the ship is destroyed: a white-hot ball that
 * swells and fades, and a thin ring that spreads out across the play area.
 * The two meshes are made once and reused for every explosion.
 */
export class ExplosionView {
  readonly object = new Group();
  readonly #look: ExplosionLook;
  readonly #flash: Mesh<IcosahedronGeometry, MeshBasicMaterial>;
  readonly #ring: Mesh<RingGeometry, MeshBasicMaterial>;
  #age = Infinity;

  constructor(look: ExplosionLook) {
    this.#look = look;
    this.#flash = new Mesh(
      new IcosahedronGeometry(1, 1),
      new MeshBasicMaterial({ color: look.colour, transparent: true, depthWrite: false }),
    );
    this.#ring = new Mesh(
      new RingGeometry(0.86, 1, 48),
      new MeshBasicMaterial({ color: look.colour, transparent: true, depthWrite: false, side: DoubleSide }),
    );
    this.#flash.visible = false;
    this.#ring.visible = false;
    this.object.add(this.#ring, this.#flash);
  }

  /** Start an explosion at a point. */
  burst(x: number, y: number): void {
    this.#age = 0;
    this.#flash.position.set(x, y, 0);
    this.#ring.position.set(x, y, 0);
    this.update(0);
  }

  update(seconds: number): void {
    this.#age += seconds;
    const look = this.#look;
    const flash = Math.min(1, this.#age / look.flashSeconds);
    this.#flash.visible = flash < 1;
    if (this.#flash.visible) {
      this.#flash.scale.setScalar(Math.max(0.01, look.flashSize * (1 - (1 - flash) ** 3)));
      this.#flash.material.opacity = 1 - flash;
    }
    const ring = Math.min(1, this.#age / look.ringSeconds);
    this.#ring.visible = ring < 1;
    if (this.#ring.visible) {
      this.#ring.scale.setScalar(Math.max(0.01, look.ringSize * (1 - (1 - ring) ** 2)));
      this.#ring.material.opacity = 0.85 * (1 - ring);
    }
  }

  dispose(): void {
    this.#flash.geometry.dispose();
    this.#flash.material.dispose();
    this.#ring.geometry.dispose();
    this.#ring.material.dispose();
  }
}
