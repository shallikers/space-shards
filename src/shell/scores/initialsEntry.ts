const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * The rules of entering three initials, arcade style. Up and down change the
 * current letter, wrapping from Z to A. Select or right moves on, and left
 * moves back. Selecting the last letter finishes.
 */
export class InitialsEntry {
  readonly #letters = [0, 0, 0];
  #current = 0;
  #done = false;

  /** The letters so far. */
  get initials(): string {
    return this.#letters.map((index) => ALPHABET[index] ?? 'A').join('');
  }

  /** Which letter is being changed, from 0 to 2. */
  get current(): number {
    return this.#current;
  }

  get done(): boolean {
    return this.#done;
  }

  /** Change the current letter: +1 is the next letter in the alphabet, -1 the one before. */
  change(step: -1 | 1): void {
    if (this.#done) return;
    const index = this.#letters[this.#current] ?? 0;
    this.#letters[this.#current] = (index + step + ALPHABET.length) % ALPHABET.length;
  }

  /** Move to the next letter, or finish after the last one. */
  next(): void {
    if (this.#done) return;
    if (this.#current === this.#letters.length - 1) this.#done = true;
    else this.#current++;
  }

  /** Move back to the letter before. */
  back(): void {
    if (!this.#done && this.#current > 0) this.#current--;
  }

  /** Make a letter the current one, for example when it is clicked. */
  pick(index: number): void {
    if (!this.#done && Number.isInteger(index) && index >= 0 && index < this.#letters.length) this.#current = index;
  }
}
