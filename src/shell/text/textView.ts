import { Group, Mesh, MeshStandardMaterial, type Plane } from 'three';
import { LETTER_WIDTH, type LetterFont } from './letterFont';

/** The colours of a piece of text. */
export interface LetterPaint {
  /** Colour of the letters' faces. */
  readonly face: number;
  /** Colour of the letters' sides and bevelled edges. */
  readonly edge: number;
  /** How much the faces glow by themselves, from 0 to 1, so they read in shadow. */
  readonly glow: number;
}

export type TextAlign = 'left' | 'centre' | 'right';

/** The gap between letters, as a share of a letter's width. */
const LETTER_GAP = 0.18;

/**
 * A line of text in 3D letters, laid out left to right. Its object's origin
 * is at the middle of the line's height, on its left edge, centre or right
 * edge, as aligned.
 *
 * The text owns its colours. Its letters' solids belong to the font.
 */
export class TextView {
  readonly object = new Group();
  readonly text: string;
  readonly #face: MeshStandardMaterial;
  readonly #edge: MeshStandardMaterial;
  readonly #width: number;

  constructor(font: LetterFont, text: string, paint: LetterPaint, align: TextAlign = 'centre') {
    this.text = text;
    this.#face = new MeshStandardMaterial({ roughness: 0.45, metalness: 0.1, flatShading: true });
    this.#edge = new MeshStandardMaterial({ roughness: 0.6, metalness: 0.2, flatShading: true });
    this.setPaint(paint);

    const characters = [...text];
    const step = textStep(font.shape.height);
    this.#width = textWidth(characters.length, font.shape.height);
    const start = align === 'left' ? 0 : align === 'right' ? -this.#width : -this.#width / 2;
    characters.forEach((character, i) => {
      const geometry = font.geometry(character);
      if (!geometry) return;
      const letter = new Mesh(geometry, [this.#face, this.#edge]);
      letter.position.x = start + i * step + (font.shape.height * LETTER_WIDTH) / 2;
      this.object.add(letter);
    });
  }

  /** The line's width, in scene units. */
  get width(): number {
    return this.#width;
  }

  /** Change the text's colours. */
  setPaint(paint: LetterPaint): void {
    this.#face.color.set(paint.face);
    this.#face.emissive.set(paint.face);
    this.#face.emissiveIntensity = paint.glow;
    this.#edge.color.set(paint.edge);
  }

  /** Hide the parts of the text beyond these planes, for example to keep scrolling text inside a window. */
  setClipping(planes: Plane[]): void {
    this.#face.clippingPlanes = planes;
    this.#edge.clippingPlanes = planes;
  }

  /** Free the text's colours. The letters' solids belong to the font. */
  dispose(): void {
    this.#face.dispose();
    this.#edge.dispose();
  }
}

/** The distance from one letter to the next, for letters of a given height. */
export function textStep(height: number): number {
  return height * LETTER_WIDTH * (1 + LETTER_GAP);
}

/** The width of a line of a given number of characters. */
export function textWidth(characters: number, height: number): number {
  if (characters === 0) return 0;
  return textStep(height) * (characters - 1) + height * LETTER_WIDTH;
}
