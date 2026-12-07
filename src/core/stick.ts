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

/** Where a stick worked like the arrow keys is pushed: resting, turning, or in the thrust zone at the top. */
export type StickZone = 'rest' | 'turn' | 'thrust';

/** The zones of a stick worked like the arrow keys. Set from the tuning file. */
export interface StickZones {
  /** Pushed less than this share of the way, the stick is resting. */
  readonly deadZone: number;
  /** The thrust zone starts this share of the way out... */
  readonly thrustShare: number;
  /** ...and reaches this many degrees either side of straight up. Everything else is turning. */
  readonly thrustDegrees: number;
}

/** Which zone the stick is pushed into. */
export function stickZone(aim: Aim, zones: StickZones): StickZone {
  const pushed = Math.hypot(aim.x, aim.y);
  if (pushed < zones.deadZone) return 'rest';
  const fromUp = (Math.abs(Math.atan2(aim.x, aim.y)) * 180) / Math.PI;
  return pushed >= zones.thrustShare && fromUp <= zones.thrustDegrees ? 'thrust' : 'turn';
}
