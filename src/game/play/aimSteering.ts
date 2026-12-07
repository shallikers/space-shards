import type { Aim } from '../../core/input';
import { pushedFar } from '../../core/stick';

/** How the stick steers. Set from the tuning file. */
export interface AimSteering {
  /** Pushed less than this share of the way, the stick does nothing: a resting thumb never turns the ship. */
  readonly deadZone: number;
  /** Within this angle of the stick's direction, in degrees, the ship turns more gently, so it lines up without wobbling past. */
  readonly easeDegrees: number;
  /** When the stick thrusts: pushed at least this share of the way to its edge... */
  readonly thrustShare: number;
  /** ...with the ship facing within this many degrees of the way it is pushed. */
  readonly alignDegrees: number;
}

/** What the stick asks of the ship this frame: a turn, from -1 to 1 with 1 clockwise, and whether to thrust. */
export interface StickFlight {
  readonly turn: number;
  readonly thrust: boolean;
}

/**
 * The stick aims: the ship turns towards the way it points, at its normal
 * turn speed, easing as it lines up.
 *
 * If the stick also thrusts, pushing it to its edge thrusts, but only once the
 * ship faces the way it is pushed. So a hard push to a new direction turns the
 * ship on the spot first, and only then moves it.
 *
 * The ship's angle is its turn anticlockwise from pointing up, in radians.
 * A turn of 1 turns it clockwise, as the right arrow does.
 */
export function steerByAim(aim: Aim, shipAngle: number, steering: AimSteering, stickThrusts: boolean): StickFlight {
  if (Math.hypot(aim.x, aim.y) < steering.deadZone) return { turn: 0, thrust: false };
  // The angle that would point the ship along the stick: its nose points (-sin, cos).
  const wanted = Math.atan2(-aim.x, aim.y);
  const off = Math.atan2(Math.sin(wanted - shipAngle), Math.cos(wanted - shipAngle));
  const ease = (Math.max(1, steering.easeDegrees) * Math.PI) / 180;
  const facing = Math.abs(off) <= (steering.alignDegrees * Math.PI) / 180;
  return {
    // Wanted is anticlockwise of the ship (off > 0): turn anticlockwise, which is -1.
    turn: Math.max(-1, Math.min(1, -off / ease)),
    thrust: stickThrusts && facing && pushedFar(aim, steering.thrustShare),
  };
}

/** How a phone eases into thrust. Set from the tuning file. */
export interface ThrustRamp {
  /** The thrust's strength as it starts, as a share of full. */
  readonly start: number;
  /** How long it takes to build to full strength, in seconds. */
  readonly seconds: number;
}

/**
 * How hard to thrust, having thrust for this long without a break: gently at
 * first, building to full. A quick dab gives a small push, as a light tap of
 * the key does, while a long hold flies as the keyboard does.
 */
export function thrustPower(heldSeconds: number, ramp: ThrustRamp): number {
  if (!(ramp.seconds > 0)) return 1;
  const share = Math.max(0, Math.min(1, heldSeconds / ramp.seconds));
  return ramp.start + (1 - ramp.start) * share;
}
