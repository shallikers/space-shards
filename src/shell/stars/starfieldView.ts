import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, LinearSRGBColorSpace, Points, ShaderMaterial } from 'three';
import { Starfield, type StarBounds, type StarfieldSettings } from './starfield';

/** Far behind everything else in the play area, as the sky should be. */
export const STARS_BEHIND = -40;

const VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColour;
  uniform float uPixelsPerUnit;
  uniform float uSmallest;
  varying vec3 vColour;
  void main() {
    float pixels = aSize * uPixelsPerUnit;
    // Too small to draw cleanly: draw it at the smallest clean size, dimmed to give the same light.
    float dim = min(1.0, (pixels * pixels) / (uSmallest * uSmallest));
    vColour = aColour * dim;
    gl_PointSize = max(pixels, uSmallest);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uCore;
  varying vec3 vColour;
  void main() {
    // A soft round point: full brightness out to its core, then fading to its edge.
    float from = length(gl_PointCoord - 0.5) * 2.0;
    float glow = 1.0 - smoothstep(uCore, 1.0, from);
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
  /** Each star's tint, as red, green and blue from 0 to 1. */
  readonly #tints: Float32Array;

  constructor(stars: Starfield, settings: Pick<StarfieldSettings, 'smallestPixels' | 'core'>) {
    this.#stars = stars;
    const count = stars.stars.length;
    this.#positions = new Float32Array(count * 3);
    this.#colours = new Float32Array(count * 3);
    this.#tints = new Float32Array(count * 3);
    const colour = new Color();
    stars.stars.forEach((star, i) => {
      // The tuning's hex values are the colours wanted on screen, and this shader writes them straight out, unconverted.
      colour.setHex(star.tint, LinearSRGBColorSpace);
      this.#tints.set([colour.r, colour.g, colour.b], i * 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.#positions, 3));
    geometry.setAttribute('aColour', new BufferAttribute(this.#colours, 3));
    geometry.setAttribute('aSize', new BufferAttribute(new Float32Array(stars.stars.map((star) => star.size)), 1));
    const material = new ShaderMaterial({
      uniforms: {
        uPixelsPerUnit: { value: 1 },
        uSmallest: { value: settings.smallestPixels },
        uCore: { value: settings.core },
      },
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
    const stars = this.#stars.stars;
    const positions = this.#positions;
    const colours = this.#colours;
    const tints = this.#tints;
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i]!;
      positions[i * 3] = Starfield.x(star, bounds);
      positions[i * 3 + 1] = Starfield.y(star, bounds);
      const shine = this.#stars.shine(star);
      colours[i * 3] = tints[i * 3]! * shine;
      colours[i * 3 + 1] = tints[i * 3 + 1]! * shine;
      colours[i * 3 + 2] = tints[i * 3 + 2]! * shine;
    }
    const geometry = this.object.geometry;
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('aColour').needsUpdate = true;
    const uniform = this.object.material.uniforms['uPixelsPerUnit'];
    if (uniform) uniform.value = pixelsPerUnit;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
