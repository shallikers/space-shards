import type { Rect } from './screenLayout';

/**
 * The bevelled edge round the play area, making the screen look set into the
 * plastic of the cabinet. It is four sloped strips, one on each side, sloping
 * down from the plastic to the screen.
 *
 * This is plain geometry, with no drawing, so the shading can be tested.
 */

/** One sloped strip: its four corners, in the same units as the rectangle it surrounds, and its shade. */
export interface BevelFace {
  readonly side: 'top' | 'right' | 'bottom' | 'left';
  /** Corners in order round the strip. x across, y down, as for page rectangles. */
  readonly corners: readonly (readonly [number, number])[];
  /** How brightly lit the strip is, from 0 (darkest) to 1 (brightest). */
  readonly shade: number;
}

/**
 * Work out the four bevel strips round a rectangle.
 *
 * @param inner The play area, which the bevel surrounds. y runs down.
 * @param width How wide each strip is.
 * @param lightAngle Where the light comes from, in degrees, anticlockwise from
 *   the right: 135 is the upper left.
 */
export function bevelFaces(inner: Rect, width: number, lightAngle: number): BevelFace[] {
  const l = inner.x;
  const t = inner.y;
  const r = inner.x + inner.width;
  const b = inner.y + inner.height;
  const w = width;

  // Which way the light lies, with y up.
  const a = (lightAngle * Math.PI) / 180;
  const light = { x: Math.cos(a), y: Math.sin(a) };
  // Each strip slopes down into the screen, so it faces in towards the middle of the screen.
  // With y up: the top strip faces down, the bottom strip faces up, and so on.
  const shade = (facingX: number, facingY: number): number => 0.5 + 0.5 * (facingX * light.x + facingY * light.y);

  return [
    { side: 'top', corners: [[l - w, t - w], [r + w, t - w], [r, t], [l, t]], shade: shade(0, -1) },
    { side: 'right', corners: [[r + w, t - w], [r + w, b + w], [r, b], [r, t]], shade: shade(-1, 0) },
    { side: 'bottom', corners: [[r + w, b + w], [l - w, b + w], [l, b], [r, b]], shade: shade(0, 1) },
    { side: 'left', corners: [[l - w, b + w], [l - w, t - w], [l, t], [l, b]], shade: shade(1, 0) },
  ];
}
