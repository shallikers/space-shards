import { Group } from 'three';
import type { Action, HeldActions } from '../core/input';
import { SeededRandom } from '../core/random';
import { Signal } from '../core/signal';
import type { GameScene } from '../shell/shell';
import type { ScreenKit } from '../shell/screens/screen';
import { addText } from '../shell/screens/text';
import type { TextView } from '../shell/text/textView';
import { AsteroidView } from './asteroid/asteroidView';
import { BulletsView } from './play/bulletsView';
import { DebrisView } from './play/debrisView';
import type { Rock } from './play/rock';
import { Round, type RoundOptions } from './play/round';
import { ShipView, type ShipViewSettings } from './play/shipView';
import { ShipModel, type ShipColours } from './ship/shipModel';

/** How the game looks: colours and sizes for the views, from the tuning file. */
export interface ShardsLook {
  readonly ship: ShipViewSettings;
  readonly shipColours: ShipColours;
  readonly bullets: { readonly length: number; readonly colour: number };
  readonly rockColour: number;
  readonly debris: {
    readonly burstPieces: number;
    readonly fadeSeconds: number;
    readonly speed: number;
    readonly size: number;
    readonly sparks: number;
    readonly sparkSeconds: number;
    readonly sparkColour: number;
    readonly shipPieces: number;
  };
  readonly headingHeight: number;
}

/** Ship, bullets and debris sit above the rocks, so a rock never hides them. */
const ABOVE_ROCKS = 3;
/** A faint glow on rock and ship debris, so small chips still show against the black when they face away from the light. */
const ROCK_DEBRIS_GLOW = 0.35;
/** The most pieces of debris and sparks on screen at once. */
const DEBRIS_POOL = 160;

/**
 * Space Shards' game scene: one game, from the first level to game over.
 *
 * The round holds the rules. This scene draws them: it makes a view for each
 * rock as it appears, throws sparks and debris when things are hit, and shows
 * GAME OVER. It reads the controls each frame and tells the shell about the
 * score, level and lives through its signals.
 *
 * Controls: the left and right arrows turn, the up arrow thrusts, the down
 * arrow brakes, Space fires and Escape quits.
 */
export class ShardsGame implements GameScene {
  readonly object = new Group();
  readonly scoreChanged = new Signal<number>();
  readonly levelChanged = new Signal<number>();
  readonly livesChanged = new Signal<number>();
  readonly shipLost = new Signal();
  readonly ended = new Signal<number>();
  readonly round: Round;

  readonly #kit: ScreenKit;
  readonly #controls: HeldActions;
  readonly #look: ShardsLook;
  readonly #shipView: ShipView;
  readonly #bulletsView: BulletsView;
  readonly #debris: DebrisView;
  readonly #rockViews = new Map<Rock, AsteroidView>();
  readonly #rockLayer = new Group();
  #gameOverText: TextView | undefined;
  #started = false;

  constructor(kit: ScreenKit, controls: HeldActions, seed: number, options: RoundOptions, look: ShardsLook) {
    this.#kit = kit;
    this.#controls = controls;
    this.#look = look;
    this.round = new Round(seed, options);
    this.#shipView = new ShipView(this.round.ship, new ShipModel(look.shipColours), look.ship);
    this.#bulletsView = new BulletsView(this.round.bullets, { ...look.bullets, lifetime: options.bullets.lifetime });
    this.#debris = new DebrisView(DEBRIS_POOL, new SeededRandom(seed ^ 0x6a09e667));
    for (const layer of [this.#shipView.object, this.#bulletsView.object, this.#debris.object]) layer.position.z = ABOVE_ROCKS;
    this.object.add(this.#rockLayer, this.#shipView.object, this.#bulletsView.object, this.#debris.object);
    this.#connect();
  }

  #connect(): void {
    const round = this.round;
    const { debris, rockColour, shipColours } = this.#look;
    round.scoreChanged.connect((score) => this.scoreChanged.emit(score));
    round.levelChanged.connect((level) => this.levelChanged.emit(level));
    round.livesChanged.connect((lives) => this.livesChanged.emit(lives));
    round.rockAdded.connect((rock) => {
      const view = new AsteroidView(rock.asteroid, rockColour);
      view.object.position.set(rock.x, rock.y, 0);
      this.#rockViews.set(rock, view);
      this.#rockLayer.add(view.object);
    });
    round.rockRemoved.connect((rock) => {
      const view = this.#rockViews.get(rock);
      if (!view) return;
      this.#rockLayer.remove(view.object);
      view.dispose();
      this.#rockViews.delete(rock);
      // A puff of dust as the rock breaks apart.
      this.#debris.spray({
        x: rock.x, y: rock.y, vx: rock.vx, vy: rock.vy, count: 4, speed: debris.speed * 0.6,
        size: debris.size * (rock.size === 0 ? 2 : 1.3), seconds: debris.fadeSeconds * 0.8, colour: rockColour, glow: ROCK_DEBRIS_GLOW,
      });
    });
    round.rockHit.connect((hit) => {
      // Sparks fly back from the face that was struck, with a chip of the rock.
      this.#debris.spray({
        x: hit.x, y: hit.y, vx: -hit.dx * 3, vy: -hit.dy * 3, count: debris.sparks, speed: debris.speed * 1.4,
        size: debris.size * 0.5, seconds: debris.sparkSeconds, colour: debris.sparkColour, glow: 2,
      });
      this.#debris.spray({
        x: hit.x, y: hit.y, vx: hit.rock.vx - hit.dx, vy: hit.rock.vy - hit.dy, count: 1, speed: debris.speed * 0.5,
        size: debris.size, seconds: debris.fadeSeconds, colour: rockColour, glow: ROCK_DEBRIS_GLOW,
      });
    });
    round.rockBurst.connect((rock) => {
      this.#debris.spray({
        x: rock.x, y: rock.y, vx: rock.vx, vy: rock.vy, count: debris.burstPieces, speed: debris.speed,
        size: debris.size, seconds: debris.fadeSeconds, colour: rockColour, glow: ROCK_DEBRIS_GLOW,
      });
    });
    round.shipDestroyed.connect((loss) => {
      this.#shipView.object.visible = false;
      this.#debris.spray({
        x: loss.x, y: loss.y, vx: loss.vx * 0.4, vy: loss.vy * 0.4, count: debris.shipPieces, speed: debris.speed * 1.2,
        size: debris.size, seconds: debris.fadeSeconds * 1.5, colour: shipColours.hull, glow: ROCK_DEBRIS_GLOW,
      });
      this.#debris.spray({
        x: loss.x, y: loss.y, vx: loss.vx * 0.4, vy: loss.vy * 0.4, count: debris.sparks * 3, speed: debris.speed * 1.8,
        size: debris.size * 0.6, seconds: debris.sparkSeconds * 2, colour: shipColours.glow, glow: 2,
      });
      this.shipLost.emit();
    });
    round.shipSpawned.connect(() => {
      this.#shipView.object.visible = true;
    });
    round.gameOver.connect(() => {
      this.#gameOverText = addText(this.#kit, this.object, 'GAME OVER', this.#look.headingHeight, 0, this.#kit.bright);
      this.#gameOverText.object.position.z = ABOVE_ROCKS + 1;
    });
    round.ended.connect((score) => this.ended.emit(score));
  }

  update(seconds: number): void {
    // Start on the first frame, once the shell has connected to this scene's signals.
    if (!this.#started) {
      this.#started = true;
      this.round.start();
    }
    const held = this.#controls;
    this.round.update(seconds, {
      turn: (held.isHeld('right') ? 1 : 0) - (held.isHeld('left') ? 1 : 0),
      thrust: held.isHeld('up'),
      brake: held.isHeld('down'),
    });
    this.#shipView.update(seconds);
    this.#bulletsView.update();
    for (const [rock, view] of this.#rockViews) {
      view.object.position.set(rock.x, rock.y, 0);
      view.update();
    }
    this.#debris.update(seconds);
  }

  onAction(action: Action): void {
    if (action === 'select') this.round.fire();
    else if (action === 'back') this.round.quit();
  }

  onPointerMove(): void {}

  onPointerPress(): void {
    this.round.fire();
  }

  dispose(): void {
    this.round.dispose();
    this.#shipView.dispose();
    this.#bulletsView.dispose();
    this.#debris.dispose();
    for (const view of this.#rockViews.values()) view.dispose();
    this.#rockViews.clear();
    this.#gameOverText?.dispose();
    for (const signal of [this.scoreChanged, this.levelChanged, this.livesChanged, this.ended]) signal.clear();
    this.shipLost.clear();
  }
}
