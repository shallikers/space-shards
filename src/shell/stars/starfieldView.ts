import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial } from 'three';
import { Starfield, type StarBounds } from './starfield';

/** Far behind everything else in the play area, as the sky should be. */
export const STARS_BEHIND = -40;

/** A star smaller than this many pixels is drawn this size but dimmer, so it never flickers in and out. */
const SMALLEST_PIXELS = 1.5;

const VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColour;
  uniform float uPixelsPerUnit;
  varying vec3 vColour;
  void main() {
    float pixels = aSize * uPixelsPerUnit;
    // Too small to draw cleanly: draw it at the smallest clean size, and dim it to match.
    float dim = min(1.0, (pixels * pixels) / (${SMALLEST_PIXELS.toFixed(1)} * ${SMALLEST_PIXELS.toFixed(1)}));
    vColour = aColour * dim;
    gl_PointSize = max(pixels, ${SMALLEST_PIXELS.toFixed(1)});
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vColour;
  void main() {
    // A soft round point: bright in the middle, fading to its edge.
    float from = length(gl_PointCoord - 0.5) * 2.0;
    float glow = 1.0 - smoothstep(0.2, 1.0, from);
    gl_FragColor = vec4(vColour * glow, glow);
  }
`;

/**
 * Draws a Starfield: one soft point for each star, in a single three.js
 * Points object, so the whole sky costs one draw.
 */
export class StarfieldView {
  readonly object: Points<BufferGeometry, ShaderMaterial>;
  readonly #stars: Starfield;
  readonly #positions: Float32Array;
  readonly #colours: Float32Array;
  readonly #tints: Color[];

  constructor(stars: Starfield) {
    this.#stars = stars;
    const count = stars.stars.length;
    this.#positions = new Float32Array(count * 3);
    this.#colours = new Float32Array(count * 3);
    this.#tints = stars.stars.map((star) => new Color(star.tint));
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.#positions, 3));
    geometry.setAttribute('aColour', new BufferAttribute(this.#colours, 3));
    geometry.setAttribute('aSize', new BufferAttribute(new Float32Array(stars.stars.map((star) => star.size)), 1));
    const material = new ShaderMaterial({
      uniforms: { uPixelsPerUnit: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.object = new Points(geometry, material);
    this.object.position.z = STARS_BEHIND;
    this.object.renderOrder = -1;
    // The stars move every frame, so three.js should not skip them for being outside an old bounding box.
    this.object.frustumCulled = false;
  }

  /** Move each point to its star, at its twinkle's brightness. */
  update(bounds: StarBounds, pixelsPerUnit: number): void {
    this.#stars.stars.forEach((star, i) => {
      const { x, y } = Starfield.place(star, bounds);
      this.#positions[i * 3] = x;
      this.#positions[i * 3 + 1] = y;
      const shine = this.#stars.shine(star);
      const tint = this.#tints[i] ?? new Color(1, 1, 1);
      this.#colours[i * 3] = tint.r * shine;
      this.#colours[i * 3 + 1] = tint.g * shine;
      this.#colours[i * 3 + 2] = tint.b * shine;
    });
    const geometry = this.object.geometry;
    const position = geometry.getAttribute('position');
    const colour = geometry.getAttribute('aColour');
    position.needsUpdate = true;
    colour.needsUpdate = true;
    const uniform = this.object.material.uniforms['uPixelsPerUnit'];
    if (uniform) uniform.value = pixelsPerUnit;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
