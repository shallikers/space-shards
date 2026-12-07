import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

type Vec3 = readonly [number, number, number];

/** The mock-up's colours, until the ship is designed. */
export interface ShipColours {
  /** The arrowhead hull. */
  readonly hull: number;
  /** The engine pods. */
  readonly engine: number;
  /** The skids under the hull. */
  readonly skid: number;
  /** The canopy: the game's gold. */
  readonly cockpit: number;
  /** The engines' glow. */
  readonly glow: number;
}

/** Mirror points from the left side (x below 0) to the right. */
const mirror = (points: readonly Vec3[]): Vec3[] => points.map(([x, y, z]) => [-x, y, z]);

/** A ring of points round the ship's long axis, for an engine pod: centre x and z, at height y, with a radius. */
function ring(x: number, y: number, z: number, radius: number, sides = 6): Vec3[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return [x + Math.cos(a) * radius, y, z + Math.sin(a) * radius];
  });
}

/*
 * The ship is one unit long, nose pointing up (+y), its top facing the viewer
 * (+z). Each part is a convex solid wrapped round a handful of points, which
 * keeps the faceted low-poly look and makes every face point outwards.
 *
 * The hull is the classic arrowhead: a sharp nose, two long swept arms, and a
 * notch cut into the back. It is a wedge: knife-thin at the nose and deepest
 * at the back. Each half is one solid, with a raised spine along the centre
 * line; the two halves meet along it.
 */
const LEFT_HALF: Vec3[] = [
  [0, 0.55, 0.012], [0, 0.55, -0.008],
  [0, 0.12, 0.1], [0, 0.12, -0.05],
  [0, -0.2, 0.17], [0, -0.2, -0.08],
  [-0.18, -0.31, 0.11], [-0.18, -0.31, -0.05],
  [-0.4, -0.45, 0.05], [-0.4, -0.45, -0.03],
];

const TAIL_FIN: Vec3[] = [
  [-0.012, 0.0, 0.13], [0.012, 0.0, 0.13],
  [-0.012, -0.2, 0.16], [0.012, -0.2, 0.16],
  [0, -0.24, 0.29], [0, -0.17, 0.29],
];

/** A slim rail under the left of the hull, front to back, turned up at the front like a ski. It stands only a little proud of the hull. */
const LEFT_SKID: Vec3[] = [-0.102, -0.078].flatMap((x): Vec3[] => [
  [x, 0.28, -0.005], [x, 0.22, -0.035], [x, -0.25, -0.09], [x, -0.25, -0.04],
]);

/** Where the left engine pod sits: its centre across (x, below 0) and in depth (z), its widest radius, and where its front and back are along the ship (y). */
export interface EnginePlace {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly front: number;
  readonly back: number;
}

const leftEngine = ({ x, z, radius: r, front, back }: EnginePlace): Vec3[] => [
  ...ring(x, front, z, r * 0.45), ...ring(x, front + (back - front) * 0.4, z, r), ...ring(x, back, z, r * 0.9),
];
const leftGlow = ({ x, z, radius: r, back }: EnginePlace): Vec3[] => [...ring(x, back, z, r * 0.7), [x, back - 0.06, z]];

const CANOPY: Vec3[] = [
  [0, 0.36, 0.05],
  [-0.045, 0.16, 0.09], [0.045, 0.16, 0.09],
  [0, 0.1, 0.17], [0, 0.24, 0.13],
  [0, 0.18, 0.05],
];

/**
 * A mock-up of the player's ship: the classic low-poly arrowhead, with a
 * wedge-shaped hull, a small tail fin, two dark skids underneath, twin glowing engine pods set into the notch at the back,
 * centred in the hull's depth so they push through the middle of the ship, and
 * a gold canopy, one unit long. It stands in until the ship is designed, for
 * example as the lives in the frame.
 */
export class ShipModel {
  readonly object = new Group();
  readonly #materials: MeshStandardMaterial[];
  readonly #geometries: BufferGeometry[] = [];
  /** The two thrust flames, each stretched back from its engine's glow while the ship thrusts. */
  readonly #flames: Group[] = [];
  readonly #glow: MeshStandardMaterial;
  /** The materials that light up when the ship is highlighted. */
  readonly #lit: MeshStandardMaterial[];

  constructor(colours: ShipColours, place: EnginePlace = { x: -0.12, z: 0.035, radius: 0.075, front: -0.17, back: -0.43 }) {
    const LEFT_ENGINE = leftEngine(place);
    const LEFT_GLOW = leftGlow(place);
    const hull = new MeshStandardMaterial({ color: colours.hull, roughness: 0.45, metalness: 0.35, flatShading: true });
    const engine = new MeshStandardMaterial({ color: colours.engine, roughness: 0.55, metalness: 0.4, flatShading: true });
    const cockpit = new MeshStandardMaterial({
      color: colours.cockpit, emissive: colours.cockpit, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.1, flatShading: true,
    });
    const glow = new MeshStandardMaterial({ color: colours.glow, emissive: colours.glow, emissiveIntensity: 0.9, flatShading: true });
    const skid = new MeshStandardMaterial({ color: colours.skid, roughness: 0.7, metalness: 0.3, flatShading: true });
    const flame = new MeshStandardMaterial({
      color: colours.glow, emissive: colours.glow, emissiveIntensity: 1.6, transparent: true, opacity: 0.85, flatShading: true,
    });
    this.#materials = [hull, engine, skid, cockpit, glow, flame];
    this.#glow = glow;
    this.#lit = [hull, engine];

    const parts: [Vec3[], MeshStandardMaterial][] = [
      [LEFT_HALF, hull], [mirror(LEFT_HALF), hull],
      [TAIL_FIN, hull],
      [LEFT_SKID, skid], [mirror(LEFT_SKID), skid],
      [LEFT_ENGINE, engine], [mirror(LEFT_ENGINE), engine],
      [LEFT_GLOW, glow], [mirror(LEFT_GLOW), glow],
      [CANOPY, cockpit],
    ];
    for (const [points, material] of parts) {
      const geometry = new ConvexGeometry(points.map(([x, y, z]) => new Vector3(x, y, z)));
      this.#geometries.push(geometry);
      this.object.add(new Mesh(geometry, material));
    }

    // A flame behind each engine: a cone pointing back from the glow, hidden until the ship thrusts.
    const flameShape = new ConvexGeometry([...ring(0, 0, 0, place.radius * 0.6), new Vector3(0, -0.5, 0)].map((p) =>
      p instanceof Vector3 ? p : new Vector3(p[0], p[1], p[2]),
    ));
    this.#geometries.push(flameShape);
    for (const side of [1, -1]) {
      const holder = new Group();
      holder.position.set(place.x * side, place.back - 0.04, place.z);
      holder.add(new Mesh(flameShape, flame));
      holder.visible = false;
      this.#flames.push(holder);
      this.object.add(holder);
    }
  }

  /** Light the whole ship in a colour, from 0 (not lit) to 1 (glowing brightly), for example while it cannot be hurt. */
  setHighlight(amount: number, colour: number): void {
    for (const material of this.#lit) {
      material.emissive.setHex(colour);
      material.emissiveIntensity = amount;
    }
  }

  /** Light the engines: 0 is idle, 1 is full thrust. The flames grow with it and flicker a little. */
  setThrust(amount: number, flicker = 1): void {
    const on = amount > 0.02;
    for (const holder of this.#flames) {
      holder.visible = on;
      holder.scale.set(1, amount * flicker, 1);
    }
    this.#glow.emissiveIntensity = 0.9 + amount * 1.4;
  }

  dispose(): void {
    for (const geometry of this.#geometries) geometry.dispose();
    for (const material of this.#materials) material.dispose();
  }
}
