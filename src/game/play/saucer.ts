import type { SeededRandom } from '../../core/random';
import type { PlayBounds } from './wrap';

/** The numbers for flying saucers, from the tuning file. Distances are in play-area units, times in seconds. */
export interface SaucerSettings {
  /** The first level saucers visit. */
  readonly fromLevel: number;
  /** The wait before each saucer comes, picked between these, while the player has the ship. */
  readonly gapSeconds: { readonly fewest: number; readonly most: number };
  /** Points for shooting one down. */
  readonly score: number;
  /** Its size for hitting things: a circle of this radius. */
  readonly radius: number;
  /** How big the circles it flies are: their radius. */
  readonly loopRadius: number;
  /** How long each circle takes. */
  readonly loopSeconds: number;
  /** How fast it drifts across the screen as it circles, in units per second. Below loop speed, so its path makes loops. */
  readonly driftSpeed: number;
  /** How fast it spins about its middle, in turns per second. */
  readonly spinSpeed: number;
  /** How far above or below the middle its path may run, as a share of half the play area's height. */
  readonly pathHeight: number;
  /** The least speed, in units per second, at which the ship must fly towards it to ram it. Slower, they pass harmlessly. */
  readonly ramSpeed: number;
}

/**
 * A flying saucer: its rules, with no drawing.
 *
 * It comes in from beyond the left or right edge and flies smooth circles as
 * it drifts across the screen, spinning as it goes. If nobody shoots it, it
 * leaves past the other edge. It does not wrap round, and it passes over the
 * rocks. Shooting it is worth a lot of points.
 *
 * Its path is a circle whose centre drifts in a straight line, so the loops
 * are smooth all the way.
 */
export class Saucer {
  x = 0;
  y = 0;
  /** Its spin about its middle, in radians. */
  spin = 0;
  /** How long it has been flying. */
  age = 0;
  /** False once it has been shot down or has left. */
  active = true;

  readonly #settings: SaucerSettings;
  readonly #bounds: PlayBounds;
  /** Its path: where the circle's centre starts, which way it drifts (1 is right), the height it drifts along, and which way it circles. */
  readonly #startX: number;
  readonly #direction: 1 | -1;
  readonly #height: number;
  readonly #turn: 1 | -1;
  readonly #phase: number;

  constructor(settings: SaucerSettings, bounds: PlayBounds, random: SeededRandom) {
    this.#settings = settings;
    this.#bounds = bounds;
    this.#direction = random.next() < 0.5 ? 1 : -1;
    this.#turn = random.next() < 0.5 ? 1 : -1;
    this.#height = random.range(-settings.pathHeight, settings.pathHeight) * bounds.halfHeight;
    // Start far enough out that the whole circle is off screen.
    const outside = bounds.halfWidth + settings.loopRadius + settings.radius;
    this.#startX = -this.#direction * outside;
    // Start on the side of the circle nearest the screen, heading in.
    this.#phase = this.#direction === 1 ? 0 : Math.PI;
    this.#place();
  }

  /** How fast it moves round its circles, in units per second. */
  get loopSpeed(): number {
    return (Math.PI * 2 * this.#settings.loopRadius) / this.#settings.loopSeconds;
  }

  /** Which way it is heading across the screen: 1 to the right, -1 to the left. */
  get direction(): 1 | -1 {
    return this.#direction;
  }

  update(seconds: number): void {
    if (!this.active) return;
    this.age += seconds;
    this.spin += seconds * this.#settings.spinSpeed * Math.PI * 2;
    this.#place();
    // Gone once the whole circle is past the far edge.
    const centre = this.#centreX();
    const outside = this.#bounds.halfWidth + this.#settings.loopRadius + this.#settings.radius;
    if (centre * this.#direction > outside) this.active = false;
  }

  /** Whether a point is inside the saucer. */
  touches(x: number, y: number): boolean {
    return this.active && Math.hypot(x - this.x, y - this.y) < this.#settings.radius;
  }

  #centreX(): number {
    return this.#startX + this.#direction * this.#settings.driftSpeed * this.age;
  }

  #place(): void {
    const { loopRadius, loopSeconds } = this.#settings;
    const angle = this.#phase + this.#turn * (this.age / loopSeconds) * Math.PI * 2;
    this.x = this.#centreX() + loopRadius * Math.cos(angle);
    this.y = this.#height + loopRadius * Math.sin(angle);
  }
}
