import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';

type Vec3 = readonly [number, number, number];

/** The mock-up ship's corners, one unit long, nose pointing up (+y), top facing the viewer (+z). */
const NOSE: Vec3 = [0, 0.55, 0.04];
const LEFT_WING: Vec3 = [-0.42, -0.45, 0];
const RIGHT_WING: Vec3 = [0.42, -0.45, 0];
const TAIL: Vec3 = [0, -0.22, 0.02];
const SPINE: Vec3 = [0, -0.05, 0.2];
const BELLY: Vec3 = [0, -0.05, -0.12];

/** Each face lists its corners anticlockwise, seen from outside. */
const HULL: readonly (readonly [Vec3, Vec3, Vec3])[] = [
  [NOSE, LEFT_WING, SPINE],
  [NOSE, SPINE, RIGHT_WING],
  [LEFT_WING, TAIL, SPINE],
  [SPINE, TAIL, RIGHT_WING],
  [NOSE, BELLY, LEFT_WING],
  [NOSE, RIGHT_WING, BELLY],
  [LEFT_WING, BELLY, TAIL],
  [BELLY, RIGHT_WING, TAIL],
];

const COCKPIT: readonly (readonly [Vec3, Vec3, Vec3])[] = [
  [[0, 0.3, 0.14], [-0.07, 0.08, 0.18], [0.07, 0.08, 0.18]],
];

/** The mock-up's colours, until the ship is designed. */
export interface ShipColours {
  readonly hull: number;
  readonly cockpit: number;
}

/**
 * A mock-up of the player's ship: a low-poly arrowhead with a raised spine and
 * a small cockpit, one unit long. It stands in until the ship is designed,
 * for example as the lives in the frame.
 */
export class ShipModel {
  readonly object = new Group();
  readonly #meshes: Mesh<BufferGeometry, MeshStandardMaterial>[];

  constructor(colours: ShipColours) {
    this.#meshes = [
      new Mesh(buildFaces(HULL), new MeshStandardMaterial({ color: colours.hull, roughness: 0.5, metalness: 0.3, flatShading: true })),
      new Mesh(
        buildFaces(COCKPIT),
        new MeshStandardMaterial({ color: colours.cockpit, emissive: colours.cockpit, emissiveIntensity: 0.4, flatShading: true }),
      ),
    ];
    this.object.add(...this.#meshes);
  }

  dispose(): void {
    for (const mesh of this.#meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

/** Every face gets its own corners, so each is lit flat, for the low-poly look. */
function buildFaces(faces: readonly (readonly [Vec3, Vec3, Vec3])[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(faces.flat(2), 3));
  geometry.computeVertexNormals();
  return geometry;
}
