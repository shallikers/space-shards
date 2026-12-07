import { Quaternion, Vector3 } from 'three';
import { SeededRandom } from '../../core/random';
import { Asteroid, type AsteroidSettings } from '../asteroid/asteroid';
import { breakShape, centreOf, equalRadius, heatFaces, moveShape, volumeOf, type BreakSettings } from '../asteroid/fracture';
import type { RockShape, Vec3 } from '../asteroid/rockShape';
import { type PlayBounds, wrap, wrapDelta } from './wrap';

/** A rock's size band: 0 is large, 1 large-medium, 2 medium and 3 small. */
export type RockSize = 0 | 1 | 2 | 3;

/** What a rock is made of. It sets how many hits it takes, how it breaks and what it scores. */
export type RockMaterial = 'slate' | 'grey' | 'iron';

/** The rules for one material. */
export interface MaterialSettings {
  /** Hits added at every size. A rock always takes at least one. */
  readonly hitsChange: number;
  /** The size's score is multiplied by this. */
  readonly scoreShare: number;
  /** How common it is among new rocks, once fully grown. The shares of all materials are weighed against each other. */
  readonly share: number;
  /** The first level it appears on. That level always has at least one, so the player meets it. */
  readonly fromLevel: number;
  /** Over how many levels its share grows to full, starting from its first level. */
  readonly growLevels: number;
  /** The sizes it passes through as it breaks, from large to the size that bursts. */
  readonly sizes: readonly RockSize[];
  /** How many pieces each break gives, if not the size's usual number. */
  readonly pieces?: { readonly fewest: number; readonly most: number };
}

/** The numbers for rocks in play. Each list holds one value per size, from large to small. */
export interface RockSettings {
  readonly radius: readonly number[];
  readonly hits: readonly number[];
  readonly score: readonly number[];
  readonly driftSpeed: readonly number[];
  /** How many pieces large and medium rocks break into. */
  readonly pieces: readonly { readonly fewest: number; readonly most: number }[];
  readonly knock: readonly number[];
  readonly materials: Readonly<Record<RockMaterial, MaterialSettings>>;
  readonly spinKick: readonly number[];
  readonly settle: number;
  /** A rock drifting in moves towards the screen at no less than this share of its drift speed, on each side it is not yet inside. */
  readonly enterSpeed: number;
  readonly splitSpeed: number;
  readonly hitShare: number;
  /** A hit counts at the rock's drawn outline, shrunk to this share. */
  readonly outlineShare: number;
  /** How the broken faces of pieces look. */
  readonly breakSurface: BreakSettings;
  /** How many faces round the one struck glow too: 0 for that face alone, up to 1 for every face turned that way. */
  readonly hitGlowSpread: number;
  /** How bouncy rocks are when they bump into each other: 1 keeps all their speed, 0 none. */
  readonly bounce: number;
  /** How far the struck face's glow tips towards the viewer, so it shows: from 0, square to the shot, upwards. */
  readonly hitGlowTilt: number;
  /** The most pieces a rock is cracked into before the smallest crumble away, so breaking never takes too long. */
  readonly mostCracks: number;
}

/** A piece of a broken rock too small to keep, which crumbles to dust: where it was and how big. */
export interface Crumb {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}


/** Whether a point is over the triangle with these corners, given as x, y pairs in a flat list. */
function overTriangle(px: number, py: number, flat: Float64Array, i: number, j: number, k: number): boolean {
  const ax = flat[i * 2] ?? 0;
  const ay = flat[i * 2 + 1] ?? 0;
  const bx = flat[j * 2] ?? 0;
  const by = flat[j * 2 + 1] ?? 0;
  const cx = flat[k * 2] ?? 0;
  const cy = flat[k * 2 + 1] ?? 0;
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const negative = d1 < 0 || d2 < 0 || d3 < 0;
  const positive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(negative && positive);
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
 * Each hit makes the face it strikes glow hot. When it breaks, its own shape is cut into pieces, one size down,
 * which fly apart. Each piece's size for hitting things comes from its shape.
 */
export class Rock {
  readonly seed: number;
  readonly size: RockSize;
  readonly material: RockMaterial;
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
  /** Scratch space for the corners seen from above, reused by touches. */
  #flat = new Float64Array(0);
  readonly #shape: RockShapeSettings;
  readonly #bounds: PlayBounds;
  readonly #pieceCount: number;
  readonly #random: SeededRandom;
  #crumbs: Crumb[] = [];
  #reachVersion = -1;
  #reachLength = 0;

  constructor(
    seed: number,
    size: RockSize,
    settings: RockSettings,
    shape: RockShapeSettings,
    bounds: PlayBounds,
    place: { x: number; y: number; vx: number; vy: number },
    material: RockMaterial = 'grey',
    /** The rock's shape and spin, if it was already cut as a piece of a larger rock. */
    asteroid?: Asteroid,
  ) {
    this.seed = seed;
    this.size = size;
    this.material = material;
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
    const range = settings.materials[material].pieces ?? settings.pieces[size];
    this.#pieceCount = range && this.#nextSize() !== undefined ? this.#random.int(range.fewest, range.most) : 0;
  }

  /** How many hits this rock takes in all. */
  get hitsNeeded(): number {
    return Math.max(1, (this.#settings.hits[this.size] ?? 1) + this.#settings.materials[this.material].hitsChange);
  }

  /** The points for destroying this rock. */
  get score(): number {
    return Math.round((this.#settings.score[this.size] ?? 0) * this.#settings.materials[this.material].scoreShare);
  }

  /** The size this rock's pieces are, or undefined if it bursts. */
  #nextSize(): RockSize | undefined {
    const sizes = this.#settings.materials[this.material].sizes;
    const at = sizes.indexOf(this.size);
    return at >= 0 ? sizes[at + 1] : undefined;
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

  /** The pieces that crumbled to dust when the rock broke. */
  get crumbs(): readonly Crumb[] {
    return this.#crumbs;
  }

  /**
   * Whether a point touches the rock as it is drawn now, turned the way it
   * faces: whether, seen from above, it lies over one of the rock's faces.
   * The outline is shrunk a little, so a graze at a jagged corner is forgiven.
   */
  touches(x: number, y: number): boolean {
    const offset = this.offsetTo(x, y);
    const distance = Math.hypot(offset.x, offset.y);
    if (distance > this.#reach()) return false;
    if (distance === 0) return true;
    // The rock as drawn, seen from above: is the point over any of its faces? The point is
    // moved out a little first, which shrinks the outline, so a graze at a corner is forgiven.
    const px = offset.x / this.#settings.outlineShare;
    const py = offset.y / this.#settings.outlineShare;
    const turn = this.asteroid.orientation;
    const { vertices, faces } = this.asteroid.shape;
    if (this.#flat.length !== vertices.length * 2) this.#flat = new Float64Array(vertices.length * 2);
    const flat = this.#flat;
    vertices.forEach((corner, i) => {
      local.set(...corner).applyQuaternion(turn);
      flat[i * 2] = local.x;
      flat[i * 2 + 1] = local.y;
    });
    return faces.some(([i, j, k]) => overTriangle(px, py, flat, i, j, k));
  }

  /**
   * How far the rock's outline reaches from its centre in a direction of
   * length 1, as it faces now: as far as its farthest corner that way, shrunk
   * a little so a graze at a jagged corner is forgiven. Rocks use it to bump
   * into each other.
   */
  outlineReach(ux: number, uy: number): number {
    let farthest = 0;
    const turn = this.asteroid.orientation;
    for (const corner of this.asteroid.shape.vertices) {
      local.set(...corner).applyQuaternion(turn);
      farthest = Math.max(farthest, local.x * ux + local.y * uy);
    }
    return farthest * this.#settings.outlineShare;
  }

  /** How far the farthest corner is from the centre, any way: nothing farther can touch the rock. */
  get reach(): number {
    return this.#reach();
  }

  /** How far the farthest corner is from the centre, any way: nothing farther can touch the rock. */
  #reach(): number {
    if (this.#reachVersion !== this.asteroid.shapeVersion) {
      this.#reachVersion = this.asteroid.shapeVersion;
      this.#reachLength = Math.max(...this.asteroid.shape.vertices.map((v) => Math.hypot(...v)));
    }
    return this.#reachLength;
  }

  /** How many pieces it breaks into: none for a small rock, which bursts. */
  get pieceCount(): number {
    return this.#pieceCount;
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
      // On each side it is not yet inside, a rock drifting in heads towards the screen at a least speed.
      // Without this, a rock could drift along outside an edge, or half over it, for ever: for example a
      // piece of a rock broken as it came in, sent sideways. That was the cause of levels that would not end.
      const least = drift * settings.enterSpeed;
      if (Math.abs(this.x) + this.radius > halfWidth && -Math.sign(this.x) * this.vx < least) this.vx = -Math.sign(this.x) * least;
      if (Math.abs(this.y) + this.radius > halfHeight && -Math.sign(this.y) * this.vy < least) this.vy = -Math.sign(this.y) * least;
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
    // The face struck glows. It faces the shot, tipped a little towards the viewer, so the glow shows.
    const lift = settings.hitGlowTilt * (1 + tilt) * Math.max(Math.hypot(offset.x, offset.y), this.radius * 0.2);
    const direction = this.#toLocal(offset.x, offset.y, lift);
    this.asteroid.reshape(heatFaces(this.asteroid.shape, direction, this.asteroid.age, settings.hitGlowSpread));
    return this.hits >= this.hitsNeeded;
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
   * rock cracks into pieces about the next size's radius. The biggest few
   * are kept, and the rest crumble to dust: see crumbs. The first crack runs
   * across the push that broke it. The pieces start where they were in the
   * rock and fly apart, carried on by its movement and by the push. A small
   * rock has no pieces and returns none: it bursts into debris.
   */
  breakUp(dx: number, dy: number): Rock[] {
    const size = this.#nextSize();
    if (this.#pieceCount === 0 || size === undefined) return [];
    const settings = this.#settings;
    const target = settings.radius[size] ?? this.radius;
    // Enough cracks for pieces about the next size, by volume, within the limit.
    const needed = Math.ceil((this.radius / target) ** 3) + 2;
    const most = Math.min(settings.mostCracks, Math.max(needed, this.#pieceCount * 2));
    const cracked = breakShape(
      this.asteroid.shape, this.#pieceCount, this.#random, settings.breakSurface, this.asteroid.age,
      this.#toLocal(0, 0, 1), this.#toLocal(dx, dy, 0), target, most,
    ).sort((a, b) => volumeOf(b) - volumeOf(a));
    // If the rock would not crack, which is rare, it bursts rather than leave a whole rock labelled smaller.
    if (cracked.length < 2) return [];
    const shapes = cracked.slice(0, this.#pieceCount);
    this.#crumbs = cracked.slice(this.#pieceCount).map((shape) => {
      local.set(...centreOf(shape)).applyQuaternion(this.asteroid.orientation);
      return { x: this.x + local.x, y: this.y + local.y, radius: equalRadius(shape) };
    });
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
      }, this.material, piece.asteroid);
      rock.entering = this.entering;
      return rock;
    });
  }
}
