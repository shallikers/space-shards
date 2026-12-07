import { type PlayBounds, wrap } from './wrap';

/** The numbers that set how the ship flies. Speeds are in play-area units per second. */
export interface ShipSettings {
  /** Degrees per second. */
  readonly turnSpeed: number;
  /** Units per second, every second. */
  readonly thrust: number;
  readonly topSpeed: number;
  /** About the share of its speed the ship loses each second with no thrust. */
  readonly drag: number;
  /** The brake's extra drag while it is held. */
  readonly brake: number;
}

/** What the player is asking the ship to do this moment. */
export interface ShipControls {
  /** -1 turns left (anticlockwise), 1 turns right, 0 holds the heading. */
  readonly turn: number;
  readonly thrust: boolean;
  /** How hard it thrusts, from 0 to 1. Full, unless given: a phone starts each thrust gently. */
  readonly thrustPower?: number;
  readonly brake: boolean;
}

/**
 * The player's ship: its rules, with no drawing.
 *
 * It flies as in the classic game. It turns on the spot and thrusts the way
 * its nose points. With no thrust it keeps drifting, slowing only gently, as
 * if space had a little drag. It never goes faster than its top speed, and it
 * wraps round the edges of the play area. The brake slows it, gently.
 */
export class Ship {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  /** Which way the nose points, in radians, anticlockwise from straight up. */
  angle = 0;
  /** Whether the ship thrust in its last update, so the view can light the engines. */
  thrusting = false;
  /** How the player was turning in the last update, from -1 to 1, so the view can lean the ship into the turn. */
  turning = 0;

  readonly #settings: ShipSettings;
  readonly #bounds: PlayBounds;

  constructor(settings: ShipSettings, bounds: PlayBounds) {
    this.#settings = settings;
    this.#bounds = bounds;
  }

  /** The way the nose points, as x and y of length 1. */
  get direction(): { x: number; y: number } {
    return { x: -Math.sin(this.angle), y: Math.cos(this.angle) };
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }

  /** Put the ship back in the middle, still, pointing up. */
  reset(): void {
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;
    this.thrusting = false;
    this.turning = 0;
  }

  update(seconds: number, controls: ShipControls): void {
    const settings = this.#settings;
    this.turning = Math.max(-1, Math.min(1, controls.turn));
    this.angle -= this.turning * ((settings.turnSpeed * Math.PI) / 180) * seconds;

    // Space's gentle drag, and the brake's, slow the ship by a share of its speed.
    const drag = settings.drag + (controls.brake ? settings.brake : 0);
    const keep = Math.exp(-drag * seconds);
    this.vx *= keep;
    this.vy *= keep;

    this.thrusting = controls.thrust;
    if (controls.thrust) {
      const { x, y } = this.direction;
      const power = Math.max(0, Math.min(1, controls.thrustPower ?? 1));
      this.vx += x * settings.thrust * power * seconds;
      this.vy += y * settings.thrust * power * seconds;
    }

    const speed = this.speed;
    if (speed > settings.topSpeed) {
      this.vx *= settings.topSpeed / speed;
      this.vy *= settings.topSpeed / speed;
    }

    this.x = wrap(this.x + this.vx * seconds, this.#bounds.halfWidth);
    this.y = wrap(this.y + this.vy * seconds, this.#bounds.halfHeight);
  }
}
