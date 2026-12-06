import { SeededRandom } from '../../../core/random';

/** The numbers that set how a frame letter moves. The game passes in the values from the tuning file. */
export interface FrameLetterMotion {
  /** How long a letter takes to fly in, in seconds. */
  readonly flyInSeconds: number;
  /** How far a letter overshoots its place before settling, as a share of the distance. 0 means none. */
  readonly flyInOvershoot: number;
  /** How long a shake lasts, in seconds. */
  readonly shakeSeconds: number;
  /** How far a letter moves at the start of a shake, in frame units. */
  readonly shakeDistance: number;
  /** How far a letter tilts at the start of a shake, in radians. */
  readonly shakeTilt: number;
}

/** Where a letter is drawn right now, in frame units, and its tilt in radians. */
export interface LetterPose {
  readonly x: number;
  readonly y: number;
  readonly tilt: number;
}

/**
 * One letter of the frame's lettering: its rules, with no drawing.
 *
 * A letter has a resting place. It can fly in to that place from a starting
 * point off the screen, and it can shake. Its view reads its pose each frame.
 */
export class FrameLetter {
  readonly letter: string;
  /** Where the letter rests, in frame units. */
  rest: { x: number; y: number };

  readonly #motion: FrameLetterMotion;
  readonly #random: SeededRandom;
  #flyFrom: { x: number; y: number } | null = null;
  #flyWait = 0;
  #flyElapsed = 0;
  #shakeLeft = 0;
  #pose: LetterPose;

  constructor(letter: string, rest: { x: number; y: number }, motion: FrameLetterMotion, seed: number) {
    this.letter = letter;
    this.rest = { ...rest };
    this.#motion = motion;
    this.#random = new SeededRandom(seed);
    this.#pose = { x: rest.x, y: rest.y, tilt: 0 };
  }

  /** Where the letter is drawn right now. */
  get pose(): LetterPose {
    return this.#pose;
  }

  /** True while the letter is still flying in, including any wait before it starts. */
  get isFlying(): boolean {
    return this.#flyFrom !== null;
  }

  /**
   * Fly in from a starting point, after waiting a moment. The letter is drawn
   * at the starting point while it waits, so it stays out of sight.
   */
  flyIn(from: { x: number; y: number }, waitSeconds: number): void {
    this.#flyFrom = { ...from };
    this.#flyWait = waitSeconds;
    this.#flyElapsed = 0;
    this.#pose = { x: from.x, y: from.y, tilt: this.#pose.tilt };
  }

  /** Start shaking. A new shake replaces one already running. */
  shake(): void {
    this.#shakeLeft = this.#motion.shakeSeconds;
  }

  /** Move the letter on by the time passed since the last update, in seconds. */
  update(seconds: number): void {
    let { x, y } = this.rest;

    if (this.#flyFrom) {
      if (this.#flyWait > 0) {
        this.#flyWait -= seconds;
        // Any time left over after the wait counts towards the flight.
        if (this.#flyWait < 0) this.#flyElapsed = -this.#flyWait;
      } else {
        this.#flyElapsed += seconds;
      }
      const t = this.#flyWait > 0 ? 0 : Math.min(1, this.#flyElapsed / this.#motion.flyInSeconds);
      const eased = easeOutBack(t, this.#motion.flyInOvershoot);
      x = this.#flyFrom.x + (this.rest.x - this.#flyFrom.x) * eased;
      y = this.#flyFrom.y + (this.rest.y - this.#flyFrom.y) * eased;
      if (t >= 1) this.#flyFrom = null;
    }

    let tilt = 0;
    if (this.#shakeLeft > 0) {
      this.#shakeLeft = Math.max(0, this.#shakeLeft - seconds);
      // The shake starts strong and dies away to nothing.
      const strength = this.#shakeLeft / this.#motion.shakeSeconds;
      x += (this.#random.next() * 2 - 1) * this.#motion.shakeDistance * strength;
      y += (this.#random.next() * 2 - 1) * this.#motion.shakeDistance * strength;
      tilt = (this.#random.next() * 2 - 1) * this.#motion.shakeTilt * strength;
    }

    this.#pose = { x, y, tilt };
  }
}

/**
 * Ease from 0 to 1, fast at first and slowing at the end, passing the end
 * slightly and settling back, like a letter landing with a bounce.
 */
export function easeOutBack(t: number, overshoot: number): number {
  const k = overshoot * 10;
  const u = t - 1;
  return 1 + (k + 1) * u * u * u + k * u * u;
}
