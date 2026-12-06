/**
 * Wrap a position round to the far side once it passes either edge, as
 * everything in play does: fly off the right and come back on the left.
 * @param half Half the width (or height) of the space, measured from its middle.
 */
export function wrap(value: number, half: number): number {
  const size = half * 2;
  return ((((value + half) % size) + size) % size) - half;
}

/** The play area's size, as half its width and half its height, measured from its middle. */
export interface PlayBounds {
  readonly halfWidth: number;
  readonly halfHeight: number;
}

/**
 * The shortest way from one position to another across a space that wraps
 * round, so two things either side of an edge count as close together.
 */
export function wrapDelta(delta: number, half: number): number {
  return wrap(delta, half);
}

/** Whether a point is inside the play area. */
export function isInside(x: number, y: number, bounds: PlayBounds): boolean {
  return Math.abs(x) <= bounds.halfWidth && Math.abs(y) <= bounds.halfHeight;
}
