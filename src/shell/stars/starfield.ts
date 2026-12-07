import { SeededRandom } from '../../core/random';

/** One depth of stars. Further layers have more, smaller, dimmer and slower stars. */
export interface StarLayer {
  /** How many stars this layer holds. */
  readonly count: number;
  /** The smallest and largest star, across, in play-area units. */
  readonly size: { readonly smallest: number; readonly largest: number };
  /** The dimmest and brightest a star shines at its brightest, from 0 to 1. */
  readonly brightness: { readonly dimmest: number; readonly brightest: number };
  /** How fast the layer drifts, in play-area units a second. */
  readonly speed: number;
}

/** How the starfield looks and moves. Set from the tuning file. */
export interface StarfieldSettings {
  /** From the furthest layer to the nearest. */
  readonly layers: readonly StarLayer[];
  /** The way every layer drifts. Only its direction counts. */
  readonly direction: { readonly x: number; readonly y: number };
  readonly twinkle: {
    /** The slowest and fastest twinkles, in twinkles a second. */
    readonly slowest: number;
    readonly fastest: number;
    /** How far a star dims as it twinkles, from 0 (steady) to 1 (out). */
    readonly depth: number;
  };
  /** The whites a star can be: some warm, some cool. */
  readonly tints: readonly number[];
  /** The smallest a star is drawn, in pixels. A smaller one is drawn this size but dimmer. */
  readonly smallestPixels: number;
  /** How far out from a star's middle its full brightness reaches, from 0 to 1. */
  readonly core: number;
}

/** The area the stars fill, measured from its middle. */
export interface StarBounds {
  readonly halfWidth: number;
  readonly halfHeight: number;
}

/** One star. Its place is kept as shares of the area, from 0 to 1, so it fits any screen shape. */
export interface Star {
  /** Across, from the left. */
  across: number;
  /** Up, from the bottom. */
  up: number;
  readonly layer: number;
  readonly size: number;
  readonly brightness: number;
  readonly tint: number;
  /** Twinkles a second. */
  readonly rate: number;
  /** Where in its twinkle it starts, from 0 to 1. */
  readonly phase: number;
}

/**
 * The stars behind the play area: the rules, with no drawing. The stars
 * drift slowly, the near ones faster than the far ones, which gives depth.
 * They wrap round the edges, as the rocks do, so the sky never runs out. Each
 * star twinkles at its own rate, so no two pulse together.
 */
export class Starfield {
  readonly stars: readonly Star[];
  readonly #settings: StarfieldSettings;
  readonly #direction: { x: number; y: number };
  #clock = 0;

  constructor(settings: StarfieldSettings, seed: number) {
    this.#settings = settings;
    const length = Math.hypot(settings.direction.x, settings.direction.y) || 1;
    this.#direction = { x: settings.direction.x / length, y: settings.direction.y / length };
    const random = new SeededRandom(seed);
    const stars: Star[] = [];
    settings.layers.forEach((layer, index) => {
      for (let i = 0; i < layer.count; i++) {
        stars.push({
          across: random.next(),
          up: random.next(),
          layer: index,
          size: random.range(layer.size.smallest, layer.size.largest),
          brightness: random.range(layer.brightness.dimmest, layer.brightness.brightest),
          tint: settings.tints[Math.floor(random.next() * settings.tints.length)] ?? 0xffffff,
          rate: random.range(settings.twinkle.slowest, settings.twinkle.fastest),
          phase: random.next(),
        });
      }
    });
    this.stars = stars;
  }

  /** Drift the stars on, across an area of this size. */
  update(seconds: number, bounds: StarBounds): void {
    this.#clock += seconds;
    const width = Math.max(1e-6, bounds.halfWidth * 2);
    const height = Math.max(1e-6, bounds.halfHeight * 2);
    for (const star of this.stars) {
      const speed = this.#settings.layers[star.layer]?.speed ?? 0;
      star.across = wrap(star.across + (this.#direction.x * speed * seconds) / width);
      star.up = wrap(star.up + (this.#direction.y * speed * seconds) / height);
    }
  }

  /** How bright a star shines now, from 0 to 1, as it twinkles. */
  shine(star: Star): number {
    const wave = 0.5 + 0.5 * Math.sin((star.phase + star.rate * this.#clock) * Math.PI * 2);
    return star.brightness * (1 - this.#settings.twinkle.depth * wave);
  }

  /** How far across a star is now, in play-area units from the middle. */
  static x(star: Star, bounds: StarBounds): number {
    return (star.across - 0.5) * bounds.halfWidth * 2;
  }

  /** How far up a star is now, in play-area units from the middle. */
  static y(star: Star, bounds: StarBounds): number {
    return (star.up - 0.5) * bounds.halfHeight * 2;
  }
}

/** Keep a share between 0 and 1, wrapping round. */
function wrap(share: number): number {
  return share - Math.floor(share);
}
