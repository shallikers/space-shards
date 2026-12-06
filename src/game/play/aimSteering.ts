import type { Aim } from '../../core/input';

/** How the stick steers the ship. Set from the tuning file. */
export interface AimSteering {
  /** Pushed less than this share of the way, the stick does nothing: a resting thumb never turns the ship. */
  readonly deadZone: number;
  /** Pushed at least this share of the way, the ship also thrusts. */
  readonly thrustShare: number;
  /** Within this angle of the stick's direction, in degrees, the ship turns more gently, so it lines up without wobbling past. */
  readonly easeDegrees: number;
}

/**
 * Turn the stick's aim into the ship's controls: the ship turns towards the
 * way the stick points, at its normal turn speed, easing as it lines up, and
 * thrusts when the stick is pushed far enough. The ship handles just as it
 * does on the keyboard; the stick only chooses when to turn and thrust.
 *
 * The ship's angle is its turn anticlockwise from pointing up, in radians.
 * A turn of 1 turns it clockwise, as the right arrow does.
 */
export function steerByAim(aim: Aim, shipAngle: number, steering: AimSteering): { turn: number; thrust: boolean } {
  const pushed = Math.hypot(aim.x, aim.y);
  if (pushed < steering.deadZone) return { turn: 0, thrust: false };
  // The angle that would point the ship along the stick: its nose points (-sin, cos).
  const wanted = Math.atan2(-aim.x, aim.y);
  const off = Math.atan2(Math.sin(wanted - shipAngle), Math.cos(wanted - shipAngle));
  const ease = (Math.max(1, steering.easeDegrees) * Math.PI) / 180;
  // Wanted is anticlockwise of the ship (off > 0): turn anticlockwise, which is -1.
  const turn = Math.max(-1, Math.min(1, -off / ease));
  return { turn, thrust: pushed >= steering.thrustShare };
}
