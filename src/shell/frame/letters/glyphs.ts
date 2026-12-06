/**
 * The outlines of Space Shards' own letters, as plain data.
 *
 * Each letter is drawn on a grid 1 unit wide and 1.3 units tall, with strokes
 * 0.3 units thick and cut corners, in a chunky, blocky 1980s style. Only the
 * letters the frame needs are drawn. The frame's view turns these outlines
 * into low-poly 3D letters.
 */

/** A point on a letter's grid: x across, y up. */
export type Point = readonly [number, number];

export interface Glyph {
  /** The letter's outer edge, in order around it. */
  readonly outline: readonly Point[];
  /** Holes cut through the letter, such as the inside of a P. */
  readonly holes: readonly (readonly Point[])[];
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
};

/** The glyph for a letter. Throws if the letter has not been drawn yet. */
export function glyphFor(letter: string): Glyph {
  const glyph = GLYPHS[letter.toUpperCase()];
  if (!glyph) throw new Error(`No glyph has been drawn for the letter "${letter}"`);
  return glyph;
}
