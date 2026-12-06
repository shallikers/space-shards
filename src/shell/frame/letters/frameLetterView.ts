import { ExtrudeGeometry, Matrix4, Mesh, MeshStandardMaterial, Path, Shape, Vector2 } from 'three';
import { GLYPH_HEIGHT, GLYPH_WIDTH, glyphFor, type Point } from './glyphs';
import type { FrameLetter } from './frameLetter';

/** The look of the letters. Set from the tuning file, so the art can be adjusted in one place. */
export interface LetterLook {
  /** Height of a letter, in frame units. */
  readonly height: number;
  /** How far the letters lean forward: sideways shift per unit of height. */
  readonly slant: number;
  /** Depth of a letter, as a share of its height. */
  readonly depth: number;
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
 * The geometry and materials are shared by every view of the same letter,
 * because they never change.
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
    this.object = new Mesh(buildGeometry(letter.letter, look), materialsFor(look));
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
}

const geometryCache = new Map<string, ExtrudeGeometry>();
const materialCache = new Map<string, MeshStandardMaterial[]>();

function buildGeometry(letter: string, look: LetterLook): ExtrudeGeometry {
  const key = `${letter}:${look.height}:${look.slant}:${look.depth}`;
  const cached = geometryCache.get(key);
  if (cached) return cached;

  const glyph = glyphFor(letter);
  const shape = new Shape(glyph.outline.map(toVector));
  shape.holes = glyph.holes.map((hole) => new Path(hole.map(toVector)));

  const scale = look.height / GLYPH_HEIGHT;
  const depth = look.height * look.depth;
  const geometry = new ExtrudeGeometry(shape, {
    depth: depth / scale,
    bevelEnabled: true,
    // One bevel step keeps the edge a single flat cut, in the low-poly style.
    bevelSegments: 1,
    bevelThickness: 0.06,
    bevelSize: 0.05,
  });
  // Centre the letter on its own middle, so it rests, flies and tilts about its centre.
  geometry.translate(-GLYPH_WIDTH / 2, -GLYPH_HEIGHT / 2, -depth / scale);
  // Lean it forward, then scale it to size.
  geometry.applyMatrix4(new Matrix4().makeShear(0, 0, look.slant, 0, 0, 0));
  geometry.scale(scale, scale, scale);
  geometry.computeVertexNormals();

  geometryCache.set(key, geometry);
  return geometry;
}

function materialsFor(look: LetterLook): MeshStandardMaterial[] {
  const key = `${look.faceColour}:${look.edgeColour}`;
  const cached = materialCache.get(key);
  if (cached) return cached;
  // ExtrudeGeometry draws its front and back with the first material, and its sides and bevel with the second.
  const materials = [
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
  materialCache.set(key, materials);
  return materials;
}

function toVector([x, y]: Point): Vector2 {
  return new Vector2(x, y);
}
