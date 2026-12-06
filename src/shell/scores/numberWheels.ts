/** How the wheels roll. Set from the tuning file. */
export interface WheelMotion {
  /** The fastest a wheel turns, in digits per second. */
  readonly maxSpeed: number;
  /** How gently a wheel slows as it reaches its digit: higher slows later and more sharply. */
  readonly ease: number;
}

/**
 * The rules of a row of number wheels, like an old mechanical counter. Each
 * digit is a wheel of 0 to 9. When the number changes, each wheel rolls up to
 * its new digit, through the digits between, wrapping from 9 to 0. A wheel
 * whose digit is the same does not move. A new number arriving while the
 * wheels are still rolling just gives them a new digit to roll on to.
 *
 * It holds no drawing, so it can be tested alone. The view turns each wheel
 * to its position.
 */
export class NumberWheels {
  readonly digits: number;
  readonly #motion: WheelMotion;
  /** How far round each wheel has turned, in digits, most significant first. Grows without limit. */
  readonly #position: number[];
  readonly #target: number[];

  constructor(digits: number, motion: WheelMotion, value = 0) {
    if (!Number.isInteger(digits) || digits < 1) throw new Error(`A counter needs at least one wheel, not ${digits}`);
    this.digits = digits;
    this.#motion = motion;
    this.#position = digitsOf(value, digits);
    this.#target = [...this.#position];
  }

  /** Each wheel's position, from 0 up to (not including) 10. 3.5 is halfway from 3 to 4. */
  get positions(): readonly number[] {
    return this.#position.map((position) => ((position % 10) + 10) % 10);
  }

  /** True when every wheel has reached its digit. */
  get settled(): boolean {
    return this.#position.every((position, i) => position === this.#target[i]);
  }

  /** Roll on to a new number. Too large a number shows its last digits. */
  rollTo(value: number): void {
    digitsOf(value, this.digits).forEach((digit, i) => {
      const position = this.#position[i] ?? 0;
      // The next position, at or after where the wheel is now, that shows this digit.
      const steps = (((digit - Math.floor(position)) % 10) + 10) % 10;
      const target = Math.floor(position) + steps;
      // A wheel part-way past its digit already has to go round again.
      this.#target[i] = target < position ? target + 10 : target;
    });
  }

  /** Jump straight to a number, with no rolling. */
  setTo(value: number): void {
    const digits = digitsOf(value, this.digits);
    digits.forEach((digit, i) => {
      this.#position[i] = digit;
      this.#target[i] = digit;
    });
  }

  update(seconds: number): void {
    const { maxSpeed, ease } = this.#motion;
    this.#position.forEach((position, i) => {
      const target = this.#target[i] ?? position;
      const left = target - position;
      if (left <= 0) return;
      // Full speed while far from the digit, slowing as it arrives, but never stalling.
      const speed = Math.min(maxSpeed, 1 + left * ease);
      this.#position[i] = Math.min(target, position + speed * seconds);
    });
  }
}

/** A number's last `count` digits, most significant first, with zeros in front. */
function digitsOf(value: number, count: number): number[] {
  const whole = Math.max(0, Math.floor(value));
  return [...String(whole).padStart(count, '0').slice(-count)].map(Number);
}
