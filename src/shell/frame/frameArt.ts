import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Timer,
  WebGLRenderer,
} from 'three';
import { Asteroid, type AsteroidSettings } from '../../game/asteroid/asteroid';
import { AsteroidView } from '../../game/asteroid/asteroidView';
import { FrameLetter, type FrameLetterMotion } from './letters/frameLetter';
import { FrameLetterView, type LetterLook } from './letters/frameLetterView';
import { bevelFaces } from './bevel';
import { MAX_RINGS, pointOnRing, type RingSettings } from './rings';
import { layoutScreen, type Rect, type ScreenSettings } from './screenLayout';

/** A rock shown in the frame artwork, riding one of the rings. */
export interface FrameRock {
  readonly seed: number;
  /** Radius, in frame units. The screen is 9 frame units tall. */
  readonly radius: number;
  /** Which ring the rock sits on, counting from 0. */
  readonly ring: number;
  /** How far round its ring, in degrees. */
  readonly angle: number;
}

/** Everything the frame artwork needs. The game passes in the values from the tuning file. */
export interface FrameArtSettings {
  readonly leftWord: string;
  readonly rightWord: string;
  readonly screen: ScreenSettings;
  readonly letters: LetterLook & FrameLetterMotion & {
    /** The pause between one letter starting to fly in and the next, in seconds. */
    readonly flyInStagger: number;
    /** The pause between one letter starting to recede and the next, in seconds. */
    readonly recedeStagger: number;
  };
  /** The cabinet's plastic, and the light falling on it. */
  readonly plastic: {
    /** Where the light comes from, in degrees, anticlockwise from the right: 135 is the upper left. */
    readonly lightAngle: number;
    /** How much brighter the plastic is towards the light, and darker away from it. 0 means even. */
    readonly sheen: number;
    /** Width of the bevelled edge round the play area, in frame units. */
    readonly bevelWidth: number;
    /** Colour of the bevel where it faces away from the light. */
    readonly bevelShadow: number;
    /** Colour of the bevel where it faces the light. */
    readonly bevelHighlight: number;
  };
  readonly background: {
    /** Colour at the top of the starfield. */
    readonly topColour: number;
    /** Colour at the bottom of the starfield. */
    readonly bottomColour: number;
    /** How many stars across the screen's height, roughly. */
    readonly starDensity: number;
    /** How quickly the stars twinkle. 0 means they stay still. */
    readonly twinkleSpeed: number;
  };
  readonly rings: RingSettings;
  readonly rocks: readonly FrameRock[];
  /** How fast the rocks drift round the innermost ring, in degrees per second. Outer rings drift more slowly. */
  readonly rockDriftSpeed: number;
  /** Colour of the rocks in the frame, so they stand apart from the rocks in play. */
  readonly rockColour: number;
  /** Settings for the rocks shown in the frame, apart from their size. */
  readonly rockSettings: Omit<AsteroidSettings, 'radius'>;
}

/** The screen is this many frame units tall. Its width follows the screen's shape. */
export const FRAME_HEIGHT = 9;

/**
 * The frame's artwork: a twinkling starfield, some of our own rocks tumbling
 * gently, and the 3D letters down each side. It draws into its own canvas,
 * which sits behind the play area and covers the whole screen.
 */
export class FrameArt {
  readonly canvas: HTMLCanvasElement;
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera: OrthographicCamera;
  readonly #settings: FrameArtSettings;
  readonly #letters: { left: FrameLetter[]; right: FrameLetter[] };
  readonly #letterViews: FrameLetterView[] = [];
  readonly #rocks: { rock: Asteroid; view: AsteroidView; ring: number; angle: number; speed: number }[] = [];
  readonly #background: ShaderMaterial;
  readonly #timer = new Timer();
  readonly #width: number;

  constructor(settings: FrameArtSettings) {
    this.#settings = settings;
    this.canvas = document.createElement('canvas');
    this.canvas.dataset['role'] = 'frame-art';
    this.#renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.#width = FRAME_HEIGHT * settings.screen.aspect;
    this.#camera = new OrthographicCamera(-this.#width / 2, this.#width / 2, FRAME_HEIGHT / 2, -FRAME_HEIGHT / 2, 0.1, 100);
    this.#camera.position.set(0, 0, 50);

    if (settings.rings.radii.length > MAX_RINGS) {
      throw new Error(`The frame can draw up to ${MAX_RINGS} rings, but ${settings.rings.radii.length} are set`);
    }
    this.#background = makeBackground(settings.background, settings.rings, settings.plastic, this.#width);
    const backdrop = new Mesh(new PlaneGeometry(this.#width, FRAME_HEIGHT), this.#background);
    backdrop.position.z = -20;
    this.#scene.add(backdrop);

    // Lit from above and in front, so both words catch the same light.
    const key = new DirectionalLight(0xffffff, 3);
    key.position.set(0, 1, 1.5);
    this.#scene.add(key, new AmbientLight(0xffffff, 0.45));

    const innermost = Math.min(...settings.rings.radii);
    for (const placed of settings.rocks) {
      const rock = new Asteroid(placed.seed, { ...settings.rockSettings, radius: placed.radius });
      const view = new AsteroidView(rock, settings.rockColour);
      // Behind the bevel and the letters, in front of the rings.
      view.object.position.z = -8;
      this.#scene.add(view.object);
      // Like moons, rocks on bigger rings travel more slowly.
      const ringRadius = settings.rings.radii[placed.ring] ?? innermost;
      const speed = settings.rockDriftSpeed * Math.pow(innermost / ringRadius, 1.5);
      this.#rocks.push({ rock, view, ring: placed.ring, angle: placed.angle, speed });
    }
    this.#placeRocks();

    const layout = layoutScreen(this.#width, FRAME_HEIGHT, settings.screen);
    this.#scene.add(makeBevel(layout.playArea, settings.plastic, this.#toFrame.bind(this)));
    this.#letters = {
      left: this.#makeWord(settings.leftWord, layout.leftWord, 1, 1),
      right: this.#makeWord(settings.rightWord, layout.rightWord, 1000, -1),
    };
  }

  /** Fly every letter in from the nearest side edge of the screen, one after another. */
  flyIn(): void {
    const offLeft = -this.#width / 2 - this.#settings.letters.height;
    const offRight = this.#width / 2 + this.#settings.letters.height;
    const stagger = this.#settings.letters.flyInStagger;
    this.#letters.left.forEach((letter, i) => letter.flyIn({ x: offLeft, y: letter.rest.y }, i * stagger));
    this.#letters.right.forEach((letter, i) => letter.flyIn({ x: offRight, y: letter.rest.y }, i * stagger));
  }

  /** Shake every letter, for example when the player's ship is destroyed. */
  shake(): void {
    for (const letter of [...this.#letters.left, ...this.#letters.right]) letter.shake();
  }

  /** Shrink every letter into the distance and bring it back, one after another down each word. */
  recede(): void {
    const stagger = this.#settings.letters.recedeStagger;
    this.#letters.left.forEach((letter, i) => letter.recede(i * stagger));
    this.#letters.right.forEach((letter, i) => letter.recede(i * stagger));
  }

  /** Start or stop the letters' slow pulse, for example while the player is playing. */
  setPulsing(on: boolean): void {
    for (const letter of [...this.#letters.left, ...this.#letters.right]) letter.setPulsing(on);
  }

  /** True while any letter is still flying in. */
  get isFlying(): boolean {
    return [...this.#letters.left, ...this.#letters.right].some((letter) => letter.isFlying);
  }

  /** Start drawing, once per screen refresh. */
  start(): void {
    this.#renderer.setAnimationLoop((time) => {
      this.#timer.update(time);
      this.#step(Math.min(this.#timer.getDelta(), 0.1), time / 1000);
    });
  }

  /** Match the drawing surface to the canvas's size on the page. */
  resize(width: number, height: number): void {
    this.#renderer.setSize(Math.max(1, width), Math.max(1, height), false);
  }

  #step(seconds: number, now: number): void {
    const time = this.#background.uniforms['uTime'];
    if (time) time.value = now;
    for (const placed of this.#rocks) {
      placed.angle = (placed.angle + placed.speed * seconds) % 360;
      placed.rock.update(seconds);
      placed.view.update();
    }
    this.#placeRocks();
    for (const letter of [...this.#letters.left, ...this.#letters.right]) letter.update(seconds);
    for (const view of this.#letterViews) view.update();
    this.#renderer.render(this.#scene, this.#camera);
    this.canvas.dataset['frames'] = String(Number(this.canvas.dataset['frames'] ?? 0) + 1);
  }

  /** Put each rock at its current place on its ring. */
  #placeRocks(): void {
    for (const { view, ring, angle } of this.#rocks) {
      const { x, y } = pointOnRing(this.#settings.rings, ring, angle);
      view.object.position.x = x;
      view.object.position.y = y;
    }
  }

  /** Place one letter per line, spread evenly from the top of the column to the bottom. */
  #makeWord(word: string, column: Rect, seed: number, facing: 1 | -1): FrameLetter[] {
    const { height } = this.#settings.letters;
    const letters = [...word];
    const centreX = column.x + column.width / 2;
    const top = column.y + height / 2;
    const step = letters.length > 1 ? (column.height - height) / (letters.length - 1) : 0;
    return letters.map((char, i) => {
      const rest = this.#toFrame(centreX, top + i * step);
      const letter = new FrameLetter(char, rest, this.#settings.letters, seed + i, i);
      const view = new FrameLetterView(letter, this.#settings.letters, facing);
      this.#scene.add(view.object);
      this.#letterViews.push(view);
      return letter;
    });
  }

  /** Turn a point measured from the screen's top left, in frame units, into the scene's coordinates. */
  #toFrame(x: number, y: number): { x: number; y: number } {
    return { x: x - this.#width / 2, y: FRAME_HEIGHT / 2 - y };
  }
}

/** The bevelled edge round the play area, as four flat-shaded strips. */
function makeBevel(
  playArea: Rect,
  plastic: FrameArtSettings['plastic'],
  toFrame: (x: number, y: number) => { x: number; y: number },
): Mesh {
  const shadow = new Color(plastic.bevelShadow);
  const highlight = new Color(plastic.bevelHighlight);
  const positions: number[] = [];
  const colours: number[] = [];
  for (const face of bevelFaces(playArea, plastic.bevelWidth, plastic.lightAngle)) {
    const colour = shadow.clone().lerp(highlight, face.shade);
    const corners = face.corners.map(([x, y]) => toFrame(x, y));
    // Two triangles make the four-cornered strip.
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const corner = corners[index];
      if (!corner) continue;
      positions.push(corner.x, corner.y, 0);
      colours.push(colour.r, colour.g, colour.b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  const bevel = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  // In front of the rocks, so they slide under it, and behind the letters.
  bevel.position.z = -2;
  return bevel;
}

/**
 * The background: a gradient from top to bottom, small stars that twinkle
 * gently, and the sweeping rings. It works in frame units, so the rings drawn
 * here line up with the rocks placed by pointOnRing.
 */
function makeBackground(
  settings: FrameArtSettings['background'],
  rings: RingSettings,
  plastic: FrameArtSettings['plastic'],
  width: number,
): ShaderMaterial {
  const colour = (hex: number): [number, number, number] => [
    ((hex >> 16) & 255) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255,
  ];
  const radii = Array.from({ length: MAX_RINGS }, (_, i) => rings.radii[i] ?? 0);
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: colour(settings.topColour) },
      uBottom: { value: colour(settings.bottomColour) },
      uDensity: { value: settings.starDensity },
      uTwinkle: { value: settings.twinkleSpeed },
      uSize: { value: [width, FRAME_HEIGHT] },
      uRingCentre: { value: [rings.centre.x, rings.centre.y] },
      uRingTilt: { value: (rings.tilt * Math.PI) / 180 },
      uRingFlatness: { value: rings.flatness },
      uRingRadii: { value: radii },
      uRingCount: { value: rings.radii.length },
      uRingWidth: { value: rings.lineWidth },
      uRingColour: { value: colour(rings.colour) },
      uRingBrightness: { value: rings.brightness },
      uLight: { value: [Math.cos((plastic.lightAngle * Math.PI) / 180), Math.sin((plastic.lightAngle * Math.PI) / 180)] },
      uSheen: { value: plastic.sheen },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      #define MAX_RINGS ${MAX_RINGS}
      uniform float uTime;
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform float uDensity;
      uniform float uTwinkle;
      uniform vec2 uSize;
      uniform vec2 uRingCentre;
      uniform float uRingTilt;
      uniform float uRingFlatness;
      uniform float uRingRadii[MAX_RINGS];
      uniform int uRingCount;
      uniform float uRingWidth;
      uniform vec3 uRingColour;
      uniform float uRingBrightness;
      uniform vec2 uLight;
      uniform float uSheen;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec3 colour = mix(uBottom, uTop, vUv.y);

        // Stars: divide the screen into square cells. Some cells hold one star, placed at random within it.
        vec2 grid = vec2(vUv.x * uSize.x / uSize.y, vUv.y) * uDensity;
        vec2 cell = floor(grid);
        float chance = hash(cell);
        if (chance > 0.72) {
          vec2 place = vec2(hash(cell + 1.3), hash(cell + 7.1)) * 0.6 + 0.2;
          float distance = length(fract(grid) - place);
          float size = 0.04 + 0.08 * hash(cell + 3.7);
          float twinkle = 0.65 + 0.35 * sin(uTime * uTwinkle * (1.0 + 2.0 * hash(cell + 5.3)) + chance * 40.0);
          colour += vec3(0.95, 0.9, 1.0) * smoothstep(size, 0.0, distance) * twinkle;
        }

        // Rings: turn this point into the rings' own frame, then unflatten, so each ring is a circle there.
        vec2 p = (vUv - 0.5) * uSize - uRingCentre;
        float c = cos(-uRingTilt);
        float s = sin(-uRingTilt);
        p = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        vec2 q = vec2(p.x, p.y / uRingFlatness);
        float r = length(q);
        // How far round the ring this point is. The rings are brightest along one stretch, like a streak.
        float angle = atan(q.y, q.x);
        float streak = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(angle + 0.6), 2.0);
        // Spacing in the flattened direction is squeezed, so measure the line's thickness in screen units.
        float squeeze = mix(uRingFlatness, 1.0, abs(cos(angle)));
        for (int i = 0; i < MAX_RINGS; i++) {
          if (i >= uRingCount) break;
          float gap = abs(r - uRingRadii[i]) * squeeze;
          float line = smoothstep(uRingWidth, 0.0, gap);
          float glow = smoothstep(uRingWidth * 6.0, 0.0, gap) * 0.35;
          colour += uRingColour * (line + glow) * streak * uRingBrightness;
        }

        // The plastic catches the light: brighter towards the light, darker away from it.
        colour *= 1.0 + uSheen * dot((vUv - 0.5) * 2.0, uLight);

        gl_FragColor = vec4(colour, 1.0);
      }
    `,
    depthWrite: false,
  });
}
