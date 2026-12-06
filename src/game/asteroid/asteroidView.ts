import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three';
import type { Asteroid } from './asteroid';
import { NEVER_BROKEN } from './rockShape';

/** How a rock is coloured. */
export interface AsteroidLook {
  /** The colours a rock's tone picks between, in order. One colour gives every rock the same. */
  readonly colours: readonly number[];
  /** How much each face's shade varies, as a share of its brightness. */
  readonly faceShade: number;
  /** How much lighter freshly broken rock is than the weathered surface, as a share of its brightness. */
  readonly freshLighten: number;
  /** The glow of a fresh break: its colour, and how long it takes to cool, in seconds. */
  readonly heat: { readonly colour: number; readonly seconds: number };
}

/** A plain look in one colour, with no variation and no glow. */
export function plainLook(colour: number): AsteroidLook {
  return { colours: [colour], faceShade: 0, freshLighten: 0, heat: { colour: 0x000000, seconds: 1 } };
}

const mixed = new Color();
const next = new Color();

/**
 * Draws an Asteroid. It builds a three.js mesh from the rock's shape, and
 * builds it again whenever the shape changes. Each frame it copies the rock's
 * facing.
 *
 * Each face is coloured from the rock's tone, shaded a little lighter or
 * darker. Broken faces are lighter, as fresh rock is, and glow hot when they
 * first break, cooling over a second or so. The glow is worked out on the
 * graphics card, from the time each face broke and the rock's age.
 */
export class AsteroidView {
  /** The three.js object to add to a scene. */
  readonly object = new Group();
  readonly #asteroid: Asteroid;
  readonly #look: AsteroidLook;
  readonly #mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly #age = { value: 0 };
  #version = -1;

  constructor(asteroid: Asteroid, look: AsteroidLook | number = 0x8c8c8c) {
    this.#asteroid = asteroid;
    this.#look = typeof look === 'number' ? plainLook(look) : look;
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true });
    const heat = this.#look.heat;
    // The glow's colour and cooling time are uniforms, so every rock shares one compiled shader.
    const uniforms = { age: this.#age, heatColour: { value: new Color(heat.colour) }, heatSeconds: { value: heat.seconds } };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float brokenAt;\nuniform float age;\nuniform float heatSeconds;\nvarying float vHeat;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = clamp(1.0 - (age - brokenAt) / heatSeconds, 0.0, 1.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 heatColour;\nvarying float vHeat;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += heatColour * vHeat * vHeat;');
    };
    this.#mesh = new Mesh(new BufferGeometry(), material);
    this.object.add(this.#mesh);
    this.update();
  }

  /** Copy the rock's current state into the drawing. Call once per frame. */
  update(): void {
    const asteroid = this.#asteroid;
    if (asteroid.shapeVersion !== this.#version) {
      this.#version = asteroid.shapeVersion;
      this.#build();
    }
    this.#age.value = asteroid.age;
    this.#mesh.quaternion.copy(asteroid.orientation);
  }

  /** Make the mesh smaller or larger, for example as a chip fades away. */
  setScale(scale: number): void {
    this.#mesh.scale.setScalar(scale);
  }

  /** Free the graphics memory. Call when the rock is removed for good. */
  dispose(): void {
    this.#mesh.geometry.dispose();
    this.#mesh.material.dispose();
  }

  /**
   * Each face gets its own copy of its three corners, so each face can have
   * its own flat lighting and colour. This is what gives the faceted low-poly
   * look. The same geometry object is refilled, so copies of the mesh, such
   * as the ghosts of a rock wrapping round the edges, change with it.
   */
  #build(): void {
    const asteroid = this.#asteroid;
    const { vertices, faces, shades, brokenAt } = asteroid.shape;
    const look = this.#look;
    const base = toneColour(look.colours, asteroid.tone);
    const positions: number[] = [];
    const colours: number[] = [];
    const broken: number[] = [];
    faces.forEach((face, f) => {
      const fresh = (brokenAt[f] ?? NEVER_BROKEN) > NEVER_BROKEN;
      const brightness = 1 + look.faceShade * (shades[f] ?? 0) + (fresh ? look.freshLighten : 0);
      for (const index of face) {
        const corner = vertices[index];
        if (!corner) throw new Error(`Rock ${asteroid.seed}: face uses missing corner ${index}`);
        positions.push(...corner);
        colours.push(base.r * brightness, base.g * brightness, base.b * brightness);
        broken.push(brokenAt[f] ?? 0);
      }
    });
    const geometry = this.#mesh.geometry;
    // Let go of the old buffers on the graphics card; three.js uploads the new ones when it next draws.
    geometry.dispose();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
    geometry.setAttribute('brokenAt', new Float32BufferAttribute(broken, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
}

/** A rock's colour, as a number such as 0x8c8c8c, from its tone. Dust and chips use it to match the rock. */
export function rockColour(look: AsteroidLook, tone: number): number {
  return toneColour(look.colours, tone).getHex();
}

/** The colour for a tone from 0 to 1, blended between the neighbouring colours in the list. */
function toneColour(colours: readonly number[], tone: number): Color {
  if (colours.length <= 1) return mixed.set(colours[0] ?? 0x8c8c8c).clone();
  const at = Math.min(0.9999, Math.max(0, tone)) * (colours.length - 1);
  const i = Math.floor(at);
  mixed.set(colours[i] ?? 0x8c8c8c);
  next.set(colours[i + 1] ?? colours[i] ?? 0x8c8c8c);
  return mixed.clone().lerp(next, at - i);
}
