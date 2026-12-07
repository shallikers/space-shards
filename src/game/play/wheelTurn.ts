/** How the mouse wheel turns the ship. Set from the tuning file. */
export interface WheelSettings {
  /** How far each click of the wheel turns the ship, in degrees. */
  readonly stepDegrees: number;
  /** The most turn that can wait to be done, in degrees, however fast the wheel spins. */
  readonly mostDegrees: number;
}

/**
 * The mouse wheel's turn. Each click of the wheel adds a small turn, and
 * clicks stack up, to a limit, into a turn waiting to be done. The ship works
 * through it at its usual turn speed. A few clicks give a fine nudge; a fast
 * spin a bigger turn, never more than the limit.
 *
 * Wheel down turns clockwise, as the right arrow does.
 */
export class WheelTurn {
  readonly #settings: WheelSettings;
  /** The turn waiting to be done, in degrees, clockwise counting up. */
  #waiting = 0;

  constructor(settings: WheelSettings) {
    this.#settings = settings;
  }

  /** The turn still waiting, in degrees. For tests. */
  get waiting(): number {
    return this.#waiting;
  }

  /** Add the wheel's clicks to the turn waiting. */
  add(clicks: number): void {
    const most = this.#settings.mostDegrees;
    this.#waiting = Math.max(-most, Math.min(most, this.#waiting + clicks * this.#settings.stepDegrees));
  }

  /**
   * Take this frame's share of the waiting turn, at most the ship's turn
   * speed allows: a turn from -1 to 1, as the arrow keys give.
   *
   * @param others The turn the keys or stick already give this frame. The
   * wheel takes only the room they leave, and the rest keeps waiting.
   */
  take(seconds: number, turnSpeed: number, others = 0): number {
    const most = turnSpeed * seconds;
    if (!(most > 0) || this.#waiting === 0) return 0;
    const turn = Math.max(-1 - others, Math.min(1 - others, Math.max(-1, Math.min(1, this.#waiting / most))));
    if (turn === 0) return 0;
    this.#waiting -= turn * most;
    if (Math.abs(this.#waiting) < 1e-9) this.#waiting = 0;
    return turn;
  }

  /** Forget the waiting turn, as when the ship is lost. */
  clear(): void {
    this.#waiting = 0;
  }
}
