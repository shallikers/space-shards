import {
  Group, IcosahedronGeometry, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, Vector2, type BufferGeometry,
} from 'three';
import type { Saucer } from './saucer';

/** How the saucer looks, from the tuning file. */
/**
 * How far above a rock's middle the saucer is drawn, towards the viewer. The
 * rocks are solid and tumble, so the biggest reaches well above its middle.
 * The saucer sits higher than any rock can reach, so it always shows in front
 * of the rocks, never through them. The camera has no perspective, so this
 * does not change its size.
 */
export const SAUCER_ABOVE_ROCKS = 5;

export interface SaucerLook {
  /** Its radius, to match its size for hitting things. */
  readonly radius: number;
  readonly hull: number;
  /** The band round its rim, where the lights sit. */
  readonly band: number;
  /** The glowing dome on top. */
  readonly dome: number;
  /** The lights round the rim, which blink with its morse message. */
  readonly lights: number;
  /** How many lights round the rim. */
  readonly lightCount: number;
  /** How far it tips its top towards the viewer, in degrees, so the dome and rim both show. */
  readonly tilt: number;
  /** How brightly the dome glows. */
  readonly domeGlow: number;
  /** How brightly the lights glow when on, and when off. */
  readonly lightsOn: number;
  readonly lightsOff: number;
}

/**
 * Draws a flying saucer: a faceted disc with a glowing dome, and a ring of
 * lights round its rim that blink with its morse message. It spins about its
 * middle, tipped towards the viewer so it reads as a saucer from above.
 */
export class SaucerView {
  readonly object = new Group();
  readonly #saucer: Saucer;
  readonly #look: SaucerLook;
  readonly #spinner = new Group();
  readonly #lights: MeshStandardMaterial;
  readonly #geometries: BufferGeometry[] = [];
  readonly #materials: MeshStandardMaterial[] = [];

  constructor(saucer: Saucer, look: SaucerLook) {
    this.#saucer = saucer;
    this.#look = look;
    const r = look.radius;
    const material = (colour: number, glow = 0): MeshStandardMaterial => {
      const made = new MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: glow, flatShading: true, roughness: 0.5, metalness: 0.3 });
      this.#materials.push(made);
      return made;
    };
    const geometry = <T extends BufferGeometry>(made: T): T => {
      this.#geometries.push(made);
      return made;
    };
    // The disc: a low-poly lathe, thin at the rim and fuller in the middle, with a band round its widest part.
    const hull = geometry(new LatheGeometry(
      [[0, -0.22], [0.55, -0.18], [0.95, -0.04], [1, 0], [0.95, 0.05], [0.5, 0.17], [0, 0.2]].map(([x, y]) => new Vector2((x ?? 0) * r, (y ?? 0) * r)),
      10,
    ));
    const band = geometry(new LatheGeometry(
      [[0.9, -0.05], [1.03, 0], [0.9, 0.05]].map(([x, y]) => new Vector2((x ?? 0) * r, (y ?? 0) * r)),
      10,
    ));
    const dome = geometry(new SphereGeometry(r * 0.42, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2));
    const domeMesh = new Mesh(dome, material(look.dome, look.domeGlow));
    domeMesh.position.y = r * 0.12;
    this.#lights = material(look.lights, look.lightsOff);
    this.#spinner.add(new Mesh(hull, material(look.hull)), new Mesh(band, material(look.band)), domeMesh);
    const bulb = geometry(new IcosahedronGeometry(r * 0.08, 0));
    for (let i = 0; i < look.lightCount; i++) {
      const angle = (i / look.lightCount) * Math.PI * 2;
      const light = new Mesh(bulb, this.#lights);
      light.position.set(Math.cos(angle) * r * 1.02, 0, Math.sin(angle) * r * 1.02);
      this.#spinner.add(light);
    }
    // The lathe's axis is its y axis. Turn it to face the viewer, then tip it back so its side shows.
    const tilt = new Group();
    tilt.rotation.x = Math.PI / 2 - (look.tilt * Math.PI) / 180;
    tilt.add(this.#spinner);
    this.object.add(tilt);
    this.update(false);
  }

  /** Copy the saucer's place and spin into the drawing, and light its lights or not. Call once per frame. */
  update(lightsOn: boolean): void {
    this.object.position.x = this.#saucer.x;
    this.object.position.y = this.#saucer.y;
    this.#spinner.rotation.y = this.#saucer.spin;
    this.#lights.emissiveIntensity = lightsOn ? this.#look.lightsOn : this.#look.lightsOff;
  }

  dispose(): void {
    for (const made of this.#geometries) made.dispose();
    for (const made of this.#materials) made.dispose();
  }
}
