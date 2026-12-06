import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

type Vec3 = readonly [number, number, number];

/** The mock-up's colours, until the ship is designed. */
export interface ShipColours {
  /** The arrowhead hull. */
  readonly hull: number;
  /** The engine pods. */
  readonly engine: number;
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
 * notch cut into the back. Each half is one solid, with a raised spine along
 * the centre line; the two halves meet along it.
 */
const LEFT_HALF: Vec3[] = [
  [0, 0.55, 0.03], [0, 0.55, -0.02],
  [0, 0.12, 0.13], [0, 0.12, -0.07],
  [0, -0.2, 0.09], [0, -0.2, -0.05],
  [-0.4, -0.45, 0.015], [-0.4, -0.45, -0.015],
  [-0.15, -0.05, 0.07],
];

const LEFT_ENGINE: Vec3[] = [...ring(-0.12, -0.02, 0.06, 0.025), ...ring(-0.12, -0.16, 0.06, 0.055), ...ring(-0.12, -0.38, 0.06, 0.05)];
const LEFT_GLOW: Vec3[] = [...ring(-0.12, -0.38, 0.06, 0.038), [-0.12, -0.44, 0.06]];

const CANOPY: Vec3[] = [
  [0, 0.36, 0.08],
  [-0.05, 0.16, 0.11], [0.05, 0.16, 0.11],
  [0, 0.1, 0.2], [0, 0.24, 0.17],
  [0, 0.18, 0.07],
];

/**
 * A mock-up of the player's ship: the classic low-poly arrowhead, with a
 * raised spine, twin glowing engine pods set into the notch at the back, and
 * a gold canopy, one unit long. It stands in until the ship is designed, for
 * example as the lives in the frame.
 */
export class ShipModel {
  readonly object = new Group();
  readonly #materials: MeshStandardMaterial[];
  readonly #geometries: BufferGeometry[] = [];

  constructor(colours: ShipColours) {
    const hull = new MeshStandardMaterial({ color: colours.hull, roughness: 0.45, metalness: 0.35, flatShading: true });
    const engine = new MeshStandardMaterial({ color: colours.engine, roughness: 0.55, metalness: 0.4, flatShading: true });
    const cockpit = new MeshStandardMaterial({
      color: colours.cockpit, emissive: colours.cockpit, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.1, flatShading: true,
    });
    const glow = new MeshStandardMaterial({ color: colours.glow, emissive: colours.glow, emissiveIntensity: 0.9, flatShading: true });
    this.#materials = [hull, engine, cockpit, glow];

    const parts: [Vec3[], MeshStandardMaterial][] = [
      [LEFT_HALF, hull], [mirror(LEFT_HALF), hull],
      [LEFT_ENGINE, engine], [mirror(LEFT_ENGINE), engine],
      [LEFT_GLOW, glow], [mirror(LEFT_GLOW), glow],
      [CANOPY, cockpit],
    ];
    for (const [points, material] of parts) {
      const geometry = new ConvexGeometry(points.map(([x, y, z]) => new Vector3(x, y, z)));
      this.#geometries.push(geometry);
      this.object.add(new Mesh(geometry, material));
    }
  }

  dispose(): void {
    for (const geometry of this.#geometries) geometry.dispose();
    for (const material of this.#materials) material.dispose();
  }
}
