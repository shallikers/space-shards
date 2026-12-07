import type { Aim } from '../../core/input';
import { stickZone, type StickZones } from '../../core/stick';

/** How the stick steers. Set from the tuning file. */
export interface AimSteering extends StickZones {
  /** Within this angle of the stick's direction, in degrees, an aiming ship turns more gently, so it lines up without wobbling past. */
  readonly easeDegrees: number;
}

/** What the stick asks of the ship this frame: a turn, from -1 to 1 with 1 clockwise, and whether to thrust. */
export interface StickFlight {
  readonly turn: number;
  readonly thrust: boolean;
}

const STILL: StickFlight = { turn: 0, thrust: false };

/**
 * The stick aims: the ship turns towards the way it points, at its normal
 * turn speed, easing as it lines up. It never thrusts; a button does that.
 *
 * The ship's angle is its turn anticlockwise from pointing up, in radians.
 * A turn of 1 turns it clockwise, as the right arrow does.
 */
export function steerByAim(aim: Aim, shipAngle: number, steering: AimSteering): StickFlight {
  if (Math.hypot(aim.x, aim.y) < steering.deadZone) return STILL;
  // The angle that would point the ship along the stick: its nose points (-sin, cos).
  const wanted = Math.atan2(-aim.x, aim.y);
  const off = Math.atan2(Math.sin(wanted - shipAngle), Math.cos(wanted - shipAngle));
  const ease = (Math.max(1, steering.easeDegrees) * Math.PI) / 180;
  // Wanted is anticlockwise of the ship (off > 0): turn anticlockwise, which is -1.
  return { turn: Math.max(-1, Math.min(1, -off / ease)), thrust: false };
}

/**
 * The stick works like the arrow keys: pushed into the narrow zone at the
 * top, it thrusts; pushed anywhere else, it turns the ship left or right at
 * full speed, as the arrow keys do. Resting, it does nothing.
 */
export function steerByTurn(aim: Aim, steering: AimSteering): StickFlight {
  const zone = stickZone(aim, steering);
  if (zone === 'rest') return STILL;
  if (zone === 'thrust') return { turn: 0, thrust: true };
  // Pushed straight down, neither way: nothing, as there is no brake on phones.
  if (Math.abs(aim.x) < steering.deadZone / 2) return STILL;
  return { turn: Math.sign(aim.x), thrust: false };
}
