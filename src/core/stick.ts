import type { Aim } from './input';

/**
 * How far a thumb has pushed a stick: the thumb's offset from the stick's
 * middle, in screen pixels with y down, turned into an aim with y up whose
 * length is the share of the stick's reach, at most 1.
 */
export function stickAim(dx: number, dy: number, reach: number): Aim {
  if (!(reach > 0)) return { x: 0, y: 0 };
  const length = Math.hypot(dx, dy);
  const scale = length > reach ? 1 / length : 1 / reach;
  return { x: dx * scale, y: -dy * scale };
}

/** Whether the stick is pushed at least this share of the way to its edge. */
export function pushedFar(aim: Aim, share: number): boolean {
  return Math.hypot(aim.x, aim.y) >= share;
}
