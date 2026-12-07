/**
 * Firing while fire is held down. A press fires at once, as it always has.
 * Held, fire goes on shooting, one shot every `every` seconds. The bullets'
 * own limit, four in flight, still holds, so holding fire gives a steady
 * stream, not a wall of bullets.
 *
 * If fire is held while no shot can be fired, such as while a ship flies in,
 * the first shot goes the moment one can. The one exception is a pause: the
 * press that ends it may still be held, so held fire waits until it is let go.
 */
export class HeldFire {
  readonly #every: number;
  /** The wait until the next held shot, in seconds. */
  #wait = 0;
  /** Set when a pause ends: fire already held is ignored until it is let go. */
  #latched = false;

  /** @param every The time between shots while fire is held, in seconds. */
  constructor(every: number) {
    this.#every = every;
  }

  /** Fire was just pressed, and fired: the next held shot waits a full gap. A fresh press also ends a latch. */
  pressed(): void {
    this.#wait = this.#every;
    this.#latched = false;
  }

  /** Ignore fire that is already held until it is let go, so the press that ends a pause does not also shoot. */
  latch(): void {
    this.#latched = true;
  }

  /**
   * Move on a frame. Returns true if a held shot should fire now.
   * @param held Whether fire is held down.
   * @param canFire Whether a shot can be fired now: a ship in play, and not paused.
   */
  update(seconds: number, held: boolean, canFire: boolean): boolean {
    if (!held) this.#latched = false;
    if (!held || !canFire || this.#latched) {
      this.#wait = 0;
      return false;
    }
    this.#wait -= seconds;
    if (this.#wait > 0) return false;
    // Keep the beat steady, but after a long frame start a fresh gap rather than fire shots that were missed.
    this.#wait += this.#every;
    if (this.#wait <= 0) this.#wait = this.#every;
    return true;
  }
}
