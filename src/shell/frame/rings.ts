/**
 * The sweeping rings in the frame artwork, like the rings of a planet seen at
 * an angle. All rings share one centre, tilt and flatness, and differ in size.
 *
 * This is plain geometry, with no drawing, so rocks can be placed along the
 * rings and the placement tested on its own. The frame's background shader
 * draws the rings from the same numbers.
 */
export interface RingSettings {
  /** The rings' shared centre, in frame units, measured from the middle of the screen, with y up. */
  readonly centre: { readonly x: number; readonly y: number };
  /** How far the rings are tilted, in degrees, anticlockwise. */
  readonly tilt: number;
  /** How flat the rings are: height divided by width. 1 is a circle. */
  readonly flatness: number;
  /** The width of each ring, in frame units. Up to 8 rings. */
  readonly radii: readonly number[];
  /** Thickness of each ring's line, in frame units. */
  readonly lineWidth: number;
  /** Colour of the rings. */
  readonly colour: number;
  /** How bright the rings are, from 0 (hidden) to 1. */
  readonly brightness: number;
  /** Width of the soft glow round each ring, as a multiple of its line's thickness. */
  readonly glowWidth: number;
  /** How bright the glow is, compared with the line. */
  readonly glowStrength: number;
  /** Where round the rings they glow brightest, in degrees, measured as for pointOnRing. */
  readonly streakAngle: number;
  /** How bright the rings are away from their brightest stretch, from 0 (hidden) to 1 (even all round). */
  readonly streakFloor: number;
}

/** The largest number of rings the background shader can draw. */
export const MAX_RINGS = 8;

/**
 * A point on a ring, in frame units with y up.
 *
 * @param ring Which ring, counting from 0.
 * @param angle How far round the ring, in degrees, anticlockwise from the
 *   end of its long axis.
 */
export function pointOnRing(rings: RingSettings, ring: number, angle: number): { x: number; y: number } {
  const radius = rings.radii[ring];
  if (radius === undefined) throw new Error(`There is no ring ${ring}. There are ${rings.radii.length} rings.`);
  const a = (angle * Math.PI) / 180;
  const tilt = (rings.tilt * Math.PI) / 180;
  // A point on a flattened circle, then turned by the tilt and moved to the centre.
  const x = radius * Math.cos(a);
  const y = radius * rings.flatness * Math.sin(a);
  return {
    x: rings.centre.x + x * Math.cos(tilt) - y * Math.sin(tilt),
    y: rings.centre.y + x * Math.sin(tilt) + y * Math.cos(tilt),
  };
}
