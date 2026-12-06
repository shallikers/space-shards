import { Group, Mesh, MeshStandardMaterial, Plane, Vector3 } from 'three';
import type { NumberWheels } from '../scores/numberWheels';
import { LETTER_WIDTH, type LetterFont } from './letterFont';
import { textStep, textWidth, type LetterPaint } from './textView';

/** Space around each drum between one digit and the next, as a share of a digit's height. */
const DIGIT_PITCH = 1.3;
/** The drum's radius, so that ten digits fit round it. */
const RADIUS = DIGIT_PITCH / (2 * Math.sin(Math.PI / 10));
/** How much of a digit's height shows above and below the middle of the window. */
const WINDOW = 0.62;

/**
 * Draws NumberWheels as a row of 3D drums, like the wheels of an old
 * mechanical counter. Each drum carries the digits 0 to 9 round its edge and
 * turns to its wheel's position. A window hides all but the front of each
 * drum, so a digit rolls up out of sight as the next rolls into view.
 *
 * The object's origin is the middle of the row's left edge. Call clip() once
 * the object is in its final place, so the window lines up.
 */
export class NumberDrumsView {
  readonly object = new Group();
  readonly #wheels: NumberWheels;
  readonly #drums: Group[] = [];
  readonly #face: MeshStandardMaterial;
  readonly #edge: MeshStandardMaterial;
  readonly #width: number;

  /** @param font Letters one unit tall. The object is scaled to the digits' height by its owner. */
  constructor(font: LetterFont, wheels: NumberWheels, paint: LetterPaint) {
    this.#wheels = wheels;
    this.#face = new MeshStandardMaterial({ color: paint.face, emissive: paint.face, emissiveIntensity: paint.glow, roughness: 0.45, metalness: 0.1, flatShading: true });
    this.#edge = new MeshStandardMaterial({ color: paint.edge, roughness: 0.6, metalness: 0.2, flatShading: true });
    const height = font.shape.height;
    this.#width = textWidth(wheels.digits, height);
    for (let d = 0; d < wheels.digits; d++) {
      const drum = new Group();
      drum.position.set(d * textStep(height) + (height * LETTER_WIDTH) / 2, 0, -RADIUS * height);
      for (let digit = 0; digit < 10; digit++) {
        const geometry = font.geometry(String(digit));
        if (!geometry) continue;
        const mesh = new Mesh(geometry, [this.#face, this.#edge]);
        // Each digit sits further round the drum, below the one before, facing outwards.
        const angle = (-digit * Math.PI * 2) / 10;
        mesh.position.set(0, RADIUS * height * Math.sin(angle), RADIUS * height * Math.cos(angle));
        mesh.rotation.x = -angle;
        drum.add(mesh);
      }
      this.#drums.push(drum);
      this.object.add(drum);
    }
    this.update();
  }

  /** The row's width, before scaling. */
  get width(): number {
    return this.#width;
  }

  /** Turn each drum to its wheel's position. Call once per frame, after updating the wheels. */
  update(): void {
    this.#wheels.positions.forEach((position, i) => {
      const drum = this.#drums[i];
      // Turning this way brings the next digit up from below, so the front of the drum rolls upwards.
      if (drum) drum.rotation.x = (-position * Math.PI * 2) / 10;
    });
  }

  /** Line the window up with where the object now sits in the scene. */
  clip(): void {
    this.object.updateWorldMatrix(true, false);
    const centre = new Vector3().setFromMatrixPosition(this.object.matrixWorld);
    const scale = new Vector3().setFromMatrixScale(this.object.matrixWorld).y;
    const half = WINDOW * scale;
    const planes = [
      new Plane(new Vector3(0, 1, 0), -(centre.y - half)),
      new Plane(new Vector3(0, -1, 0), centre.y + half),
      // Hide the back of each drum.
      new Plane(new Vector3(0, 0, 1), -(centre.z - RADIUS * scale * 0.5)),
    ];
    this.#face.clippingPlanes = planes;
    this.#edge.clippingPlanes = planes;
  }

  /** Free the colours. The digits' solids belong to the font. */
  dispose(): void {
    this.#face.dispose();
    this.#edge.dispose();
  }
}
