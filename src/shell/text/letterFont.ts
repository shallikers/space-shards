import { ExtrudeGeometry, Matrix4, Path, Shape, Vector2 } from 'three';
import { GLYPH_HEIGHT, GLYPH_WIDTH, glyphFor, isBlank, type GlyphPart, type Point } from './glyphs';

/** The solid shape of the letters. Set from the tuning file. */
export interface LetterShape {
  /** Height of a letter, in the units of the scene it is drawn in. */
  readonly height: number;
  /** How far the letters lean forward: sideways shift per unit of height. */
  readonly slant: number;
  /** Depth of a letter, as a share of its height. */
  readonly depth: number;
  /** How far the bevel cuts in from the letter's outline, as a share of its height. */
  readonly bevelSize: number;
  /** How far the bevel cuts back from the letter's face, as a share of its height. */
  readonly bevelDepth: number;
}

/** Each character's width, as a share of its height. Every character has the same width. */
export const LETTER_WIDTH = GLYPH_WIDTH / GLYPH_HEIGHT;

/**
 * Builds the low-poly 3D solid for each character: its outline pushed out,
 * with a single cut bevel round the edge, leaning forward, centred on its
 * own middle.
 *
 * A font builds each character once and shares it between every piece of
 * text that uses it. Whoever makes the font disposes it, after the texts
 * that use it are gone.
 */
export class LetterFont {
  readonly shape: LetterShape;
  readonly #built = new Map<string, ExtrudeGeometry>();

  constructor(shape: LetterShape) {
    this.shape = shape;
  }

  /** The solid for one character, or null for a space. */
  geometry(character: string): ExtrudeGeometry | null {
    if (isBlank(character)) return null;
    const key = character.toUpperCase();
    let geometry = this.#built.get(key);
    if (!geometry) {
      geometry = buildLetterGeometry(key, this.shape);
      this.#built.set(key, geometry);
    }
    return geometry;
  }

  /** Free the graphics memory of every character built. */
  dispose(): void {
    for (const geometry of this.#built.values()) geometry.dispose();
    this.#built.clear();
  }
}

/** Build one character's solid. ExtrudeGeometry draws its front and back with material 0, and its sides and bevel with material 1. */
export function buildLetterGeometry(character: string, look: LetterShape): ExtrudeGeometry {
  const glyph = glyphFor(character);
  const shapes = [glyph, ...(glyph.islands ?? [])].map(toShape);

  const scale = look.height / GLYPH_HEIGHT;
  const depth = look.height * look.depth;
  const geometry = new ExtrudeGeometry(shapes, {
    depth: depth / scale,
    bevelEnabled: true,
    // One bevel step keeps the edge a single flat cut, in the low-poly style.
    bevelSegments: 1,
    bevelThickness: look.bevelDepth * GLYPH_HEIGHT,
    bevelSize: look.bevelSize * GLYPH_HEIGHT,
  });
  // Centre the letter on its own middle, so it rests, flies and tilts about its centre.
  geometry.translate(-GLYPH_WIDTH / 2, -GLYPH_HEIGHT / 2, -depth / scale);
  // Lean it forward, then scale it to size.
  geometry.applyMatrix4(new Matrix4().makeShear(0, 0, look.slant, 0, 0, 0));
  geometry.scale(scale, scale, scale);
  geometry.computeVertexNormals();
  return geometry;
}

function toShape(part: GlyphPart): Shape {
  const shape = new Shape(part.outline.map(toVector));
  shape.holes = part.holes.map((hole) => new Path(hole.map(toVector)));
  return shape;
}

function toVector([x, y]: Point): Vector2 {
  return new Vector2(x, y);
}
