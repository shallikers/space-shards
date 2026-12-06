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
