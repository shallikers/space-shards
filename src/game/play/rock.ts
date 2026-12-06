import { Quaternion, Vector3 } from 'three';
import { SeededRandom } from '../../core/random';
import { Asteroid, type AsteroidSettings } from '../asteroid/asteroid';
import { breakShape, centreOf, chipShape, equalRadius, moveShape, type BreakSettings } from '../asteroid/fracture';
import type { RockShape, Vec3 } from '../asteroid/rockShape';
import { type PlayBounds, wrap, wrapDelta } from './wrap';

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
  /** How the broken faces of chips and pieces look. */
  readonly breakSurface: BreakSettings;
  /** How deep a hit chips into a rock, as a share of its size. */
  readonly chipDepth: number;
  /** How fast a chip flies off. */
  readonly chipSpeed: number;
}

/** A chip knocked off a rock by a hit: its shape and spin, where it is and how it moves. */
export interface Chip {
  readonly asteroid: Asteroid;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

/** The shape settings every rock shares. Each size sets its own radius. */
export type RockShapeSettings = Omit<AsteroidSettings, 'radius'>;

/** Reused for each hit's spin, so a hit creates no new vector. */
const spinChange = new Vector3();
const local = new Vector3();
const facing = new Quaternion();

/**
 * A rock in play: its rules, with no drawing.
 *
 * It drifts across the play area and wraps round the edges: the part past
 * one edge shows at the other, so it slides smoothly across. A new rock can
 * start outside the play area and drift in: it wraps only once it is fully
 * inside. A hit knocks it
 * and changes its tumble, and both then settle back: its speed to its size's
 * drift speed, and its spin to its rest spin. After enough hits it breaks.
 *
 * Each hit that does not break it knocks a chip off the side it was hit
 * from. When it breaks, its own shape is cut into pieces, one size down,
 * which fly apart. Each piece's size for hitting things comes from its shape.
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
  /** True while the rock is still drifting in from outside the play area. It wraps only once fully inside. */
  entering = false;

  readonly #settings: RockSettings;
  readonly #shape: RockShapeSettings;
  readonly #bounds: PlayBounds;
  readonly #pieceCount: number;
  readonly #random: SeededRandom;
  #chip: Chip | null = null;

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
    // A piece cut from a larger rock is as big as its shape; a new rock is its size's radius.
    this.radius = asteroid ? equalRadius(asteroid.shape) : settings.radius[size] ?? 1;
    this.hitRadius = this.radius * settings.hitShare;
    this.asteroid = asteroid ?? new Asteroid(seed, { ...shape, radius: this.radius });
    this.x = place.x;
    this.y = place.y;
    this.vx = place.vx;
    this.vy = place.vy;

    // How many pieces it will break into. Small rocks burst into debris instead.
    this.#random = new SeededRandom(seed ^ 0x2c1b3c6d);
    const range = settings.pieces[size];
    this.#pieceCount = range ? this.#random.int(range.fewest, range.most) : 0;
  }

  /** How many hits this rock takes in all. */
  get hitsNeeded(): number {
    return this.#settings.hits[this.size] ?? 1;
  }

  /**
   * The way from the rock's centre to a point, taking the shortest way round
   * the edges, so a point just past one edge counts as close to a rock just
   * inside the other. A rock still drifting in does not wrap.
   */
  offsetTo(x: number, y: number): { x: number; y: number } {
    if (this.entering) return { x: x - this.x, y: y - this.y };
    return { x: wrapDelta(x - this.x, this.#bounds.halfWidth), y: wrapDelta(y - this.y, this.#bounds.halfHeight) };
  }

  /** The distance from the rock's centre to a point, the shortest way round the edges. */
  distanceTo(x: number, y: number): number {
    const offset = this.offsetTo(x, y);
    return Math.hypot(offset.x, offset.y);
  }

  /** How many pieces it breaks into: none for a small rock, which bursts. */
  get pieceCount(): number {
    return this.#pieceCount;
  }

  /** The chip the last hit knocked off, if any. Taking it clears it. */
  takeChip(): Chip | null {
    const chip = this.#chip;
    this.#chip = null;
    return chip;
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
    this.x += this.vx * seconds;
    this.y += this.vy * seconds;
    const { halfWidth, halfHeight } = this.#bounds;
    if (this.entering) {
      if (Math.abs(this.x) + this.radius <= halfWidth && Math.abs(this.y) + this.radius <= halfHeight) this.entering = false;
      return;
    }
    this.x = wrap(this.x, halfWidth);
    this.y = wrap(this.y, halfHeight);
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
    const offset = this.offsetTo(x, y);
    const rx = offset.x / this.radius;
    const ry = offset.y / this.radius;
    const rz = tilt * 0.6;
    spinChange.set(-rz * dy, rz * dx, rx * dy - ry * dx).multiplyScalar(settings.spinKick[this.size] ?? 0);
    this.asteroid.kickSpin(spinChange);
    const broken = this.hits >= this.hitsNeeded;
    if (!broken) this.#knockChip(offset.x, offset.y, tilt);
    return broken;
  }

  /** Knock a chip off the side facing a point, given from the rock's centre. */
  #knockChip(ox: number, oy: number, tilt: number): void {
    const settings = this.#settings;
    // Chip from the edge facing the shot, angled up towards the viewer, so the scar shows.
    const result = chipShape(
      this.asteroid.shape, this.#toLocal(ox, oy, (0.3 + tilt * 0.3) * Math.hypot(ox, oy)),
      settings.chipDepth, this.#random, settings.breakSurface, this.asteroid.age,
    );
    if (!result) return;
    this.asteroid.reshape(result.rest);
    const chip = this.#makePiece(result.chip);
    const out = Math.hypot(chip.ox, chip.oy) || 1;
    this.#chip = {
      asteroid: chip.asteroid,
      x: this.x + chip.ox,
      y: this.y + chip.oy,
      vx: this.vx + (chip.ox / out) * settings.chipSpeed,
      vy: this.vy + (chip.oy / out) * settings.chipSpeed,
    };
  }

  /** A direction in the play area, turned into the rock's own frame, as it is facing now. */
  #toLocal(x: number, y: number, z: number): Vec3 {
    local.set(x, y, z).normalize().applyQuaternion(facing.copy(this.asteroid.orientation).invert());
    return [local.x, local.y, local.z];
  }

  /**
   * Make an Asteroid from a piece of this rock's shape, centred on itself and
   * carrying on with this rock's facing and spin. Also returns how far its
   * centre is from this rock's, across the play area.
   */
  #makePiece(shape: RockShape): { asteroid: Asteroid; ox: number; oy: number } {
    const centre = centreOf(shape);
    const asteroid = new Asteroid(
      this.#random.int(1, 0x7fffffff),
      { ...this.#shape, radius: equalRadius(shape) },
      moveShape(shape, [-centre[0], -centre[1], -centre[2]]),
    );
    asteroid.continueFrom(this.asteroid);
    local.set(...centre).applyQuaternion(this.asteroid.orientation);
    return { asteroid, ox: local.x, oy: local.y };
  }

  /**
   * Break the rock into pieces, one size down, cut from its own shape. The
   * crack runs along the direction of the push that broke it. The pieces
   * start where they were in the rock and fly apart, carried on by its
   * movement and by the push. A small rock has no pieces and returns none:
   * it bursts into debris.
   */
  breakUp(dx: number, dy: number): Rock[] {
    if (this.#pieceCount === 0) return [];
    const size = (this.size + 1) as RockSize;
    const settings = this.#settings;
    const shapes = breakShape(
      this.asteroid.shape, this.#pieceCount, this.#random, settings.breakSurface, this.asteroid.age, this.#toLocal(dx, dy, 0),
    );
    return shapes.map((shape) => {
      const piece = this.#makePiece(shape);
      const out = Math.hypot(piece.ox, piece.oy) || 1;
      const speed = settings.splitSpeed;
      // Pieces of a rock still drifting in are still drifting in too, so they do not jump to the far side.
      const x = this.x + piece.ox;
      const y = this.y + piece.oy;
      const rock = new Rock(piece.asteroid.seed, size, settings, this.#shape, this.#bounds, {
        x: this.entering ? x : wrap(x, this.#bounds.halfWidth),
        y: this.entering ? y : wrap(y, this.#bounds.halfHeight),
        vx: this.vx * 0.5 + (piece.ox / out) * speed + dx * speed * 0.5,
        vy: this.vy * 0.5 + (piece.oy / out) * speed + dy * speed * 0.5,
      }, piece.asteroid);
      rock.entering = this.entering;
      return rock;
    });
  }
}
