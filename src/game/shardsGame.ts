import { Group } from 'three';
import type { Action, HeldActions } from '../core/input';
import { SeededRandom } from '../core/random';
import { Signal } from '../core/signal';
import type { GameScene, GateFlight } from '../shell/shell';
import type { ScreenKit } from '../shell/screens/screen';
import { addText } from '../shell/screens/text';
import type { TextView } from '../shell/text/textView';
import { AsteroidView, rockColour, type AsteroidLook } from './asteroid/asteroidView';
import { BulletsView } from './play/bulletsView';
import { DebrisView } from './play/debrisView';
import { ExplosionView, type ExplosionLook } from './play/explosionView';
import type { Chip, Rock } from './play/rock';
import { RockView } from './play/rockView';
import { Round, type RoundOptions, type ShipFlight } from './play/round';
import { ShipView, type ShipViewSettings } from './play/shipView';
import { ShipModel, type ShipColours } from './ship/shipModel';

/** A flight in play-area units, measured instead in half-heights of the play area, as the frame expects. */
function toGateFlight(flight: ShipFlight, halfHeight: number): GateFlight {
  return { seconds: flight.seconds, x: flight.x / halfHeight, y: flight.y / halfHeight, vx: flight.vx / halfHeight, vy: flight.vy / halfHeight };
}

/** How the game looks: colours and sizes for the views, from the tuning file. */
export interface ShardsLook {
  readonly ship: ShipViewSettings;
  readonly shipColours: ShipColours;
  readonly bullets: { readonly length: number; readonly colour: number };
  /** The rocks' colours, and the glow of fresh breaks. */
  readonly rocks: AsteroidLook;
  /** How long a chip knocked off a rock takes to shrink away, in seconds. */
  readonly chipSeconds: number;
  readonly debris: {
    readonly burstPieces: number;
    readonly fadeSeconds: number;
    readonly speed: number;
    readonly size: number;
    readonly sparks: number;
    readonly sparkSeconds: number;
    readonly sparkColour: number;
    readonly shipPieces: number;
    readonly shipFadeSeconds: number;
  };
  readonly explosion: ExplosionLook & { readonly afterBursts: number; readonly afterBurstGap: number };
  readonly headingHeight: number;
}

/** Ship, bullets and debris sit above the rocks, so a rock never hides them. */
const ABOVE_ROCKS = 3;
/** A faint glow on rock and ship debris, so small chips still show against the black when they face away from the light. */
const DEBRIS_GLOW = 0.35;
/** The most pieces of debris and sparks on screen at once. */
const DEBRIS_POOL = 220;

/**
 * Space Shards' game scene: one game, from the first level to game over.
 *
 * The round holds the rules. This scene draws them: it makes a view for each
 * rock as it appears, throws sparks and debris when things are hit, explodes
 * the ship, and shows each new level's number and GAME OVER. It reads the
 * controls each frame and tells the shell what happened through its signals.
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
  readonly shipLaunched = new Signal<GateFlight>();
  readonly shipLanding = new Signal<GateFlight>();
  readonly levelCleared = new Signal<number>();
  readonly ended = new Signal<number>();
  readonly round: Round;

  readonly #kit: ScreenKit;
  readonly #controls: HeldActions;
  readonly #look: ShardsLook;
  readonly #shipView: ShipView;
  readonly #bulletsView: BulletsView;
  readonly #debris: DebrisView;
  readonly #explosion: ExplosionView;
  readonly #rockViews = new Map<Rock, RockView>();
  readonly #rockLayer = new Group();
  /** Chips knocked off rocks, flying away and shrinking. */
  #chips: { chip: Chip; view: AsteroidView; x: number; y: number; age: number }[] = [];
  /** Sparks still to come in the ship's explosion: when, and where. */
  #afterBursts: { at: number; x: number; y: number }[] = [];
  #clock = 0;
  #message: TextView | undefined;
  #started = false;

  constructor(kit: ScreenKit, controls: HeldActions, seed: number, options: RoundOptions, look: ShardsLook) {
    this.#kit = kit;
    this.#controls = controls;
    this.#look = look;
    this.round = new Round(seed, options);
    this.#shipView = new ShipView(this.round.ship, new ShipModel(look.shipColours), look.ship);
    this.#shipView.object.visible = false;
    this.#bulletsView = new BulletsView(this.round.bullets, { ...look.bullets, lifetime: options.bullets.lifetime });
    this.#debris = new DebrisView(DEBRIS_POOL, new SeededRandom(seed ^ 0x6a09e667));
    this.#explosion = new ExplosionView(look.explosion);
    for (const layer of [this.#shipView.object, this.#bulletsView.object, this.#debris.object, this.#explosion.object]) {
      layer.position.z = ABOVE_ROCKS;
    }
    this.object.add(this.#rockLayer, this.#shipView.object, this.#bulletsView.object, this.#debris.object, this.#explosion.object);
    this.#connect(options);
  }

  #connect(options: RoundOptions): void {
    const round = this.round;
    const { debris, rocks } = this.#look;
    const colourOf = (rock: Rock): number => rockColour(rocks, rock.asteroid.tone);
    round.scoreChanged.connect((score) => this.scoreChanged.emit(score));
    round.levelChanged.connect((level) => this.levelChanged.emit(level));
    round.reserveChanged.connect((reserve) => this.livesChanged.emit(reserve));
    round.shipLaunched.connect((flight) => this.shipLaunched.emit(toGateFlight(flight, options.bounds.halfHeight)));
    round.shipLanding.connect((flight) => this.shipLanding.emit(toGateFlight(flight, options.bounds.halfHeight)));
    round.levelCleared.connect((level) => {
      this.#showMessage(`LEVEL ${String(level).padStart(2, '0')}`);
      this.levelCleared.emit(level);
    });
    round.rockAdded.connect((rock) => {
      const view = new RockView(rock, new AsteroidView(rock.asteroid, rocks), options.bounds);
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
        size: debris.size * (rock.size === 0 ? 2 : 1.3), seconds: debris.fadeSeconds * 0.8, colour: colourOf(rock), glow: DEBRIS_GLOW,
      });
    });
    round.rockHit.connect((hit) => {
      // Sparks fly back from the face that was struck, with a chip of the rock.
      this.#debris.spray({
        x: hit.x, y: hit.y, vx: -hit.dx * 3, vy: -hit.dy * 3, count: debris.sparks, speed: debris.speed * 1.4,
        size: debris.size * 0.5, seconds: debris.sparkSeconds, colour: debris.sparkColour, glow: 2,
      });
      if (hit.chip) this.#addChip(hit.chip);
      // A little grit from the face, in the rock's colour.
      this.#debris.spray({
        x: hit.x, y: hit.y, vx: hit.rock.vx - hit.dx, vy: hit.rock.vy - hit.dy, count: 2, speed: debris.speed * 0.5,
        size: debris.size * 0.6, seconds: debris.fadeSeconds, colour: colourOf(hit.rock), glow: DEBRIS_GLOW,
      });
    });
    round.rockBurst.connect((rock) => {
      this.#debris.spray({
        x: rock.x, y: rock.y, vx: rock.vx, vy: rock.vy, count: debris.burstPieces, speed: debris.speed,
        size: debris.size, seconds: debris.fadeSeconds, colour: colourOf(rock), glow: DEBRIS_GLOW,
      });
    });
    round.shipDestroyed.connect((loss) => this.#explodeShip(loss.x, loss.y, loss.vx, loss.vy));
    round.gameOver.connect(() => this.#showMessage('GAME OVER'));
    round.ended.connect((score) => this.ended.emit(score));
  }

  /** Show a chip flying off a rock. */
  #addChip(chip: Chip): void {
    const view = new AsteroidView(chip.asteroid, this.#look.rocks);
    view.object.position.set(chip.x, chip.y, 0);
    this.#rockLayer.add(view.object);
    this.#chips.push({ chip, view, x: chip.x, y: chip.y, age: 0 });
  }

  /** Move the chips on, spinning and shrinking, and remove them once gone. */
  #updateChips(seconds: number): void {
    const life = this.#look.chipSeconds;
    this.#chips = this.#chips.filter((flying) => {
      flying.age += seconds;
      flying.x += flying.chip.vx * seconds;
      flying.y += flying.chip.vy * seconds;
      flying.chip.asteroid.update(seconds);
      const t = Math.min(1, flying.age / life);
      flying.view.update();
      flying.view.object.position.set(flying.x, flying.y, 0);
      // Full size for the first part of its flight, then shrinking away.
      flying.view.setScale(1 - Math.max(0, (t - 0.4) / 0.6) ** 2);
      if (t < 1) return true;
      this.#rockLayer.remove(flying.view.object);
      flying.view.dispose();
      return false;
    });
  }

  /** The ship's end: a flash and a shock ring, the ship breaking into many pieces, and bursts of sparks that follow. */
  #explodeShip(x: number, y: number, vx: number, vy: number): void {
    const { debris, shipColours, explosion } = this.#look;
    this.#explosion.burst(x, y);
    const drift = { vx: vx * 0.3, vy: vy * 0.3 };
    for (const colour of [shipColours.hull, shipColours.engine, shipColours.cockpit]) {
      this.#debris.spray({
        x, y, ...drift, count: Math.round(debris.shipPieces / 3), speed: debris.speed * 1.3,
        size: debris.size * 2, seconds: debris.shipFadeSeconds, colour, glow: DEBRIS_GLOW,
      });
    }
    this.#sparks(x, y, 4);
    for (let i = 1; i <= explosion.afterBursts; i++) {
      this.#afterBursts.push({ at: this.#clock + i * explosion.afterBurstGap, x: x + drift.vx * i * 0.3, y: y + drift.vy * i * 0.3 });
    }
    this.shipLost.emit();
  }

  #sparks(x: number, y: number, strength: number): void {
    const { debris, shipColours } = this.#look;
    this.#debris.spray({
      x, y, vx: 0, vy: 0, count: debris.sparks * strength, speed: debris.speed * 2,
      size: debris.size * 0.6, seconds: debris.sparkSeconds * 3, colour: shipColours.glow, glow: 2.5,
    });
  }

  #hideMessage(): void {
    if (!this.#message) return;
    this.object.remove(this.#message.object);
    this.#message.dispose();
    this.#message = undefined;
  }

  #showMessage(text: string): void {
    this.#hideMessage();
    this.#message = addText(this.#kit, this.object, text, this.#look.headingHeight, 0, this.#kit.bright);
    this.#message.object.position.z = ABOVE_ROCKS + 1;
  }

  update(seconds: number): void {
    // Start on the first frame, once the shell has connected to this scene's signals.
    if (!this.#started) {
      this.#started = true;
      this.round.start();
    }
    this.#clock += seconds;
    const held = this.#controls;
    const round = this.round;
    round.update(seconds, {
      turn: (held.isHeld('right') ? 1 : 0) - (held.isHeld('left') ? 1 : 0),
      thrust: held.isHeld('up'),
      brake: held.isHeld('down'),
    });
    // The level's number shows only while it is celebrated.
    if (round.state !== 'celebrating' && round.state !== 'gameOver' && round.state !== 'ended') this.#hideMessage();
    this.#shipView.object.visible = round.shipShown;
    this.#shipView.update(seconds, round.invulnerableLeft);
    this.#bulletsView.update();
    for (const view of this.#rockViews.values()) view.update();
    this.#updateChips(seconds);
    this.#afterBursts = this.#afterBursts.filter((burst) => {
      if (burst.at > this.#clock) return true;
      this.#sparks(burst.x, burst.y, 2);
      return false;
    });
    this.#debris.update(seconds);
    this.#explosion.update(seconds);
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
    this.#explosion.dispose();
    for (const view of this.#rockViews.values()) view.dispose();
    this.#rockViews.clear();
    for (const { view } of this.#chips) view.dispose();
    this.#chips = [];
    this.#hideMessage();
    for (const signal of [this.scoreChanged, this.levelChanged, this.livesChanged, this.shipLaunched, this.shipLanding, this.levelCleared, this.ended]) {
      signal.clear();
    }
    this.shipLost.clear();
  }
}
