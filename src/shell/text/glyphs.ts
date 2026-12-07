/**
 * The outlines of Space Shards' own letters, digits and symbols, as plain data.
 *
 * Each character is drawn on a grid 1 unit wide and 1.3 units tall, with
 * strokes 0.3 units thick and cut corners, in a chunky, blocky 1980s style.
 * Every character has the same width, like an arcade screen's lettering, so
 * columns of scores line up. The views turn these outlines into low-poly 3D
 * letters.
 */

/** A point on a letter's grid: x across, y up. */
export type Point = readonly [number, number];

export interface GlyphPart {
  /** The part's outer edge, in order around it, anticlockwise. */
  readonly outline: readonly Point[];
  /** Holes cut through the part, such as the inside of a P. */
  readonly holes: readonly (readonly Point[])[];
}

export interface Glyph extends GlyphPart {
  /** Separate solid pieces inside the character's holes, such as the C inside ©. */
  readonly islands?: readonly GlyphPart[];
}

/** Every letter is this wide, in grid units. */
export const GLYPH_WIDTH = 1;
/** Every letter is this tall, in grid units. */
export const GLYPH_HEIGHT = 1.3;

const W = GLYPH_WIDTH;
const H = GLYPH_HEIGHT;
/** Stroke thickness. */
const s = 0.3;
/** Size of a cut corner. */
const c = 0.15;
/** Bottom and top of a middle bar. */
const m0 = (H - s) / 2;
const m1 = (H + s) / 2;

export const GLYPHS: Readonly<Record<string, Glyph>> = {
  S: {
    outline: [
      [0, 0], [W - c, 0], [W, c], [W, (H + s) / 2 - c], [W - c, (H + s) / 2], [s, (H + s) / 2],
      [s, H - s], [W, H - s], [W, H], [c, H], [0, H - c], [0, (H - s) / 2 + c], [c, (H - s) / 2],
      [W - s, (H - s) / 2], [W - s, s], [0, s],
    ],
    holes: [],
  },
  P: {
    outline: [[0, 0], [s, 0], [s, 0.5], [W - c, 0.5], [W, 0.5 + c], [W, H - c], [W - c, H], [0, H]],
    holes: [[[s, 0.5 + s], [W - s, 0.5 + s], [W - s, H - s], [s, H - s]]],
  },
  A: {
    outline: [[0, 0], [s, 0], [s, 0.455], [W - s, 0.455], [W - s, 0], [W, 0], [W, H - 0.3], [W - 0.3, H], [0.3, H], [0, H - 0.3]],
    holes: [[[s, 0.755], [W - s, 0.755], [W - s, H - s - 0.08], [W - s - 0.08, H - s], [s + 0.08, H - s], [s, H - s - 0.08]]],
  },
  C: {
    outline: [[c, 0], [W, 0], [W, s], [s, s], [s, H - s], [W, H - s], [W, H], [c, H], [0, H - c], [0, c]],
    holes: [],
  },
  E: {
    outline: [
      [c, 0], [W, 0], [W, s], [s, s], [s, (H - s) / 2], [0.8, (H - s) / 2], [0.8, (H + s) / 2], [s, (H + s) / 2],
      [s, H - s], [W, H - s], [W, H], [c, H], [0, H - c], [0, c],
    ],
    holes: [],
  },
  H: {
    outline: [
      [0, 0], [s, 0], [s, (H - s) / 2], [W - s, (H - s) / 2], [W - s, 0], [W, 0], [W, H], [W - s, H],
      [W - s, (H + s) / 2], [s, (H + s) / 2], [s, H], [0, H],
    ],
    holes: [],
  },
  R: {
    outline: [[0, 0], [s, 0], [s, 0.45], [0.55, 0.45], [0.7, 0], [W, 0], [0.82, 0.52], [W, 0.62], [W, H - c], [W - c, H], [0, H]],
    holes: [[[s, 0.75], [W - s, 0.75], [W - s, H - s], [s, H - s]]],
  },
  D: {
    outline: [[0, 0], [W - 0.3, 0], [W, 0.3], [W, H - 0.3], [W - 0.3, H], [0, H]],
    holes: [[[s, s], [W - s - 0.1, s], [W - s, s + 0.1], [W - s, H - s - 0.1], [W - s - 0.1, H - s], [s, H - s]]],
  },
  B: {
    outline: [[0, 0], [W - c, 0], [W, c], [W, m0], [W - 0.1, 0.65], [W, m1], [W, H - c], [W - c, H], [0, H]],
    holes: [[[s, s], [W - s, s], [W - s, m0], [s, m0]], [[s, m1], [W - s, m1], [W - s, H - s], [s, H - s]]],
  },
  F: {
    outline: [[0, 0], [s, 0], [s, m0], [0.8, m0], [0.8, m1], [s, m1], [s, H - s], [W, H - s], [W, H], [c, H], [0, H - c]],
    holes: [],
  },
  G: {
    outline: [
      [c, 0], [W - c, 0], [W, c], [W, 0.65], [0.5, 0.65], [0.5, 0.42], [W - s, 0.42], [W - s, s], [s, s],
      [s, H - s], [W, H - s], [W, H], [c, H], [0, H - c], [0, c],
    ],
    holes: [],
  },
  I: {
    outline: [
      [0.1, 0], [0.9, 0], [0.9, s], [0.65, s], [0.65, H - s], [0.9, H - s], [0.9, H], [0.1, H], [0.1, H - s],
      [0.35, H - s], [0.35, s], [0.1, s],
    ],
    holes: [],
  },
  J: {
    outline: [[c, 0], [W - c, 0], [W, c], [W, H], [0.4, H], [0.4, H - s], [W - s, H - s], [W - s, s], [s, s], [s, 0.45], [0, 0.45], [0, c]],
    holes: [],
  },
  K: {
    outline: [[0, 0], [s, 0], [s, 0.5], [0.65, 0], [W, 0], [0.55, 0.65], [W, H], [0.65, H], [s, m1], [s, H], [0, H]],
    holes: [],
  },
  L: {
    outline: [[c, 0], [W, 0], [W, s], [s, s], [s, H], [0, H], [0, c]],
    holes: [],
  },
  M: {
    outline: [[0, 0], [s, 0], [s, 0.8], [0.5, 0.55], [W - s, 0.8], [W - s, 0], [W, 0], [W, H], [0.75, H], [0.5, 0.9], [0.25, H], [0, H]],
    holes: [],
  },
  N: {
    outline: [[0, 0], [s, 0], [s, 0.75], [W - s, 0], [W, 0], [W, H], [W - s, H], [W - s, 0.55], [s, H], [0, H]],
    holes: [],
  },
  O: {
    outline: [[0.3, 0], [W - 0.3, 0], [W, 0.3], [W, H - 0.3], [W - 0.3, H], [0.3, H], [0, H - 0.3], [0, 0.3]],
    holes: [[[s, s + 0.1], [s + 0.1, s], [W - s - 0.1, s], [W - s, s + 0.1], [W - s, H - s - 0.1], [W - s - 0.1, H - s], [s + 0.1, H - s], [s, H - s - 0.1]]],
  },
  Q: {
    outline: [[0.3, 0], [W, 0], [W, H - 0.3], [W - 0.3, H], [0.3, H], [0, H - 0.3], [0, 0.3]],
    holes: [[[s, s + 0.1], [s + 0.1, s], [0.5, s], [W - s, 0.5], [W - s, H - s - 0.1], [W - s - 0.1, H - s], [s + 0.1, H - s], [s, H - s - 0.1]]],
  },
  T: {
    outline: [[0.35, 0], [0.65, 0], [0.65, H - s], [W, H - s], [W, H], [0, H], [0, H - s], [0.35, H - s]],
    holes: [],
  },
  U: {
    outline: [[c, 0], [W - c, 0], [W, c], [W, H], [W - s, H], [W - s, s], [s, s], [s, H], [0, H], [0, c]],
    holes: [],
  },
  V: {
    outline: [[0.3, 0], [0.7, 0], [W, H], [W - s, H], [0.5, 0.35], [s, H], [0, H]],
    holes: [],
  },
  W: {
    outline: [[0.1, 0], [0.4, 0], [0.5, 0.35], [0.6, 0], [0.9, 0], [W, H], [0.72, H], [0.68, 0.45], [0.5, 0.85], [0.32, 0.45], [0.28, H], [0, H]],
    holes: [],
  },
  X: {
    outline: [[0, 0], [s, 0], [0.5, 0.45], [W - s, 0], [W, 0], [0.68, 0.65], [W, H], [W - s, H], [0.5, 0.85], [s, H], [0, H], [0.32, 0.65]],
    holes: [],
  },
  Y: {
    outline: [[0.35, 0], [0.65, 0], [0.65, 0.55], [W, H], [W - s, H], [0.5, 0.85], [s, H], [0, H], [0.35, 0.55]],
    holes: [],
  },
  Z: {
    outline: [[0, 0], [W, 0], [W, s], [0.45, s], [W, H - s], [W, H], [0, H], [0, H - s], [0.55, H - s], [0, s]],
    holes: [],
  },
  '0': {
    outline: [[c, 0], [W - c, 0], [W, c], [W, H - c], [W - c, H], [c, H], [0, H - c], [0, c]],
    holes: [[[s, s], [W - s, s], [W - s, H - s], [s, H - s]]],
  },
  '1': {
    outline: [[0.15, 0], [0.85, 0], [0.85, s], [0.65, s], [0.65, H], [0.4, H], [0.15, 1.05], [0.35, 0.95], [0.35, s], [0.15, s]],
    holes: [],
  },
  '2': {
    outline: [
      [0, 0], [W, 0], [W, s], [s, s], [s, m0], [W - c, m0], [W, m0 + c], [W, H - c], [W - c, H], [c, H], [0, H - c],
      [0, H - s], [W - s, H - s], [W - s, m1], [c, m1], [0, m1 - c],
    ],
    holes: [],
  },
  '3': {
    outline: [
      [c, 0], [W - c, 0], [W, c], [W, H - c], [W - c, H], [0, H], [0, H - s], [W - s, H - s], [W - s, m1], [0.25, m1],
      [0.25, m0], [W - s, m0], [W - s, s], [0, s], [0, c],
    ],
    holes: [],
  },
  '4': {
    outline: [[0.6, 0], [0.9, 0], [0.9, 0.35], [W, 0.35], [W, 0.6], [0.9, 0.6], [0.9, H], [0.6, H], [0, 0.55], [0, 0.35], [0.6, 0.35]],
    holes: [[[0.6, 0.6], [0.6, 0.95], [0.3, 0.6]]],
  },
  '5': {
    outline: [
      [c, 0], [W - c, 0], [W, c], [W, m1 - c], [W - c, m1], [s, m1], [s, H - s], [W, H - s], [W, H], [0, H], [0, m0],
      [W - s, m0], [W - s, s], [0, s], [0, c],
    ],
    holes: [],
  },
  '6': {
    outline: [[c, 0], [W - c, 0], [W, c], [W, m1 - c], [W - c, m1], [s, m1], [s, H - s], [W, H - s], [W, H], [c, H], [0, H - c], [0, c]],
    holes: [[[s, s], [W - s, s], [W - s, m0], [s, m0]]],
  },
  '7': {
    outline: [[0.3, 0], [0.6, 0], [W, H - s], [W, H], [0, H], [0, H - s], [0.65, H - s]],
    holes: [],
  },
  '8': {
    outline: [
      [c, 0], [W - c, 0], [W, c], [W, m0], [W - 0.1, 0.65], [W, m1], [W, H - c], [W - c, H], [c, H], [0, H - c], [0, m1],
      [0.1, 0.65], [0, m0], [0, c],
    ],
    holes: [[[s, s], [W - s, s], [W - s, m0], [s, m0]], [[s, m1], [W - s, m1], [W - s, H - s], [s, H - s]]],
  },
  '9': {
    outline: [[0, 0], [W - c, 0], [W, c], [W, H - c], [W - c, H], [c, H], [0, H - c], [0, m0 + c], [c, m0], [W - s, m0], [W - s, s], [0, s]],
    holes: [[[s, m1], [W - s, m1], [W - s, H - s], [s, H - s]]],
  },
  '.': {
    outline: [[0.35, 0], [0.65, 0], [0.65, s], [0.35, s]],
    holes: [],
  },
  ',': {
    outline: [[0.25, 0], [0.45, 0], [0.65, 0.2], [0.65, 0.45], [0.35, 0.45], [0.35, 0.2]],
    holes: [],
  },
  '-': {
    outline: [[0.15, m0], [0.85, m0], [0.85, m1], [0.15, m1]],
    holes: [],
  },
  '©': {
    outline: [[0.3, 0.15], [0.7, 0.15], [1, 0.45], [1, 0.85], [0.7, 1.15], [0.3, 1.15], [0, 0.85], [0, 0.45]],
    holes: [[[0.36, 0.3], [0.64, 0.3], [0.85, 0.51], [0.85, 0.79], [0.64, 1], [0.36, 1], [0.15, 0.79], [0.15, 0.51]]],
    islands: [
      {
        outline: [[0.35, 0.42], [0.68, 0.42], [0.68, 0.54], [0.47, 0.54], [0.47, 0.76], [0.68, 0.76], [0.68, 0.88], [0.35, 0.88]],
        holes: [],
      },
    ],
  },
};

/** True for characters drawn as empty space. */
export function isBlank(character: string): boolean {
  return character === ' ';
}

/** The glyph for a letter. Throws if the letter has not been drawn yet. */
export function glyphFor(letter: string): Glyph {
  const glyph = GLYPHS[letter.toUpperCase()];
  if (!glyph) throw new Error(`No glyph has been drawn for the letter "${letter}"`);
  return glyph;
}
