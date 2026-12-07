import { cueSounds } from './sound/soundCues';
import { Group } from 'three';
import type { Action, GameControls } from '../core/input';
import { steerByAim, thrustPower, type AimSteering, type ThrustRamp } from './play/aimSteering';
import { WheelTurn, type WheelSettings } from './play/wheelTurn';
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
import type { Rock, RockMaterial } from './play/rock';
import { RockView } from './play/rockView';
import { Morse } from './play/morse';
import type { Saucer } from './play/saucer';
import { SAUCER_ABOVE_ROCKS, SaucerView, type SaucerLook } from './play/saucerView';
import { Round, type RoundOptions, type ShipFlight } from './play/round';
import { ShipView, type ShipViewSettings } from './play/shipView';
import { ShipModel, type ShipColours } from './ship/shipModel';
import { SILENT, type GameSounds } from './sound/shardsSounds';
import { HeldFire } from './play/heldFire';

/** A flight in play-area units, measured instead in half-heights of the play area, as the frame expects. */
function toGateFlight(flight: ShipFlight, halfHeight: number): GateFlight {
  return { seconds: flight.seconds, x: flight.x / halfHeight, y: flight.y / halfHeight, vx: flight.vx / halfHeight, vy: flight.vy / halfHeight };
}

/** How the game looks: colours and sizes for the views, from the tuning file. */
export interface ShardsLook {
  readonly ship: ShipViewSettings;
  readonly shipColours: ShipColours;
  readonly bullets: { readonly length: number; readonly colour: number };
  /** Each material's colours, and the glow of fresh breaks. */
  readonly rocks: Readonly<Record<RockMaterial, AsteroidLook>>;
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
    readonly crumbleDust: { readonly count: number; readonly perRadius: number; readonly size: number };
    readonly grit: { readonly count: number; readonly size: number };
  };
  readonly explosion: ExplosionLook & { readonly afterBursts: number; readonly afterBurstGap: number };
  /** The saucer's look, and its morse message in dots and dashes, with the length of one dot in seconds. */
  readonly saucer: SaucerLook & { readonly morse: string; readonly morseUnit: number };
  /** The points that show where a saucer was shot down: how tall, and for how long. */
  readonly points: { readonly height: number; readonly seconds: number };
  /** The pieces a shot-down saucer breaks into, for each of its colours: how many, and how much faster, bigger and brighter than rock dust. */
  readonly saucerDebris: { readonly count: number; readonly faster: number; readonly bigger: number; readonly glow: number };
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
  readonly levelCleared = new Signal<number>();
  readonly ended = new Signal<number>();
  readonly round: Round;

  readonly #kit: ScreenKit;
  readonly #controls: GameControls;
  readonly #steering: AimSteering;
  /** On a phone, thrust starts gently and builds. Without one, as on a desktop, it is always full. */
  readonly #ramp: ThrustRamp | undefined;
  /** How long the ship has been thrusting without a break, for the ramp. */
  #thrustSeconds = 0;
  /** The mouse wheel's turn, waiting to be done. */
  readonly #wheel: WheelTurn;
  /** Fire held down goes on firing. */
  readonly #heldFire: HeldFire;
  readonly #turnSpeed: number;
  readonly #look: ShardsLook;
  readonly #sounds: GameSounds;
  readonly #shipView: ShipView;
  readonly #bulletsView: BulletsView;
  readonly #debris: DebrisView;
  readonly #explosion: ExplosionView;
  readonly #rockViews = new Map<Rock, RockView>();
  readonly #rockLayer = new Group();
  /** Sparks still to come in the ship's explosion: when, and where. */
  #afterBursts: { at: number; x: number; y: number }[] = [];
  #clock = 0;
  #message: TextView | undefined;
  /** The saucer's drawing and its morse, while one is on screen. */
  #saucer: { view: SaucerView; morse: Morse; saucer: Saucer } | undefined;
  /** Points showing where saucers were shot down, and when each goes. */
  #points: { view: TextView; until: number }[] = [];
  readonly #halfWidth: number;
  #started = false;
  /** While paused, nothing moves. The shell shows the pause menu. */
  #paused = false;

  constructor(kit: ScreenKit, controls: GameControls, seed: number, options: RoundOptions & { readonly steering: AimSteering; readonly thrustRamp?: ThrustRamp; readonly wheel: WheelSettings; readonly fireEvery: number }, look: ShardsLook, sounds: GameSounds = SILENT) {
    this.#kit = kit;
    this.#controls = controls;
    this.#steering = options.steering;
    this.#ramp = options.thrustRamp;
    this.#wheel = new WheelTurn(options.wheel);
    this.#heldFire = new HeldFire(options.fireEvery);
    this.#turnSpeed = options.ship.turnSpeed;
    this.#look = look;
    this.#sounds = sounds;
    this.#halfWidth = options.bounds.halfWidth;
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
    const colourOf = (rock: Rock): number => rockColour(rocks[rock.material], rock.asteroid.tone);
    round.scoreChanged.connect((score) => this.scoreChanged.emit(score));
    round.levelChanged.connect((level) => this.levelChanged.emit(level));
    round.reserveChanged.connect((reserve) => this.livesChanged.emit(reserve));
    round.shipLaunched.connect((flight) => this.shipLaunched.emit(toGateFlight(flight, options.bounds.halfHeight)));
    round.levelCleared.connect((level) => {
      this.#showMessage(`LEVEL ${String(level).padStart(2, '0')}`);
      this.levelCleared.emit(level);
    });
    round.rockAdded.connect((rock) => {
      const view = new RockView(rock, new AsteroidView(rock.asteroid, rocks[rock.material]), options.bounds);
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
    cueSounds(round, this.#sounds);
    round.rockHit.connect((hit) => {
      // Sparks fly back from the face that was struck, with a chip of the rock.
      this.#debris.spray({
        x: hit.x, y: hit.y, vx: -hit.dx * 3, vy: -hit.dy * 3, count: debris.sparks, speed: debris.speed * 1.4,
        size: debris.size * 0.5, seconds: debris.sparkSeconds, colour: debris.sparkColour, glow: 2,
      });
      // A little grit from the face, in the rock's colour.
      this.#debris.spray({
        x: hit.x, y: hit.y, vx: hit.rock.vx - hit.dx, vy: hit.rock.vy - hit.dy, count: debris.grit.count, speed: debris.speed * 0.5,
        size: debris.size * debris.grit.size, seconds: debris.fadeSeconds, colour: colourOf(hit.rock), glow: DEBRIS_GLOW,
      });
    });
    round.rockBurst.connect((rock) => {
      this.#debris.spray({
        x: rock.x, y: rock.y, vx: rock.vx, vy: rock.vy, count: debris.burstPieces, speed: debris.speed,
        size: debris.size, seconds: debris.fadeSeconds, colour: colourOf(rock), glow: DEBRIS_GLOW,
      });
    });
    round.rockCrumbled.connect((rock) => {
      // Each piece too small to keep crumbles into a puff of dust where it was.
      for (const crumb of rock.crumbs) {
        this.#debris.spray({
          x: crumb.x, y: crumb.y, vx: rock.vx, vy: rock.vy, count: Math.round(debris.crumbleDust.count + crumb.radius * debris.crumbleDust.perRadius), speed: debris.speed * 0.7,
          size: debris.size * (debris.crumbleDust.size + crumb.radius), seconds: debris.fadeSeconds, colour: colourOf(rock), glow: DEBRIS_GLOW,
        });
      }
    });
    round.saucerArrived.connect((saucer) => {
      const view = new SaucerView(saucer, this.#look.saucer);
      // In front of the rocks, never through them.
      view.object.position.z = SAUCER_ABOVE_ROCKS;
      this.object.add(view.object);
      this.#saucer = { view, saucer, morse: new Morse(this.#look.saucer.morse, this.#look.saucer.morseUnit) };
    });
    round.saucerLeft.connect(() => this.#removeSaucer());
    round.saucerDestroyed.connect((saucer) => {
      this.#removeSaucer();
      this.#explosion.burst(saucer.x, saucer.y);
      const { hull, dome, lights } = this.#look.saucer;
      const pieces = this.#look.saucerDebris;
      for (const colour of [hull, dome, lights]) {
        this.#debris.spray({
          x: saucer.x, y: saucer.y, vx: 0, vy: 0, count: pieces.count, speed: debris.speed * pieces.faster,
          size: debris.size * pieces.bigger, seconds: debris.fadeSeconds, colour, glow: colour === hull ? DEBRIS_GLOW : pieces.glow,
        });
      }
      this.#showPoints(options.saucers.score, saucer.x, saucer.y);
    });
    round.shipDestroyed.connect((loss) => this.#explodeShip(loss.x, loss.y, loss.vx, loss.vy));
    round.gameOver.connect(() => this.#showMessage('GAME OVER'));
    round.ended.connect((score) => this.ended.emit(score));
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

  #removeSaucer(): void {
    if (!this.#saucer) return;
    this.object.remove(this.#saucer.view.object);
    this.#saucer.view.dispose();
    this.#saucer = undefined;
  }

  /** Show the points scored, where they were scored, for a moment. */
  #showPoints(points: number, x: number, y: number): void {
    const view = addText(this.#kit, this.object, String(points), this.#look.points.height, y, this.#kit.bright, 'centre', x);
    view.object.position.z = ABOVE_ROCKS + 1;
    this.#points.push({ view, until: this.#clock + this.#look.points.seconds });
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
    // The wheel's clicks while paused, or with no ship to turn, are dropped, so the ship never jumps on return.
    const clicks = this.#controls.takeWheel?.() ?? 0;
    if (this.#paused) return;
    this.#clock += seconds;
    const held = this.#controls;
    const round = this.round;
    if (round.state === 'playing') this.#wheel.add(clicks);
    else this.#wheel.clear();
    // On a phone, a thumb on the stick steers; the keys still work alongside it.
    const aim = held.aim ? steerByAim(held.aim, round.ship.angle, this.#steering, held.thrustStyle === 'stick') : { turn: 0, thrust: false };
    const keyTurn = (held.isHeld('right') ? 1 : 0) - (held.isHeld('left') ? 1 : 0);
    const others = Math.max(-1, Math.min(1, keyTurn + aim.turn));
    // The wheel turns as far as the keys and stick leave room for; the rest keeps waiting.
    const wheelTurn = this.#wheel.take(seconds, this.#turnSpeed, others);
    const thrust = held.isHeld('up') || aim.thrust;
    if (this.#heldFire.update(seconds, held.isHeld('fire'), round.state === 'playing')) round.fire();
    // The ramp counts only while the ship can fly, so a thrust held through a loss or a lap still starts gently.
    this.#thrustSeconds = thrust && round.state === 'playing' ? this.#thrustSeconds + seconds : 0;
    round.update(seconds, {
      turn: others + wheelTurn,
      thrust,
      // Measured from the start of this frame's thrust, so the first frame of a dab is gentle too.
      thrustPower: this.#ramp ? thrustPower(this.#thrustSeconds - seconds, this.#ramp) : 1,
      brake: held.isHeld('down'),
    });
    // The level's number shows only while it is celebrated.
    if (round.state !== 'celebrating' && round.state !== 'lapping' && round.state !== 'gameOver' && round.state !== 'ended') this.#hideMessage();
    this.#shipView.object.visible = round.shipVisible;
    this.#shipView.update(seconds, round.invulnerableLeft);
    this.#bulletsView.update();
    for (const view of this.#rockViews.values()) view.update();
    this.#updateSaucer(seconds);
    this.#points = this.#points.filter((shown) => {
      if (shown.until > this.#clock) return true;
      this.object.remove(shown.view.object);
      shown.view.dispose();
      return false;
    });
    this.#afterBursts = this.#afterBursts.filter((burst) => {
      if (burst.at > this.#clock) return true;
      this.#sparks(burst.x, burst.y, 2);
      return false;
    });
    this.#debris.update(seconds);
    this.#explosion.update(seconds);
  }

  /** Move the saucer's drawing, blink its lights with its morse, and beep each tone from its side of the screen. */
  #updateSaucer(seconds: number): void {
    const shown = this.#saucer;
    if (!shown) return;
    for (const tone of shown.morse.update(seconds)) this.#sounds.saucerBeep(tone.seconds, Math.max(-1, Math.min(1, shown.saucer.x / this.#halfWidth)));
    shown.view.update(shown.morse.isOn);
  }

  /** Whether the game is paused. */
  get isPaused(): boolean {
    return this.#paused;
  }

  /** A ship mid-way from the lives counter cannot be paused, as the frame flies that part on its own clock. */
  /** A ship still flying in cannot be paused, and there is nothing to pause once the game is over. */
  get canPause(): boolean {
    const state = this.round.state;
    return state !== 'launching' && state !== 'gameOver' && state !== 'ended';
  }

  /** Hold everything still, or carry on. The shell shows the pause menu, so a message such as the level number hides behind it. */
  setPaused(on: boolean): void {
    if (this.#paused && !on) this.#heldFire.latch();
    this.#paused = on;
    if (this.#message) this.#message.object.visible = !on;
  }

  quit(): void {
    this.round.quit();
  }

  /** Space, Return and a phone's fire button fire, and go on firing while held. Escape, and a tap on a phone's top band, are the shell's: they pause. */
  onAction(action: Action): void {
    if ((action === 'select' || action === 'confirm' || action === 'fire') && !this.#paused) this.#fire();
  }

  onPointerMove(): void {}

  onPointerPress(): void {
    if (!this.#paused) this.#fire();
  }

  /** Fire at once, for a press. Held, the next shot waits a full gap. */
  #fire(): void {
    this.round.fire();
    this.#heldFire.pressed();
  }

  dispose(): void {
    this.round.dispose();
    this.#shipView.dispose();
    this.#bulletsView.dispose();
    this.#debris.dispose();
    this.#explosion.dispose();
    for (const view of this.#rockViews.values()) view.dispose();
    this.#rockViews.clear();
    this.#hideMessage();
    this.#removeSaucer();
    for (const shown of this.#points) shown.view.dispose();
    this.#points = [];
    for (const signal of [this.scoreChanged, this.levelChanged, this.livesChanged, this.shipLaunched, this.levelCleared, this.ended]) {
      signal.clear();
    }
    this.shipLost.clear();
  }
}
