import { ExtrudeGeometry, Mesh, MeshStandardMaterial } from 'three';
import { buildLetterGeometry, type LetterShape } from '../../text/letterFont';
import type { FrameLetter } from './frameLetter';

/** The look of the letters. Set from the tuning file, so the art can be adjusted in one place. */
export interface LetterLook extends LetterShape {
  /** Colour of the letter's face. */
  readonly faceColour: number;
  /** Colour of the letter's sides and bevelled edge. */
  readonly edgeColour: number;
  /** How far each letter turns to face the play area, in radians, so its bevelled side shows. */
  readonly turn: number;
  /** How far each letter tips back, in radians, so its bevelled top edge shows. */
  readonly tip: number;
}

/**
 * Draws a FrameLetter as a low-poly 3D letter: its outline pushed out into a
 * solid, with a single cut bevel round the edge, leaning forward, lit like the
 * rocks. The face and the edge have different colours, which gives the dark
 * outlined, bevelled look of 1980s cabinet lettering.
 *
 * Each view owns its geometry and materials, and frees them in dispose().
 */
export class FrameLetterView {
  readonly object: Mesh<ExtrudeGeometry, MeshStandardMaterial[]>;
  readonly #letter: FrameLetter;

  /**
   * @param facing Which way the play area lies from this letter: 1 for right
   *   (the left-hand word), -1 for left (the right-hand word).
   */
  constructor(letter: FrameLetter, look: LetterLook, facing: 1 | -1) {
    this.#letter = letter;
    this.object = new Mesh(buildLetterGeometry(letter.letter, look), materialsFor(look));
    this.object.rotation.set(-look.tip, facing * look.turn, 0, 'YXZ');
    this.update();
  }

  /** Copy the letter's current pose into the drawing. Call once per frame. */
  update(): void {
    const { x, y, tilt, scale } = this.#letter.pose;
    this.object.position.set(x, y, 0);
    this.object.rotation.z = tilt;
    this.object.scale.setScalar(scale);
  }

  /** Free the graphics memory. Call when the letter is removed for good. */
  dispose(): void {
    this.object.geometry.dispose();
    for (const material of this.object.material) material.dispose();
  }
}

function materialsFor(look: LetterLook): MeshStandardMaterial[] {
  // ExtrudeGeometry draws its front and back with the first material, and its sides and bevel with the second.
  return [
    new MeshStandardMaterial({
      color: look.faceColour,
      emissive: look.faceColour,
      emissiveIntensity: 0.12,
      roughness: 0.45,
      metalness: 0.1,
      flatShading: true,
    }),
    new MeshStandardMaterial({ color: look.edgeColour, roughness: 0.6, metalness: 0.2, flatShading: true }),
  ];
}
