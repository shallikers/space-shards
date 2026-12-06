import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Timer,
  WebGLRenderer,
} from 'three';
import { FrameLetter, type FrameLetterMotion } from './letters/frameLetter';
import { FrameLetterView, type LetterLook } from './letters/frameLetterView';
import { LetterFont } from '../text/letterFont';
import { TextView } from '../text/textView';
import { NumberDrumsView } from '../text/numberDrumsView';
import { NumberWheels, type WheelMotion } from '../scores/numberWheels';
import { bevelFaces } from './bevel';
import { MAX_RINGS, pointOnRing, type RingSettings } from './rings';
import { layoutScreen, type Rect, type ScreenSettings } from './screenLayout';

/**
 * Something that rides round one of the rings, such as one of the game's own
 * rocks. The game makes these and passes them in, so the frame itself knows
 * nothing about any one game. The frame places each rider and, when it is
 * disposed, disposes them too. If the frame cannot be made, because its
 * settings are wrong, the riders stay the caller's to dispose.
 */
export interface FrameRider {
  /** The three.js object to draw. Its size is in frame units: the screen is 9 frame units tall. */
  readonly object: Object3D;
  /** Which ring it rides, counting from 0. */
  readonly ring: number;
  /** How far round its ring it starts, in degrees. */
  readonly angle: number;
  /** Move on by the time passed, in seconds, for example to tumble. */
  update(seconds: number): void;
  /** Free its graphics memory. */
  dispose(): void;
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
    /** How much a star dims as it twinkles, from 0 (steady) to 1 (fades out completely). */
    readonly twinkleDepth: number;
    /** The share of places in the starfield that hold a star, from 0 to 1. */
    readonly starShare: number;
    /** The smallest and largest star, as a share of the space between stars. */
    readonly starSize: { readonly smallest: number; readonly largest: number };
  };
  /** The light falling on the letters and the riders. */
  readonly lights: {
    /** Strength of the main light, from above and in front. */
    readonly key: number;
    /** Strength of the soft light from every side. */
    readonly ambient: number;
  };
  readonly rings: RingSettings;
  /** What rides round the rings. */
  readonly riders: readonly FrameRider[];
  /** How fast the riders drift round the innermost ring, in degrees per second. Outer rings drift more slowly. */
  readonly driftSpeed: number;
  /** The small, dim text in the bottom band's corners. */
  readonly corners: {
    /** Height of the letters, in frame units. */
    readonly height: number;
    readonly dimFace: number;
    readonly dimEdge: number;
  };
  /** The lives: a row of icons in the top band, centred above the right-hand word. */
  readonly lives: {
    /** Makes one life's icon, about one unit across. */
    readonly makeIcon: () => FrameLifeIcon;
    /** Size of each icon, in frame units. */
    readonly size: number;
    /** Distance from one icon's centre to the next, in frame units. */
    readonly spacing: number;
    /** How far each icon leans to the right of upright, in degrees. */
    readonly lean: number;
    /** Each icon spins about its own long axis at its own speed, within this range, in turns per second. */
    readonly spinSpeed: { readonly slowest: number; readonly fastest: number };
  };
  /**
   * The numbers in the top band, each a label and digits on rolling number
   * wheels: the level at the left, the high score in the centre and the
   * score at the right.
   */
  readonly score: {
    readonly label: string;
    /** The high score's label. */
    readonly highLabel: string;
    readonly digits: number;
    /** The level's label. */
    readonly levelLabel: string;
    /** How many digits the level shows. */
    readonly levelDigits: number;
    /** Height of the score's letters, in frame units. */
    readonly height: number;
    readonly wheels: WheelMotion;
  };
}

/** One life's icon in the frame, such as a small model of the player's ship. The game makes these. */
export interface FrameLifeIcon {
  readonly object: Object3D;
  dispose(): void;
}

/** A flight between two points, from start to end over a number of seconds. */
interface Flight {
  readonly fromX: number;
  readonly fromY: number;
  readonly seconds: number;
  age: number;
}

/** One lives icon: its model, the holder that places and leans it, how fast it spins, and any flight it is on. */
interface LifeSlot {
  readonly icon: FrameLifeIcon;
  readonly holder: Group;
  readonly speed: number;
  flight: Flight | null;
}

/** A corner of the frame's bottom band that can hold a line of text. */
export type FrameCorner = 'bottomLeft' | 'bottomRight';

/** A score shown in the top band: its number wheels, their drums and its label. */
interface Counter {
  readonly wheels: NumberWheels;
  readonly drums: NumberDrumsView;
  readonly text: TextView;
}

/** The screen is this many frame units tall. Its width follows the screen's shape. */
export const FRAME_HEIGHT = 9;

/**
 * The frame's artwork: a twinkling starfield, the sweeping rings with their
 * riders, the bevel, and the 3D letters down each side. It draws into its own canvas,
 * which sits behind the play area and covers the whole screen.
 */
export class FrameArt {
  readonly canvas: HTMLCanvasElement;
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera: OrthographicCamera;
  readonly #settings: FrameArtSettings;
  readonly #letters: { left: FrameLetter[]; right: FrameLetter[] };
  /** Every letter of both words, for the actions that treat them all alike. */
  readonly #allLetters: FrameLetter[];
  readonly #letterViews: FrameLetterView[] = [];
  readonly #riders: { rider: FrameRider; angle: number; speed: number }[] = [];
  readonly #background: ShaderMaterial;
  readonly #backdrop: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly #bevel: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly #timer = new Timer();
  readonly #width: number;
  readonly #layout: ReturnType<typeof layoutScreen>;
  readonly #cornerFont: LetterFont;
  readonly #cornerText = new Map<FrameCorner, TextView>();
  readonly #score: Counter;
  readonly #highScore: Counter;
  readonly #level: Counter;
  /** The icons in the lives counter, in order from left to right. */
  #lifeIcons: LifeSlot[] = [];
  /** Icons flying from the counter to the play area, about to leave the frame. */
  #leavingIcons: LifeSlot[] = [];
  #disposed = false;

  constructor(settings: FrameArtSettings) {
    // Check the settings first, so a mistake stops here, before any graphics memory is taken.
    checkSettings(settings);
    this.#settings = settings;
    this.canvas = document.createElement('canvas');
    this.canvas.dataset['role'] = 'frame-art';
    this.#renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // Lets the score's number wheels hide all but the front of each drum.
    this.#renderer.localClippingEnabled = true;

    this.#width = FRAME_HEIGHT * settings.screen.aspect;
    this.#camera = new OrthographicCamera(-this.#width / 2, this.#width / 2, FRAME_HEIGHT / 2, -FRAME_HEIGHT / 2, 0.1, 100);
    this.#camera.position.set(0, 0, 50);

    const layout = layoutScreen(this.#width, FRAME_HEIGHT, settings.screen);
    this.#layout = layout;
    // One font for the corner text, one unit tall. Each text is scaled to its size.
    this.#cornerFont = new LetterFont({ ...settings.letters, height: 1 });
    this.#background = makeBackground(settings, layout.playArea, this.#width);
    this.#backdrop = new Mesh(new PlaneGeometry(this.#width, FRAME_HEIGHT), this.#background);
    this.#backdrop.position.z = -20;
    this.#scene.add(this.#backdrop);

    // Lit from above and in front, so both words catch the same light.
    const key = new DirectionalLight(0xffffff, settings.lights.key);
    key.position.set(0, 1, 1.5);
    this.#scene.add(key, new AmbientLight(0xffffff, settings.lights.ambient));

    const innermost = Math.min(...settings.rings.radii);
    for (const rider of settings.riders) {
      // Behind the bevel and the letters, in front of the rings.
      rider.object.position.z = -8;
      this.#scene.add(rider.object);
      // Like moons, riders on bigger rings travel more slowly (Kepler's third law: speed falls as distance to the power 1.5).
      const ringRadius = settings.rings.radii[rider.ring] ?? innermost;
      const speed = settings.driftSpeed * Math.pow(innermost / ringRadius, 1.5);
      this.#riders.push({ rider, angle: rider.angle, speed });
    }
    this.#placeRiders();

    this.#bevel = makeBevel(layout.playArea, settings.plastic, this.#toFrame.bind(this));
    this.#scene.add(this.#bevel);
    this.#letters = {
      left: this.#makeWord(settings.leftWord, layout.leftWord, 1, 1),
      right: this.#makeWord(settings.rightWord, layout.rightWord, 1000, -1),
    };
    this.#allLetters = [...this.#letters.left, ...this.#letters.right];

    // The level at the top left, the high score in the centre and the score at the right, each a label and its number wheels.
    const { score } = settings;
    this.#level = this.#makeCounter(score.levelLabel, score.levelDigits, 'left');
    this.#highScore = this.#makeCounter(score.highLabel, score.digits, 'centre');
    this.#score = this.#makeCounter(score.label, score.digits, 'right');
  }

  /**
   * A label and a row of number wheels in the top band, lined up with the
   * play area's left or right edge or centred over it, and centred in the
   * band's visible part, above the bevel.
   */
  #makeCounter(label: string, digits: number, side: 'left' | 'centre' | 'right'): Counter {
    const { score, letters, plastic } = this.#settings;
    const paint = { face: letters.faceColour, edge: letters.edgeColour, glow: 0.12 };
    const play = this.#layout.playArea;
    const wheels = new NumberWheels(digits, score.wheels);
    const drums = new NumberDrumsView(this.#cornerFont, wheels, paint);
    // The label sits to the left of the digits. On the right it is lined up by its right end, elsewhere by its left.
    const text = new TextView(this.#cornerFont, label, paint, side === 'right' ? 'right' : 'left');
    const middle = (play.y - plastic.bevelWidth) / 2;
    const drumsWidth = drums.width * score.height;
    const gap = score.height * 0.8;
    const textWidth = text.width * score.height;
    const start = {
      left: play.x,
      centre: play.x + (play.width - textWidth - gap - drumsWidth) / 2,
      right: play.x + play.width - drumsWidth - gap - textWidth,
    }[side];
    const left = start + textWidth + gap;
    const drumsAt = this.#toFrame(left, middle);
    drums.object.position.set(drumsAt.x, drumsAt.y, 0);
    drums.object.scale.setScalar(score.height);
    const textAt = this.#toFrame(side === 'right' ? left - gap : start, middle);
    text.object.position.set(textAt.x, textAt.y, 0);
    text.object.scale.setScalar(score.height);
    this.#scene.add(drums.object, text.object);
    drums.clip();
    return { wheels, drums, text };
  }

  /** Roll the score's number wheels on to a new score. */
  setScore(score: number): void {
    this.#score.wheels.rollTo(score);
  }

  /** Show a score straight away, with no rolling, for example 0 at the start of a game. */
  resetScore(score = 0): void {
    this.#score.wheels.setTo(score);
    this.#score.drums.update();
  }

  /**
   * Show how many lives the player has, as a row of icons in the top band,
   * centred above the right-hand word. The icons appear straight away.
   */
  setLives(count: number): void {
    for (const slot of [...this.#lifeIcons, ...this.#leavingIcons]) this.#removeIcon(slot);
    this.#leavingIcons = [];
    const total = Math.max(0, Math.floor(count));
    this.#lifeIcons = Array.from({ length: total }, (_, i) => this.#makeIcon(i, total));
    this.#lifeIcons.forEach((slot, i) => {
      const place = this.#lifeSlot(i, total);
      slot.holder.position.set(place.x, place.y, 0);
    });
  }

  /**
   * Send the right-hand ship in the lives counter flying to the play area's
   * top right corner, where it leaves the frame and enters the game. The
   * others slide along to stay centred.
   */
  launchLife(seconds: number): void {
    const slot = this.#lifeIcons.pop();
    if (!slot) return;
    slot.flight = { fromX: slot.holder.position.x, fromY: slot.holder.position.y, seconds, age: 0 };
    this.#leavingIcons.push(slot);
  }

  /** Bring a ship flying from the play area's top right corner to the end of the lives counter. */
  landLife(seconds: number): void {
    const total = this.#lifeIcons.length + 1;
    const slot = this.#makeIcon(total - 1, total);
    const gate = this.#gate();
    slot.holder.position.set(gate.x, gate.y, 0);
    slot.flight = { fromX: gate.x, fromY: gate.y, seconds, age: 0 };
    this.#lifeIcons.push(slot);
  }

  #makeIcon(i: number, total: number): LifeSlot {
    const { lives } = this.#settings;
    const { slowest, fastest } = lives.spinSpeed;
    const icon = lives.makeIcon();
    // The holder leans the icon; the icon spins inside it, about its own long axis.
    const holder = new Group();
    holder.rotation.z = (-lives.lean * Math.PI) / 180;
    holder.scale.setScalar(lives.size);
    holder.add(icon.object);
    // Each starts at a different angle and turns at a different speed, so they never spin together.
    icon.object.rotation.y = i * 2.4;
    const share = total > 1 ? i / (total - 1) : 0.5;
    const speed = slowest + (fastest - slowest) * ((share * 0.618 + 0.3) % 1);
    this.#scene.add(holder);
    return { icon, holder, speed, flight: null };
  }

  #removeIcon(slot: LifeSlot): void {
    this.#scene.remove(slot.holder);
    slot.icon.dispose();
  }

  /** Where the i-th of a number of icons sits in the lives counter. */
  #lifeSlot(i: number, total: number): { x: number; y: number } {
    const { lives, plastic } = this.#settings;
    const column = this.#layout.rightWord;
    const middle = (this.#layout.playArea.y - plastic.bevelWidth) / 2;
    const centre = this.#toFrame(column.x + column.width / 2, middle);
    return { x: centre.x + (i - (total - 1) / 2) * lives.spacing, y: centre.y };
  }

  /** The play area's top right corner, where ships pass between the frame and the game. */
  #gate(): { x: number; y: number } {
    const play = this.#layout.playArea;
    return this.#toFrame(play.x + play.width, play.y);
  }

  /** Move the lives icons on: flights follow their path, and resting icons slide to their places. */
  #moveLifeIcons(seconds: number): void {
    const total = this.#lifeIcons.length;
    this.#lifeIcons.forEach((slot, i) => {
      const place = this.#lifeSlot(i, total);
      const position = slot.holder.position;
      if (slot.flight) {
        const flight = slot.flight;
        flight.age += seconds;
        const t = Math.min(1, flight.age / flight.seconds);
        const ease = 1 - (1 - t) ** 3;
        position.set(flight.fromX + (place.x - flight.fromX) * ease, flight.fromY + (place.y - flight.fromY) * ease, 0);
        if (t >= 1) slot.flight = null;
      } else {
        const ease = 1 - Math.exp(-8 * seconds);
        position.x += (place.x - position.x) * ease;
        position.y += (place.y - position.y) * ease;
      }
    });
    const gate = this.#gate();
    this.#leavingIcons = this.#leavingIcons.filter((slot) => {
      const flight = slot.flight;
      if (!flight) return false;
      flight.age += seconds;
      const t = Math.min(1, flight.age / flight.seconds);
      const ease = t * t;
      slot.holder.position.set(flight.fromX + (gate.x - flight.fromX) * ease, flight.fromY + (gate.y - flight.fromY) * ease, 0);
      if (t < 1) return true;
      this.#removeIcon(slot);
      return false;
    });
  }

  /** Roll the high score on to a new number, for example as the player beats it. */
  setHighScore(score: number): void {
    this.#highScore.wheels.rollTo(score);
  }

  /** Show a high score straight away, with no rolling. */
  resetHighScore(score: number): void {
    this.#highScore.wheels.setTo(score);
    this.#highScore.drums.update();
  }

  /** Roll the level's number wheels on to a new level. */
  setLevel(level: number): void {
    this.#level.wheels.rollTo(level);
  }

  /** Show a level straight away, with no rolling, for example 1 at the start of a game. */
  resetLevel(level = 1): void {
    this.#level.wheels.setTo(level);
    this.#level.drums.update();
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
    for (const letter of this.#allLetters) letter.shake();
  }

  /** Shrink every letter into the distance and bring it back, one after another down each word. */
  recede(): void {
    const stagger = this.#settings.letters.recedeStagger;
    this.#letters.left.forEach((letter, i) => letter.recede(i * stagger));
    this.#letters.right.forEach((letter, i) => letter.recede(i * stagger));
  }

  /** Start or stop the letters' slow pulse, for example while the player is playing. */
  setPulsing(on: boolean): void {
    for (const letter of this.#allLetters) letter.setPulsing(on);
  }

  /** True while any letter is still flying in. */
  get isFlying(): boolean {
    return this.#allLetters.some((letter) => letter.isFlying);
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

  /**
   * Show a line of text in a corner of the bottom band, replacing any text
   * there: the company at the bottom left and the version number at the
   * bottom right, lined up with the play area's edges. Both are small and dim,
   * centred in the band's visible part, below the bevel.
   */
  setCornerText(corner: FrameCorner, text: string): void {
    const old = this.#cornerText.get(corner);
    if (old?.text === text) return;
    if (old) {
      this.#scene.remove(old.object);
      old.dispose();
    }
    const { corners, plastic } = this.#settings;
    const paint = { face: corners.dimFace, edge: corners.dimEdge, glow: 0.03 };
    const left = corner === 'bottomLeft';
    const view = new TextView(this.#cornerFont, text, paint, left ? 'left' : 'right');
    const play = this.#layout.playArea;
    const top = play.y + play.height + plastic.bevelWidth;
    const at = this.#toFrame(left ? play.x : play.x + play.width, (top + FRAME_HEIGHT) / 2);
    view.object.position.set(at.x, at.y, 0);
    view.object.scale.setScalar(corners.height);
    this.#scene.add(view.object);
    this.#cornerText.set(corner, view);
  }

  /** Stop drawing and free all graphics memory, including the riders'. The frame cannot be used afterwards. */
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#renderer.setAnimationLoop(null);
    this.#backdrop.geometry.dispose();
    this.#background.dispose();
    this.#bevel.geometry.dispose();
    this.#bevel.material.dispose();
    for (const { rider } of this.#riders) rider.dispose();
    for (const view of this.#letterViews) view.dispose();
    for (const view of this.#cornerText.values()) view.dispose();
    for (const { icon } of [...this.#lifeIcons, ...this.#leavingIcons]) icon.dispose();
    for (const counter of [this.#score, this.#highScore, this.#level]) {
      counter.drums.dispose();
      counter.text.dispose();
    }
    this.#cornerFont.dispose();
    this.#timer.dispose();
    this.#renderer.dispose();
    // Hand the drawing context back to the browser now, as browsers allow only a few at once.
    this.#renderer.forceContextLoss();
  }

  #step(seconds: number, now: number): void {
    const time = this.#background.uniforms['uTime'];
    if (time) time.value = now;
    for (const placed of this.#riders) {
      placed.angle = (placed.angle + placed.speed * seconds) % 360;
      placed.rider.update(seconds);
    }
    this.#placeRiders();
    for (const letter of this.#allLetters) letter.update(seconds);
    for (const { icon, speed } of [...this.#lifeIcons, ...this.#leavingIcons]) icon.object.rotation.y += speed * Math.PI * 2 * seconds;
    this.#moveLifeIcons(seconds);
    for (const counter of [this.#score, this.#highScore, this.#level]) {
      counter.wheels.update(seconds);
      counter.drums.update();
    }
    for (const view of this.#letterViews) view.update();
    this.#renderer.render(this.#scene, this.#camera);
    this.canvas.dataset['frames'] = String(Number(this.canvas.dataset['frames'] ?? 0) + 1);
  }

  /** Put each rider at its current place on its ring. */
  #placeRiders(): void {
    for (const { rider, angle } of this.#riders) {
      const { x, y } = pointOnRing(this.#settings.rings, rider.ring, angle);
      rider.object.position.x = x;
      rider.object.position.y = y;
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

/** Stop with a clear message if the settings cannot be drawn. */
function checkSettings(settings: FrameArtSettings): void {
  const ringCount = settings.rings.radii.length;
  if (ringCount === 0) throw new Error('The frame needs at least one ring');
  if (ringCount > MAX_RINGS) {
    throw new Error(`The frame can draw up to ${MAX_RINGS} rings, but ${ringCount} are set`);
  }
  for (const rider of settings.riders) {
    if (!Number.isInteger(rider.ring) || rider.ring < 0 || rider.ring >= ringCount) {
      throw new Error(`A rider is on ring ${rider.ring}, but there are only rings 0 to ${ringCount - 1}`);
    }
  }
}

/** The bevelled edge round the play area, as four flat-shaded strips. */
function makeBevel(
  playArea: Rect,
  plastic: FrameArtSettings['plastic'],
  toFrame: (x: number, y: number) => { x: number; y: number },
): Mesh<BufferGeometry, MeshBasicMaterial> {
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
function makeBackground(frame: FrameArtSettings, playArea: Rect, width: number): ShaderMaterial {
  const { background: settings, rings, plastic } = frame;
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
      uTwinkleDepth: { value: settings.twinkleDepth },
      uStarShare: { value: settings.starShare },
      uStarSize: { value: [settings.starSize.smallest, settings.starSize.largest] },
      // The play area, as shares of the screen measured from the bottom left, as the shader measures.
      uPlayArea: {
        value: [
          playArea.x / width,
          1 - (playArea.y + playArea.height) / FRAME_HEIGHT,
          (playArea.x + playArea.width) / width,
          1 - playArea.y / FRAME_HEIGHT,
        ],
      },
      uSize: { value: [width, FRAME_HEIGHT] },
      uRingCentre: { value: [rings.centre.x, rings.centre.y] },
      uRingTilt: { value: (rings.tilt * Math.PI) / 180 },
      uRingFlatness: { value: rings.flatness },
      uRingRadii: { value: radii },
      uRingCount: { value: rings.radii.length },
      uRingWidth: { value: rings.lineWidth },
      uRingColour: { value: colour(rings.colour) },
      uRingBrightness: { value: rings.brightness },
      uGlowWidth: { value: rings.glowWidth },
      uGlowStrength: { value: rings.glowStrength },
      uStreakAngle: { value: (rings.streakAngle * Math.PI) / 180 },
      uStreakFloor: { value: rings.streakFloor },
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
      uniform float uTwinkleDepth;
      uniform float uStarShare;
      uniform vec2 uStarSize;
      uniform vec4 uPlayArea;
      uniform vec2 uSize;
      uniform vec2 uRingCentre;
      uniform float uRingTilt;
      uniform float uRingFlatness;
      uniform float uRingRadii[MAX_RINGS];
      uniform int uRingCount;
      uniform float uRingWidth;
      uniform vec3 uRingColour;
      uniform float uRingBrightness;
      uniform float uGlowWidth;
      uniform float uGlowStrength;
      uniform float uStreakAngle;
      uniform float uStreakFloor;
      uniform vec2 uLight;
      uniform float uSheen;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        // The game's canvas covers the play area, so skip the work there.
        if (vUv.x > uPlayArea.x && vUv.x < uPlayArea.z && vUv.y > uPlayArea.y && vUv.y < uPlayArea.w) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }
        vec3 colour = mix(uBottom, uTop, vUv.y);

        // Stars: divide the screen into square cells. Some cells hold one star, placed at random within it.
        vec2 grid = vec2(vUv.x * uSize.x / uSize.y, vUv.y) * uDensity;
        vec2 cell = floor(grid);
        float chance = hash(cell);
        if (chance > 1.0 - uStarShare) {
          vec2 place = vec2(hash(cell + 1.3), hash(cell + 7.1)) * 0.6 + 0.2;
          float distance = length(fract(grid) - place);
          float size = mix(uStarSize.x, uStarSize.y, hash(cell + 3.7));
          float twinkle = 1.0 - uTwinkleDepth + uTwinkleDepth * sin(uTime * uTwinkle * (1.0 + 2.0 * hash(cell + 5.3)) + chance * 40.0);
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
        float streak = uStreakFloor + (1.0 - uStreakFloor) * pow(0.5 + 0.5 * cos(angle - uStreakAngle), 2.0);
        // Spacing in the flattened direction is squeezed, so measure the line's thickness in screen units.
        float squeeze = mix(uRingFlatness, 1.0, abs(cos(angle)));
        for (int i = 0; i < MAX_RINGS; i++) {
          if (i >= uRingCount) break;
          float gap = abs(r - uRingRadii[i]) * squeeze;
          float line = smoothstep(uRingWidth, 0.0, gap);
          float glow = smoothstep(uRingWidth * uGlowWidth, 0.0, gap) * uGlowStrength;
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
