import { SeededRandom } from '../../../core/random';

/** The numbers that set how a frame letter moves. The game passes in the values from the tuning file. */
export interface FrameLetterMotion {
  /** How long a letter takes to fly in, in seconds. */
  readonly flyInSeconds: number;
  /** Strength of the bounce as a letter lands. 0 means none. 0.17 overshoots by about a tenth of the distance. */
  readonly flyInOvershoot: number;
  /** How long a shake lasts, in seconds. */
  readonly shakeSeconds: number;
  /** How far a letter moves at the start of a shake, in frame units. */
  readonly shakeDistance: number;
  /** How far a letter tilts at the start of a shake, in radians. */
  readonly shakeTilt: number;
  /** How long a letter takes to shrink into the distance and come back, in seconds. */
  readonly recedeSeconds: number;
  /** How small a letter gets at the furthest point, as a share of its size. */
  readonly recedeSmallest: number;
  /** How much a letter swells and shrinks while pulsing, as a share of its size. */
  readonly pulseAmount: number;
  /** How long one slow pulse takes, from large to small and back, in seconds. */
  readonly pulseSeconds: number;
  /** How far each letter's pulse lags the one before it, as a share of a pulse. */
  readonly pulseLag: number;
}

/** Where a letter is drawn right now, in frame units, its tilt in radians, and its size as a share of normal. */
export interface LetterPose {
  readonly x: number;
  readonly y: number;
  readonly tilt: number;
  readonly scale: number;
}

/**
 * One letter of the frame's lettering: its rules, with no drawing.
 *
 * A letter has a resting place. It can fly in to that place from a starting
 * point off the screen, shake, shrink into the distance and come back, and
 * pulse slowly. These can run at the same time. Its view reads its pose each
 * frame.
 */
export class FrameLetter {
  readonly letter: string;
  /** Where the letter rests, in frame units. */
  readonly rest: { readonly x: number; readonly y: number };

  readonly #motion: FrameLetterMotion;
  readonly #random: SeededRandom;
  #flyFrom: { x: number; y: number } | null = null;
  #flyWait = 0;
  #flyElapsed = 0;
  #shakeLeft = 0;
  #recedeWait = 0;
  #recedeElapsed: number | null = null;
  #pulsing = false;
  #pulseClock = 0;
  /** While a pulse is stopping: the half-pulse at whose end the letter is back at normal size. */
  #pulseStopAt: number | null = null;
  readonly #order: number;
  #pose: LetterPose;

  /**
   * @param order The letter's place in its word, counting from 0. It sets how
   *   far the letter's pulse lags behind the first letter's.
   */
  constructor(letter: string, rest: { x: number; y: number }, motion: FrameLetterMotion, seed: number, order = 0) {
    this.letter = letter;
    this.rest = { ...rest };
    this.#motion = motion;
    this.#random = new SeededRandom(seed);
    this.#order = order;
    this.#pose = { x: rest.x, y: rest.y, tilt: 0, scale: 1 };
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
    this.#pose = { ...this.#pose, x: from.x, y: from.y };
  }

  /** Start shaking. A new shake replaces one already running. */
  shake(): void {
    this.#shakeLeft = this.#motion.shakeSeconds;
  }

  /** Shrink into the distance and come back, after waiting a moment. */
  recede(waitSeconds: number): void {
    this.#recedeWait = waitSeconds;
    this.#recedeElapsed = 0;
  }

  /** True while the letter is shrinking away or coming back, including any wait before it starts. */
  get isReceding(): boolean {
    return this.#recedeElapsed !== null;
  }

  /**
   * Start or stop the slow pulse. Each letter's pulse starts from normal size,
   * once its lag has passed. When stopped, a letter finishes its current swell
   * or shrink and comes to rest at normal size, so it never jumps.
   */
  setPulsing(on: boolean): void {
    if (on) {
      this.#pulsing = true;
      this.#pulseStopAt = null;
      return;
    }
    if (!this.#pulsing) return;
    const turn = this.#pulseTurn();
    if (turn <= 0) this.#endPulse();
    else this.#pulseStopAt = Math.floor(turn * 2) + 1;
  }

  /** How many pulses this letter has made so far. Below 0 while it waits for its lag. */
  #pulseTurn(): number {
    return this.#pulseClock / this.#motion.pulseSeconds - this.#order * this.#motion.pulseLag;
  }

  #endPulse(): void {
    this.#pulsing = false;
    this.#pulseClock = 0;
    this.#pulseStopAt = null;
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

    let scale = 1;
    if (this.#recedeElapsed !== null) {
      if (this.#recedeWait > 0) {
        this.#recedeWait -= seconds;
        if (this.#recedeWait < 0) this.#recedeElapsed = -this.#recedeWait;
      } else {
        this.#recedeElapsed += seconds;
      }
      const t = this.#recedeWait > 0 ? 0 : Math.min(1, this.#recedeElapsed / this.#motion.recedeSeconds);
      // Smoothly out to the smallest size at the halfway point, and smoothly back.
      const away = (1 - Math.cos(t * Math.PI * 2)) / 2;
      scale *= 1 - (1 - this.#motion.recedeSmallest) * away;
      if (t >= 1) this.#recedeElapsed = null;
    }

    if (this.#pulsing) {
      this.#pulseClock += seconds;
      const turn = this.#pulseTurn();
      if (this.#pulseStopAt !== null && turn * 2 >= this.#pulseStopAt) this.#endPulse();
      else if (turn > 0) scale *= 1 + this.#motion.pulseAmount * Math.sin(turn * Math.PI * 2);
    }

    this.#pose = { x, y, tilt, scale };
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
