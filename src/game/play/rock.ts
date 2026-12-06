import { Vector3 } from 'three';
import { SeededRandom } from '../../core/random';
import { Asteroid, type AsteroidSettings } from '../asteroid/asteroid';
import { type PlayBounds, wrap } from './wrap';

/** A rock's size band: 0 is large, 1 medium and 2 small. */
export type RockSize = 0 | 1 | 2;

/** The numbers for rocks in play. Each list holds one value per size, from large to small. */
export interface RockSettings {
  readonly radius: readonly number[];
  readonly hits: readonly number[];
  readonly score: readonly number[];
  readonly driftSpeed: readonly number[];
  /** How many pieces large and medium rocks break into. */
  readonly pieces: readonly { readonly fewest: number; readonly most: number }[];
  readonly knock: readonly number[];
  readonly spinKick: readonly number[];
  readonly settle: number;
  readonly splitSpeed: number;
  readonly hitShare: number;
}

/** The shape settings every rock shares. Each size sets its own radius. */
export type RockShapeSettings = Omit<AsteroidSettings, 'radius'>;

/** Reused for each hit's spin, so a hit creates no new vector. */
const spinChange = new Vector3();

/**
 * A rock in play: its rules, with no drawing.
 *
 * It drifts across the play area and wraps round the edges. A hit knocks it
 * and changes its tumble, and both then settle back: its speed to its size's
 * drift speed, and its spin to its rest spin. After enough hits it breaks.
 *
 * The pieces it breaks into are made when the rock is made, one size down,
 * so breaking costs nothing in the moment of the hit.
 */
export class Rock {
  readonly seed: number;
  readonly size: RockSize;
  readonly asteroid: Asteroid;
  readonly radius: number;
  /** The rock's size for hitting things. */
  readonly hitRadius: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Hits taken so far. */
  hits = 0;

  readonly #settings: RockSettings;
  readonly #shape: RockShapeSettings;
  readonly #bounds: PlayBounds;
  readonly #pieces: Asteroid[];

  constructor(
    seed: number,
    size: RockSize,
    settings: RockSettings,
    shape: RockShapeSettings,
    bounds: PlayBounds,
    place: { x: number; y: number; vx: number; vy: number },
    /** The rock's shape and spin, if it was already cut as a piece of a larger rock. */
    asteroid?: Asteroid,
  ) {
    this.seed = seed;
    this.size = size;
    this.#settings = settings;
    this.#shape = shape;
    this.#bounds = bounds;
    this.radius = settings.radius[size] ?? 1;
    this.hitRadius = this.radius * settings.hitShare;
    this.asteroid = asteroid ?? new Asteroid(seed, { ...shape, radius: this.radius });
    this.x = place.x;
    this.y = place.y;
    this.vx = place.vx;
    this.vy = place.vy;

    // Cut the pieces now, one size down. Small rocks burst into debris instead.
    const range = settings.pieces[size];
    const pieceRadius = settings.radius[size + 1];
    if (range && pieceRadius !== undefined) {
      const random = new SeededRandom(seed ^ 0x2c1b3c6d);
      const count = random.int(range.fewest, range.most);
      this.#pieces = Array.from({ length: count }, () =>
        new Asteroid(random.int(1, 0x7fffffff), { ...shape, radius: pieceRadius }),
      );
    } else {
      this.#pieces = [];
    }
  }

  /** How many hits this rock takes in all. */
  get hitsNeeded(): number {
    return this.#settings.hits[this.size] ?? 1;
  }

  /** How many pieces it breaks into: none for a small rock, which bursts. */
  get pieceCount(): number {
    return this.#pieces.length;
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }

  update(seconds: number): void {
    const settings = this.#settings;
    // Ease the speed back to the drift speed, keeping the direction.
    const drift = settings.driftSpeed[this.size] ?? 1;
    const speed = this.speed;
    if (speed > 0) {
      const next = drift + (speed - drift) * Math.exp(-settings.settle * seconds);
      this.vx *= next / speed;
      this.vy *= next / speed;
    }
    this.asteroid.settleSpin(seconds, settings.settle);
    this.asteroid.update(seconds);
    // Rocks slide fully off one edge before they come back on the other.
    this.x = wrap(this.x + this.vx * seconds, this.#bounds.halfWidth + this.radius);
    this.y = wrap(this.y + this.vy * seconds, this.#bounds.halfHeight + this.radius);
  }

  /**
   * Hit the rock at a point, by something moving in a direction of length 1.
   * The hit knocks the rock along that direction and spins it up. A hit off
   * the rock's centre spins it flat. A hit on a face tilted towards or away
   * from the viewer also tips it end over end: tilt says how far, from -1 to 1.
   * Returns true once the rock has taken all its hits and breaks.
   */
  hit(x: number, y: number, dx: number, dy: number, tilt: number): boolean {
    this.hits += 1;
    const settings = this.#settings;
    const knock = settings.knock[this.size] ?? 0;
    this.vx += dx * knock;
    this.vy += dy * knock;

    // The spin a push gives, as from the turning force of a push off-centre:
    // the offset from the centre crossed with the push.
    const rx = (x - this.x) / this.radius;
    const ry = (y - this.y) / this.radius;
    const rz = tilt * 0.6;
    spinChange.set(-rz * dy, rz * dx, rx * dy - ry * dx).multiplyScalar(settings.spinKick[this.size] ?? 0);
    this.asteroid.kickSpin(spinChange);
    return this.hits >= this.hitsNeeded;
  }

  /**
   * Break the rock into its pieces, one size down. They fly apart from where
   * the rock was, carried on by its movement and by the push that broke it.
   * A small rock has no pieces and returns none: it bursts into debris.
   */
  breakUp(dx: number, dy: number): Rock[] {
    const size = (this.size + 1) as RockSize;
    const count = this.#pieces.length;
    const random = new SeededRandom(this.seed ^ 0x1f83d9ab);
    const start = random.range(0, Math.PI * 2);
    const settings = this.#settings;
    return this.#pieces.map((piece, i) => {
      const angle = start + (i / count) * Math.PI * 2;
      const ox = Math.cos(angle);
      const oy = Math.sin(angle);
      const spread = this.radius * 0.45;
      const speed = settings.splitSpeed;
      const rock = new Rock(piece.seed, size, settings, this.#shape, this.#bounds, {
        x: this.x + ox * spread,
        y: this.y + oy * spread,
        vx: this.vx * 0.5 + ox * speed + dx * speed * 0.5,
        vy: this.vy * 0.5 + oy * speed + dy * speed * 0.5,
      }, piece);
      return rock;
    });
  }
}
