import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';

type Vec3 = readonly [number, number, number];

/** The mock-up's colours, until the ship is designed. */
export interface ShipColours {
  /** The fuselage and tail fin. */
  readonly hull: number;
  /** The wings and engine pods. */
  readonly wing: number;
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
 */
const FUSELAGE: Vec3[] = [
  [0, 0.62, 0.02],
  [-0.11, 0.1, 0], [0.11, 0.1, 0],
  [0, 0.12, 0.15], [0, -0.28, 0.13],
  [-0.12, -0.36, 0], [0.12, -0.36, 0],
  [0, -0.42, 0.04],
  [0, -0.05, -0.1], [0, -0.35, -0.06],
];

const LEFT_WING: Vec3[] = [
  [-0.08, 0.05, 0.01], [-0.08, -0.33, 0.01],
  [-0.5, -0.44, -0.02], [-0.5, -0.36, -0.02],
  [-0.22, -0.14, 0.05], [-0.22, -0.2, -0.03],
];

const LEFT_TIP_FIN: Vec3[] = [
  [-0.5, -0.44, 0], [-0.5, -0.31, 0], [-0.53, -0.42, 0], [-0.47, -0.42, 0.01],
  [-0.5, -0.43, 0.13],
];

const TAIL_FIN: Vec3[] = [
  [-0.015, -0.12, 0.12], [0.015, -0.12, 0.12],
  [-0.015, -0.42, 0.06], [0.015, -0.42, 0.06],
  [0, -0.4, 0.3],
];

const LEFT_ENGINE: Vec3[] = [...ring(-0.14, -0.17, 0.02, 0.03), ...ring(-0.14, -0.3, 0.02, 0.06), ...ring(-0.14, -0.47, 0.02, 0.055)];
const LEFT_GLOW: Vec3[] = [...ring(-0.14, -0.47, 0.02, 0.042), [-0.14, -0.52, 0.02]];

const CANOPY: Vec3[] = [
  [0, 0.38, 0.06],
  [-0.055, 0.18, 0.08], [0.055, 0.18, 0.08],
  [0, 0.12, 0.2], [0, 0.26, 0.15],
  [0, 0.2, 0.04],
];

/**
 * A mock-up of the player's ship: a low-poly arrowhead in the classic spirit,
 * with a ridged fuselage, swept wings with tip fins, a tail fin, twin glowing
 * engines and a gold canopy, one unit long. It stands in until the ship is
 * designed, for example as the lives in the frame.
 */
export class ShipModel {
  readonly object = new Group();
  readonly #materials: MeshStandardMaterial[];
  readonly #geometries: BufferGeometry[] = [];

  constructor(colours: ShipColours) {
    const hull = new MeshStandardMaterial({ color: colours.hull, roughness: 0.45, metalness: 0.35, flatShading: true });
    const wing = new MeshStandardMaterial({ color: colours.wing, roughness: 0.55, metalness: 0.4, flatShading: true });
    const cockpit = new MeshStandardMaterial({
      color: colours.cockpit, emissive: colours.cockpit, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.1, flatShading: true,
    });
    const glow = new MeshStandardMaterial({ color: colours.glow, emissive: colours.glow, emissiveIntensity: 0.9, flatShading: true });
    this.#materials = [hull, wing, cockpit, glow];

    const parts: [Vec3[], MeshStandardMaterial][] = [
      [FUSELAGE, hull],
      [TAIL_FIN, hull],
      [LEFT_WING, wing], [mirror(LEFT_WING), wing],
      [LEFT_TIP_FIN, wing], [mirror(LEFT_TIP_FIN), wing],
      [LEFT_ENGINE, wing], [mirror(LEFT_ENGINE), wing],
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
