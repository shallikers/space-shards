import { Group } from 'three';
import type { Backdrop } from '../../shell/shell';
import { SeededRandom } from '../../core/random';
import { AsteroidView, type AsteroidLook } from './asteroidView';
import { Morse } from '../play/morse';
import { bumpRocks } from '../play/rockBumps';
import { Rock, type RockMaterial, type RockSettings, type RockShapeSettings } from '../play/rock';
import { RockView } from '../play/rockView';
import { Saucer, type SaucerSettings } from '../play/saucer';
import { SAUCER_ABOVE_ROCKS, SaucerView, type SaucerLook } from '../play/saucerView';
import type { PlayBounds } from '../play/wrap';

/** The home screen backdrop's numbers, from the tuning file. */
export interface MenuRocksSettings {
  /** How many rocks drift behind the menus. Each is a size its material really passes through in play. */
  readonly count: number;
  /** How often each material appears, out of the total. */
  readonly materials: Readonly<Record<RockMaterial, number>>;
  /** The rocks drift this share of their speed in play, so the menus stay calm. */
  readonly speedShare: number;
  /** The wait between saucers passing, in seconds, picked between these. */
  readonly saucerGap: { readonly fewest: number; readonly most: number };
  /** The first saucer comes after this share of the usual wait. */
  readonly firstSaucerShare: number;
}

/** What the backdrop is made from: the game's own rocks and saucer, and how each is drawn. */
export interface MenuRocksParts {
  readonly rocks: RockSettings;
  readonly shape: RockShapeSettings;
  readonly rockLooks: Readonly<Record<RockMaterial, AsteroidLook>>;
  readonly saucer: SaucerSettings;
  readonly saucerLook: SaucerLook & { readonly morse: string; readonly morseUnit: number };
  readonly bounds: PlayBounds;
}

/** Behind the menu's words: far enough back that the saucer, drawn above the rocks, stays behind them too. */
export const MENU_ROCKS_BEHIND = -9;

/**
 * The game's own rocks drifting behind the menu screens, in all three
 * materials and every size, wrapping round the edges and bumping into each
 * other exactly as they do in play. Now and then a saucer passes, blinking its morse silently, so the
 * home screens show what the game holds.
 */
export class MenuRocks implements Backdrop {
  readonly object = new Group();
  readonly #parts: MenuRocksParts;
  readonly #settings: MenuRocksSettings;
  readonly #random: SeededRandom;
  readonly #rocks: { rock: Rock; view: RockView }[] = [];
  readonly #rockList: Rock[] = [];
  #saucer: { saucer: Saucer; view: SaucerView; morse: Morse } | undefined;
  #saucerWait: number;

  constructor(settings: MenuRocksSettings, parts: MenuRocksParts, seed: number) {
    this.#settings = settings;
    this.#parts = parts;
    this.#random = new SeededRandom(seed);
    const random = this.#random;
    const { halfWidth, halfHeight } = parts.bounds;
    for (let i = 0; i < settings.count; i++) {
      const material = this.#pickMaterial();
      const sizes = parts.rocks.materials[material].sizes;
      const size = sizes[Math.floor(random.range(0, sizes.length))] ?? 0;
      const angle = random.range(0, Math.PI * 2);
      const speed = (parts.rocks.driftSpeed[size] ?? 1) * settings.speedShare;
      const rock = new Rock(
        Math.floor(random.range(1, 1e9)), size, parts.rocks, parts.shape, parts.bounds,
        { x: 0, y: 0, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed },
        material,
      );
      // Somewhere clear of the rocks already placed, so none start overlapped.
      for (let tries = 0; tries < 50; tries++) {
        rock.x = random.range(-halfWidth, halfWidth);
        rock.y = random.range(-halfHeight, halfHeight);
        if (this.#rocks.every(({ rock: other }) => other.distanceTo(rock.x, rock.y) > other.reach + rock.reach)) break;
      }
      const view = new RockView(rock, new AsteroidView(rock.asteroid, parts.rockLooks[rock.material]), parts.bounds);
      view.object.position.z = MENU_ROCKS_BEHIND;
      this.object.add(view.object);
      this.#rocks.push({ rock, view });
      this.#rockList.push(rock);
    }
    this.#saucerWait = random.range(settings.saucerGap.fewest, settings.saucerGap.most) * settings.firstSaucerShare;
  }

  /** The rocks drifting behind the menus. For tests. */
  get rocks(): readonly Rock[] {
    return this.#rockList;
  }

  /** Whether a saucer is passing. For tests. */
  get saucerPassing(): boolean {
    return this.#saucer !== undefined;
  }

  update(seconds: number): void {
    // Rocks bump into each other and bounce apart, as in play.
    bumpRocks(this.rocks, this.#parts.rocks.bounce);
    for (const { rock, view } of this.#rocks) {
      rock.update(seconds);
      // In play, a knock eases back to the drift speed. Here, the calmer menu speed is kept instead.
      const target = (this.#parts.rocks.driftSpeed[rock.size] ?? 1) * this.#settings.speedShare;
      const speed = rock.speed;
      if (speed > 0) {
        rock.vx *= target / speed;
        rock.vy *= target / speed;
      }
      view.update();
    }
    this.#flySaucer(seconds);
  }

  #flySaucer(seconds: number): void {
    const passing = this.#saucer;
    if (passing) {
      passing.saucer.update(seconds);
      passing.morse.update(seconds);
      passing.view.update(passing.morse.isOn);
      if (!passing.saucer.active) this.#removeSaucer();
      return;
    }
    this.#saucerWait -= seconds;
    if (this.#saucerWait > 0) return;
    const { saucerGap } = this.#settings;
    this.#saucerWait = this.#random.range(saucerGap.fewest, saucerGap.most);
    const { saucer: settings, saucerLook, bounds } = this.#parts;
    const saucer = new Saucer(settings, bounds, this.#random);
    const view = new SaucerView(saucer, saucerLook);
    // In front of the rocks, never through them.
    view.object.position.z = MENU_ROCKS_BEHIND + SAUCER_ABOVE_ROCKS;
    this.object.add(view.object);
    this.#saucer = { saucer, view, morse: new Morse(saucerLook.morse, saucerLook.morseUnit) };
  }

  #removeSaucer(): void {
    if (!this.#saucer) return;
    this.object.remove(this.#saucer.view.object);
    this.#saucer.view.dispose();
    this.#saucer = undefined;
  }

  #pickMaterial(): RockMaterial {
    const shares = this.#settings.materials;
    const names = Object.keys(shares) as RockMaterial[];
    let roll = this.#random.range(0, names.reduce((sum, name) => sum + shares[name], 0));
    for (const name of names) {
      roll -= shares[name];
      if (roll < 0) return name;
    }
    return 'grey';
  }

  dispose(): void {
    for (const { view } of this.#rocks) view.dispose();
    this.#removeSaucer();
  }
}
