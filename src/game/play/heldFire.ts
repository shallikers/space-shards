/**
 * Firing while fire is held down. A press fires at once, as it always has.
 * Held, fire goes on shooting, one shot every `every` seconds. The bullets'
 * own limit, four in flight, still holds, so holding fire gives a steady
 * stream, not a wall of bullets.
 *
 * If fire is held while no shot can be fired, such as while a ship flies in,
 * the first shot goes the moment one can.
 */
export class HeldFire {
  readonly #every: number;
  /** The wait until the next held shot, in seconds. */
  #wait = 0;

  /** @param every The time between shots while fire is held, in seconds. */
  constructor(every: number) {
    this.#every = every;
  }

  /** Fire was just pressed, and fired: the next held shot waits a full gap. */
  pressed(): void {
    this.#wait = this.#every;
  }

  /**
   * Move on a frame. Returns true if a held shot should fire now.
   * @param held Whether fire is held down.
   * @param canFire Whether a shot can be fired now: a ship in play, and not paused.
   */
  update(seconds: number, held: boolean, canFire: boolean): boolean {
    if (!held || !canFire) {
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
