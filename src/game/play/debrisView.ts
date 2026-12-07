import { Group, Mesh, MeshStandardMaterial, TetrahedronGeometry } from 'three';
import type { SeededRandom } from '../../core/random';

/** One spray of debris or sparks. */
export interface Spray {
  readonly x: number;
  readonly y: number;
  /** The movement the spray inherits, for example from a rock that burst. */
  readonly vx: number;
  readonly vy: number;
  readonly count: number;
  /** How fast pieces fly out. */
  readonly speed: number;
  readonly size: number;
  /** How long each piece lasts before it has faded out, in seconds. */
  readonly seconds: number;
  readonly colour: number;
  /** How much the pieces glow, from 0 (lit only by the light) upwards: sparks glow. */
  readonly glow: number;
}

interface Piece {
  readonly mesh: Mesh<TetrahedronGeometry, MeshStandardMaterial>;
  vx: number;
  vy: number;
  spinX: number;
  spinY: number;
  age: number;
  life: number;
}

/**
 * Debris and sparks: small low-poly chips that fly out, tumble and fade.
 *
 * The pieces come from a fixed pool and are reused, so a burst never creates
 * new objects mid-game. If every piece is in use, the oldest is taken.
 */
export class DebrisView {
  readonly object = new Group();
  readonly #geometry = new TetrahedronGeometry(1, 0);
  readonly #pieces: Piece[];
  readonly #random: SeededRandom;

  constructor(poolSize: number, random: SeededRandom) {
    this.#random = random;
    this.#pieces = Array.from({ length: poolSize }, () => {
      const material = new MeshStandardMaterial({ transparent: true, flatShading: true, roughness: 0.8 });
      const mesh = new Mesh(this.#geometry, material);
      mesh.visible = false;
      this.object.add(mesh);
      return { mesh, vx: 0, vy: 0, spinX: 0, spinY: 0, age: 0, life: 0 };
    });
  }

  spray(spray: Spray): void {
    const random = this.#random;
    for (let i = 0; i < spray.count; i++) {
      const piece = this.#takePiece();
      const angle = random.range(0, Math.PI * 2);
      const speed = spray.speed * random.range(0.4, 1);
      piece.vx = spray.vx + Math.cos(angle) * speed;
      piece.vy = spray.vy + Math.sin(angle) * speed;
      piece.spinX = random.range(-8, 8);
      piece.spinY = random.range(-8, 8);
      piece.age = 0;
      piece.life = spray.seconds * random.range(0.7, 1);
      const { mesh } = piece;
      mesh.visible = true;
      mesh.position.set(spray.x, spray.y, 0);
      mesh.scale.setScalar(spray.size * random.range(0.6, 1.3));
      mesh.material.color.setHex(spray.colour);
      mesh.material.emissive.setHex(spray.colour);
      mesh.material.emissiveIntensity = spray.glow;
      mesh.material.opacity = 1;
    }
  }

  update(seconds: number): void {
    for (const piece of this.#pieces) {
      if (!piece.mesh.visible) continue;
      piece.age += seconds;
      if (piece.age >= piece.life) {
        piece.mesh.visible = false;
        continue;
      }
      const { mesh } = piece;
      mesh.position.x += piece.vx * seconds;
      mesh.position.y += piece.vy * seconds;
      mesh.rotation.x += piece.spinX * seconds;
      mesh.rotation.y += piece.spinY * seconds;
      mesh.material.opacity = 1 - piece.age / piece.life;
    }
  }

  /** A free piece, or the oldest if all are in use. */
  #takePiece(): Piece {
    let oldest = this.#pieces[0] as Piece;
    for (const piece of this.#pieces) {
      if (!piece.mesh.visible) return piece;
      if (piece.age / piece.life > oldest.age / oldest.life) oldest = piece;
    }
    return oldest;
  }

  dispose(): void {
    this.#geometry.dispose();
    for (const piece of this.#pieces) piece.mesh.material.dispose();
  }
}
