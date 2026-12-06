import { SeededRandom } from '../../core/random';

/** A point or direction in 3D space. */
export type Vec3 = readonly [number, number, number];

/** A triangle, given as three indices into a shape's list of corners. */
export type Face = readonly [number, number, number];

/**
 * The shape of a rock as plain data: corners and triangular faces.
 * Faces wind anticlockwise when seen from outside the rock.
 * This holds no drawing code. The rock's view turns it into a mesh.
 */
export interface RockShape {
  readonly seed: number;
  readonly vertices: readonly Vec3[];
  readonly faces: readonly Face[];
  /** For each face, a small variation in its shade, from -1 (darker) to 1 (lighter). */
  readonly shades: readonly number[];
  /**
   * For each face, when it was broken open, in seconds of the rock's age, or
   * NEVER_BROKEN for the rock's weathered outer surface.
   */
  readonly brokenAt: readonly number[];
  /**
   * For each face, when it last glowed hot, in seconds of the rock's age: when
   * it broke open, or when a shot struck it. NEVER_BROKEN if never.
   */
  readonly heatedAt: readonly number[];
}

/** The brokenAt value of a face that has never been broken: long enough ago that any glow has cooled. */
export const NEVER_BROKEN = -1000;

export interface RockShapeOptions {
  /**
   * Overall size, in world units. A stretched rock is longer than this one way
   * and shorter another, but has the same bulk as a ball of this radius.
   */
  readonly radius: number;
  /** How far a corner may move in or out, as a fraction of the radius. */
  readonly roughness: number;
  /** The range for how much longer the long side is than the short side. 1 means not stretched. */
  readonly stretch: { readonly least: number; readonly most: number };
  /** The range for how much wider the fat end is than the thin end, as a share of the width. */
  readonly eggTaper: { readonly least: number; readonly most: number };
  /** The range for how many bumps and dents shape the rock. */
  readonly bumpCount: { readonly fewest: number; readonly most: number };
  /** The range for how far each bump reaches from its middle to its edge, in degrees seen from the rock's centre. */
  readonly bumpWidth: { readonly narrowest: number; readonly widest: number };
  /** Extra unevenness at each corner, as a share of the largest bump. */
  readonly cornerWobble: number;
}

/**
 * Generate a rough, low-poly lump from a seed.
 *
 * It starts from a ball of 80 flat faces. The seed then places a handful of
 * broad bumps and dents around the ball, and moves each corner in or out by
 * the sum of the ones near it. A little extra variation per corner keeps the
 * facets uneven. Last, the lump is stretched into an ellipse shape, and one
 * end is made fatter than the other, like an egg.
 * The same seed and options always give the same rock.
 */
export function generateRockShape(seed: number, options: RockShapeOptions): RockShape {
  const random = new SeededRandom(seed);
  const ball = makeLowPolyBall();

  // The stretch along each axis: x is the long side, z the short side.
  const ratio = random.range(options.stretch.least, options.stretch.most);
  const middle = random.range(0, 1);
  const egg = random.range(options.eggTaper.least, options.eggTaper.most);
  // Scale the three sides so the rock keeps the same bulk as an unstretched ball.
  const bulk = Math.cbrt(ratio * (1 + (ratio - 1) * middle));
  const sides: Vec3 = [ratio / bulk, (1 + (ratio - 1) * middle) / bulk, 1 / bulk];

  const toRadians = Math.PI / 180;
  const bumps = Array.from({ length: random.int(options.bumpCount.fewest, options.bumpCount.most) }, () => ({
    direction: random.direction(),
    // Positive pushes the surface out into a hill; negative pulls it into a hollow.
    height: random.range(-1, 1),
    // How far the bump reaches, as the cosine of its angular width.
    reach: random.range(
      Math.cos(options.bumpWidth.widest * toRadians),
      Math.cos(options.bumpWidth.narrowest * toRadians),
    ),
  }));

  // How far each corner moves, before scaling to the roughness.
  const raw = ball.vertices.map((corner) => {
    let offset = 0;
    for (const bump of bumps) {
      const closeness = dot(corner, bump.direction);
      if (closeness > bump.reach) {
        const t = (closeness - bump.reach) / (1 - bump.reach);
        offset += bump.height * t * t;
      }
    }
    return offset + random.range(-options.cornerWobble, options.cornerWobble);
  });

  // Scale so the largest movement equals the roughness exactly.
  const largest = Math.max(...raw.map(Math.abs)) || 1;
  const vertices = ball.vertices.map((corner, i): Vec3 => {
    const radius = options.radius * (1 + (options.roughness * (raw[i] ?? 0)) / largest);
    // The egg shape: the end towards +x is fatter, the end towards -x thinner.
    const girth = 1 + (egg / 2) * corner[0];
    return [
      corner[0] * radius * sides[0],
      corner[1] * radius * sides[1] * girth,
      corner[2] * radius * sides[2] * girth,
    ];
  });

  const shades = ball.faces.map(() => random.range(-1, 1));
  return { seed, vertices, faces: ball.faces, shades, brokenAt: ball.faces.map(() => NEVER_BROKEN), heatedAt: ball.faces.map(() => NEVER_BROKEN) };
}

/**
 * A ball of radius 1 with 42 corners and 80 faces: a 20-sided shape
 * (an icosahedron) with each triangle split into four.
 */
function makeLowPolyBall(): { vertices: Vec3[]; faces: Face[] } {
  const g = (1 + Math.sqrt(5)) / 2;
  const vertices: Vec3[] = [
    [-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0],
    [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g],
    [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1],
  ].map(([x, y, z]) => normalise([x ?? 0, y ?? 0, z ?? 0]));

  const icosahedron: Face[] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  // Split each triangle into four, sharing each new mid-edge corner between neighbours.
  const midpoints = new Map<string, number>();
  const midpoint = (a: number, b: number): number => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    const existing = midpoints.get(key);
    if (existing !== undefined) return existing;
    const va = vertices[a];
    const vb = vertices[b];
    if (!va || !vb) throw new Error(`Corner index out of range: ${a} or ${b}`);
    vertices.push(normalise([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]));
    midpoints.set(key, vertices.length - 1);
    return vertices.length - 1;
  };

  const faces: Face[] = [];
  for (const [a, b, c] of icosahedron) {
    const ab = midpoint(a, b);
    const bc = midpoint(b, c);
    const ca = midpoint(c, a);
    faces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  return { vertices, faces };
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalise(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / length, v[1] / length, v[2] / length];
}
