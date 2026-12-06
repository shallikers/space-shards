import { Signal } from '../../core/signal';
import { SeededRandom } from '../../core/random';
import { Bullets, type BulletSettings } from './bullets';
import { Rock, type RockSettings, type RockShapeSettings } from './rock';
import { Ship, type ShipControls, type ShipSettings } from './ship';
import type { PlayBounds } from './wrap';

/** The numbers for the round itself. */
export interface RoundSettings {
  readonly firstLevelRocks: number;
  readonly extraRocksPerLevel: number;
  readonly mostRocks: number;
  readonly startDistance: number;
  readonly levelPauseSeconds: number;
  readonly respawnSeconds: number;
  readonly safeDistance: number;
  readonly extraLifeEvery: number;
  readonly gameOverSeconds: number;
}

/** Everything a round needs. The game passes in the values from the tuning file. */
export interface RoundOptions {
  readonly ship: ShipSettings & { readonly hitRadius: number };
  readonly bullets: BulletSettings;
  readonly rocks: RockSettings;
  readonly shape: RockShapeSettings;
  readonly round: RoundSettings;
  readonly startingLives: number;
  readonly bounds: PlayBounds;
  /** How far ahead of the ship's centre its bullets start: at its nose. */
  readonly noseDistance: number;
}

/** A bullet striking a rock: where, and which way the bullet was going. */
export interface RockHit {
  readonly rock: Rock;
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
}

/** Where the ship was, and how it was moving, when it was destroyed. */
export interface ShipLoss {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

/** What the round is doing. */
export type RoundState = 'playing' | 'waitingToRespawn' | 'gameOver' | 'ended';

/**
 * One game, from the first level to game over: its rules, with no drawing.
 *
 * It owns the ship, the bullets and the rocks, and decides what happens when
 * they meet. It tells the drawing what happened through its signals, as a
 * Godot scene would. The same seed always plays out the same way for the
 * same controls, which is how the tests check it.
 */
export class Round {
  readonly scoreChanged = new Signal<number>();
  readonly livesChanged = new Signal<number>();
  readonly levelChanged = new Signal<number>();
  readonly rockAdded = new Signal<Rock>();
  readonly rockRemoved = new Signal<Rock>();
  /** A bullet hit a rock, whether or not the rock broke. */
  readonly rockHit = new Signal<RockHit>();
  /** A small rock burst into debris. */
  readonly rockBurst = new Signal<Rock>();
  readonly shipFired = new Signal();
  readonly shipDestroyed = new Signal<ShipLoss>();
  readonly shipSpawned = new Signal();
  /** The last life is gone. GAME OVER shows until the round ends. */
  readonly gameOver = new Signal();
  /** The round is over, with its final score. */
  readonly ended = new Signal<number>();

  readonly ship: Ship;
  readonly bullets: Bullets;
  readonly rocks: Rock[] = [];
  score = 0;
  lives: number;
  level = 1;
  state: RoundState = 'playing';
  /** Whether the ship is in play. It is away between being destroyed and coming back. */
  shipInPlay = true;

  readonly #options: RoundOptions;
  readonly #random: SeededRandom;
  #timer = 0;
  #levelPause = 0;

  constructor(seed: number, options: RoundOptions) {
    this.#options = options;
    this.#random = new SeededRandom(seed);
    this.ship = new Ship(options.ship, options.bounds);
    this.bullets = new Bullets(options.bullets, options.bounds);
    this.lives = options.startingLives;
  }

  /** Start the first level. Call once, after connecting to the signals. */
  start(): void {
    this.scoreChanged.emit(this.score);
    this.livesChanged.emit(this.lives);
    this.levelChanged.emit(this.level);
    this.ship.reset();
    this.shipSpawned.emit();
    this.#startLevel();
  }

  /** Fire a bullet from the ship's nose, if the ship is in play and a bullet is free. */
  fire(): void {
    if (!this.shipInPlay || this.state === 'gameOver' || this.state === 'ended') return;
    const ship = this.ship;
    const { x, y } = ship.direction;
    const nose = this.#options.noseDistance;
    if (this.bullets.fire(ship.x + x * nose, ship.y + y * nose, x, y, ship.vx, ship.vy)) this.shipFired.emit();
  }

  /** End the round now, for example when the player quits. */
  quit(): void {
    if (this.state === 'ended') return;
    this.state = 'ended';
    this.ended.emit(this.score);
  }

  update(seconds: number, controls: ShipControls): void {
    if (this.state === 'ended') return;
    if (this.shipInPlay) this.ship.update(seconds, controls);
    this.bullets.update(seconds);
    for (const rock of this.rocks) rock.update(seconds);
    this.#bulletsMeetRocks();
    if (this.shipInPlay) this.#shipMeetsRocks();
    this.#advance(seconds);
  }

  #advance(seconds: number): void {
    const round = this.#options.round;
    if (this.state === 'waitingToRespawn') {
      this.#timer -= seconds;
      if (this.#timer <= 0 && this.#centreIsSafe()) {
        this.state = 'playing';
        this.ship.reset();
        this.shipInPlay = true;
        this.shipSpawned.emit();
      }
    } else if (this.state === 'gameOver') {
      this.#timer -= seconds;
      if (this.#timer <= 0) this.quit();
      return;
    }
    // A short pause once the last rock goes, then the next level.
    if (this.rocks.length === 0) {
      this.#levelPause += seconds;
      if (this.#levelPause >= round.levelPauseSeconds) {
        this.level += 1;
        this.levelChanged.emit(this.level);
        this.#startLevel();
      }
    }
  }

  #startLevel(): void {
    const round = this.#options.round;
    this.#levelPause = 0;
    const count = Math.min(round.firstLevelRocks + (this.level - 1) * round.extraRocksPerLevel, round.mostRocks);
    for (let i = 0; i < count; i++) this.#addRock(this.#newLargeRock());
  }

  /** A large rock at a random place on the edge of the play area, away from the ship, drifting a random way. */
  #newLargeRock(): Rock {
    const { bounds, rocks, shape, round } = this.#options;
    const random = this.#random;
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 50; tries++) {
      // A point on the edge: pick a side, then a place along it.
      const across = random.next() < 0.5;
      x = across ? random.range(-bounds.halfWidth, bounds.halfWidth) : (random.next() < 0.5 ? -1 : 1) * bounds.halfWidth;
      y = across ? (random.next() < 0.5 ? -1 : 1) * bounds.halfHeight : random.range(-bounds.halfHeight, bounds.halfHeight);
      if (Math.hypot(x - this.ship.x, y - this.ship.y) >= round.startDistance) break;
    }
    const angle = random.range(0, Math.PI * 2);
    const speed = rocks.driftSpeed[0] ?? 1;
    return new Rock(random.int(1, 0x7fffffff), 0, rocks, shape, bounds, {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
    });
  }

  #addRock(rock: Rock): void {
    this.rocks.push(rock);
    this.rockAdded.emit(rock);
  }

  #removeRock(rock: Rock): void {
    const index = this.rocks.indexOf(rock);
    if (index >= 0) this.rocks.splice(index, 1);
    this.rockRemoved.emit(rock);
  }

  /** Break a rock: score it, then split it into its pieces, or burst it if it is small. */
  #breakRock(rock: Rock, dx: number, dy: number): void {
    this.#removeRock(rock);
    const pieces = rock.breakUp(dx, dy);
    if (pieces.length === 0) this.rockBurst.emit(rock);
    for (const piece of pieces) this.#addRock(piece);
    this.#addScore(this.#options.rocks.score[rock.size] ?? 0);
  }

  #addScore(points: number): void {
    const every = this.#options.round.extraLifeEvery;
    const before = Math.floor(this.score / every);
    this.score += points;
    this.scoreChanged.emit(this.score);
    const gained = Math.floor(this.score / every) - before;
    if (gained > 0 && this.state !== 'gameOver') {
      this.lives += gained;
      this.livesChanged.emit(this.lives);
    }
  }

  #bulletsMeetRocks(): void {
    for (const bullet of this.bullets.all) {
      if (!bullet.active) continue;
      // Every rock is checked against the bullet's position; the first one it is inside takes the hit.
      const rock = this.rocks.find((r) => Math.hypot(bullet.x - r.x, bullet.y - r.y) < r.hitRadius);
      if (!rock) continue;
      bullet.active = false;
      const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
      const dx = bullet.vx / speed;
      const dy = bullet.vy / speed;
      const tilt = this.#random.range(-1, 1);
      const broken = rock.hit(bullet.x, bullet.y, dx, dy, tilt);
      this.rockHit.emit({ rock, x: bullet.x, y: bullet.y, dx, dy });
      if (broken) this.#breakRock(rock, dx, dy);
    }
  }

  #shipMeetsRocks(): void {
    const ship = this.ship;
    const reach = this.#options.ship.hitRadius;
    const rock = this.rocks.find((r) => Math.hypot(ship.x - r.x, ship.y - r.y) < r.hitRadius + reach);
    if (!rock) return;
    // The rock breaks as the ship strikes it, as in the classic game, and still scores.
    const distance = Math.hypot(rock.x - ship.x, rock.y - ship.y) || 1;
    this.#breakRock(rock, (rock.x - ship.x) / distance, (rock.y - ship.y) / distance);
    this.shipInPlay = false;
    this.shipDestroyed.emit({ x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy });
    this.lives -= 1;
    this.livesChanged.emit(this.lives);
    const round = this.#options.round;
    if (this.lives <= 0) {
      this.state = 'gameOver';
      this.#timer = round.gameOverSeconds;
      this.gameOver.emit();
    } else {
      this.state = 'waitingToRespawn';
      this.#timer = round.respawnSeconds;
    }
  }

  /** Whether no rock is near the middle, where the ship comes back. */
  #centreIsSafe(): boolean {
    const safe = this.#options.round.safeDistance;
    return this.rocks.every((rock) => Math.hypot(rock.x, rock.y) >= safe + rock.hitRadius);
  }

  /** Disconnect everything listening to the round. */
  dispose(): void {
    for (const signal of [this.scoreChanged, this.livesChanged, this.levelChanged]) signal.clear();
    this.rockAdded.clear();
    this.rockRemoved.clear();
    this.rockHit.clear();
    this.rockBurst.clear();
    this.shipFired.clear();
    this.shipDestroyed.clear();
    this.shipSpawned.clear();
    this.gameOver.clear();
    this.ended.clear();
  }
}
