import { Signal } from '../../core/signal';
import { SeededRandom } from '../../core/random';
import { Bullets, type BulletSettings } from './bullets';
import { Rock, type RockMaterial, type RockSettings, type RockShapeSettings } from './rock';
import { Ship, type ShipControls, type ShipSettings } from './ship';
import type { PlayBounds } from './wrap';

/** The numbers for the round itself. Times are in seconds. */
export interface RoundSettings {
  readonly firstLevelRocks: number;
  /** For play-testing: every level starts with at least one rock of each material, if it has enough rocks. */
  readonly everyMaterial: boolean;
  readonly extraRocksPerLevel: number;
  readonly mostRocks: number;
  readonly levelPauseSeconds: number;
  readonly launchSeconds: number;
  readonly arriveSeconds: number;
  readonly departSeconds: number;
  readonly landSeconds: number;
  /** How fast the ship crosses the play area's corner on its way in or out, in units per second. */
  readonly gateSpeed: number;
  readonly respawnSeconds: number;
  readonly safeDistance: number;
  readonly clearPush: number;
  readonly extraLifeEvery: number;
  readonly gameOverSeconds: number;
}

/** Everything a round needs. The game passes in the values from the tuning file. */
export interface RoundOptions {
  /** The ship's settings, and the points round its outline that can hit a rock, in units, nose up. */
  readonly ship: ShipSettings & { readonly hitPoints: readonly (readonly [number, number])[] };
  readonly bullets: BulletSettings;
  readonly rocks: RockSettings;
  readonly shape: RockShapeSettings;
  readonly round: RoundSettings;
  /** How long the ship cannot be hurt after it arrives, in seconds. */
  readonly invulnerableSeconds: number;
  /** How long the level celebration lasts, in seconds: as long as the frame's letters take to recede and come back. */
  readonly celebrateSeconds: number;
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

/**
 * What the round is doing.
 * - launching: a ship is flying from the lives counter to the play area's edge (the frame draws this).
 * - arriving: the ship flies in from the edge to the middle.
 * - playing: the player has the ship.
 * - departing: the level is clear, and the ship flies out to the edge.
 * - landing: the ship flies from the edge back to the lives counter (the frame draws this).
 * - celebrating: the frame's letters recede and come back, while the new level's number shows.
 * - exploding: the ship was destroyed, and the next one waits for a safe space.
 * - gameOver: GAME OVER shows. ended: the round is over.
 */
export type RoundState =
  | 'launching' | 'arriving' | 'playing' | 'departing' | 'landing' | 'celebrating' | 'exploding' | 'gameOver' | 'ended';

/** Where ships enter and leave the play area: just past its top right corner, below the lives counter. */
/**
 * After the ship crosses the corner on its way out, it keeps going this long,
 * so the part still inside the play area leaves smoothly while the frame
 * draws the part outside.
 */
const HANDOVER_SECONDS = 0.25;

/** A ship's flight between the play area and the frame, as it crosses the corner. */
export interface ShipFlight {
  /** How long the frame's part of the flight takes. */
  readonly seconds: number;
  /** Where the ship crosses, in play-area units from the middle. */
  readonly x: number;
  readonly y: number;
  /** How fast it is going as it crosses, in units per second. */
  readonly vx: number;
  readonly vy: number;
}

/**
 * Progress along a path that starts and ends at given speeds, as a cubic
 * curve. t runs from 0 to 1; the speeds are in path lengths per t.
 */
function progress(t: number, startSpeed: number, endSpeed: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return -2 * t3 + 3 * t2 + startSpeed * (t3 - 2 * t2 + t) + endSpeed * (t3 - t2);
}

/** How fast progress() is changing at t. */
function progressRate(t: number, startSpeed: number, endSpeed: number): number {
  return -6 * t * t + 6 * t + startSpeed * (3 * t * t - 4 * t + 1) + endSpeed * (3 * t * t - 2 * t);
}

/**
 * One game, from the first level to game over: its rules, with no drawing.
 *
 * It owns the ship, the bullets and the rocks, and decides what happens when
 * they meet. It tells the drawing what happened through its signals, as a
 * Godot scene would. The same seed always plays out the same way for the
 * same controls, which is how the tests check it.
 *
 * Each ship flies in from the lives counter, through the top right corner,
 * and cannot be hurt for a few seconds once it arrives. Each level's rocks
 * drift in from beyond the edges. When a level is clear, the ship flies home
 * to the lives counter, the level is celebrated, and a ship flies back in.
 */
export class Round {
  readonly scoreChanged = new Signal<number>();
  /** How many ships wait in the lives counter, not counting one in flight or in play. */
  readonly reserveChanged = new Signal<number>();
  readonly levelChanged = new Signal<number>();
  readonly rockAdded = new Signal<Rock>();
  readonly rockRemoved = new Signal<Rock>();
  /** A bullet hit a rock, whether or not the rock broke. */
  readonly rockHit = new Signal<RockHit>();
  /** A small rock burst into debris. */
  readonly rockBurst = new Signal<Rock>();
  /** A rock broke, and some of its pieces were too small to keep and crumbled to dust: see rock.crumbs. */
  readonly rockCrumbled = new Signal<Rock>();
  readonly shipFired = new Signal();
  readonly shipDestroyed = new Signal<ShipLoss>();
  /** A ship leaves the lives counter for the play area. The payload is how long that flight takes. */
  readonly shipLaunched = new Signal<ShipFlight>();
  /** The ship leaves the play area for the lives counter. The payload is how long that flight takes. */
  readonly shipLanding = new Signal<ShipFlight>();
  /** A level was cleared. The payload is the new level's number. */
  readonly levelCleared = new Signal<number>();
  /** The last life is gone. GAME OVER shows until the round ends. */
  readonly gameOver = new Signal();
  /** The round is over, with its final score. */
  readonly ended = new Signal<number>();

  readonly ship: Ship;
  readonly bullets: Bullets;
  readonly rocks: Rock[] = [];
  score = 0;
  /** Ships left, including one in flight or in play. */
  lives: number;
  level = 1;
  state: RoundState = 'launching';
  /** Seconds left before the ship can be hurt. */
  invulnerableLeft = 0;

  readonly #options: RoundOptions;
  readonly #random: SeededRandom;
  #timer = 0;
  #flight = { fromX: 0, fromY: 0, fromAngle: 0 };

  constructor(seed: number, options: RoundOptions) {
    this.#options = options;
    this.#random = new SeededRandom(seed);
    this.ship = new Ship(options.ship, options.bounds);
    this.bullets = new Bullets(options.bullets, options.bounds);
    this.lives = options.startingLives;
  }

  /** Whether the ship is on screen: flying in, in play, or flying out. */
  get shipVisible(): boolean {
    return this.state === 'arriving' || this.state === 'playing' || this.state === 'departing';
  }

  /** Ships waiting in the lives counter. */
  get reserve(): number {
    const away = this.state === 'launching' || this.shipVisible;
    return this.lives - (away ? 1 : 0);
  }

  /** Whether to draw the ship. It stays drawn for a moment after it crosses the corner on its way out. */
  get shipShown(): boolean {
    return this.shipVisible || (this.state === 'landing' && this.#timer < HANDOVER_SECONDS);
  }

  /** The play area's top right corner, where ships come and go. */
  get gate(): { x: number; y: number } {
    const { halfWidth, halfHeight } = this.#options.bounds;
    return { x: halfWidth, y: halfHeight };
  }

  /** Start the first level. Call once, after connecting to the signals. */
  start(): void {
    this.scoreChanged.emit(this.score);
    this.levelChanged.emit(this.level);
    this.state = 'celebrating';
    this.reserveChanged.emit(this.reserve);
    this.#startLevel();
  }

  /** Fire a bullet from the ship's nose, if the player has the ship and a bullet is free. */
  fire(): void {
    if (this.state !== 'playing') return;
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
    if (this.state === 'playing') {
      this.ship.update(seconds, controls);
      this.invulnerableLeft = Math.max(0, this.invulnerableLeft - seconds);
    }
    this.bullets.update(seconds);
    for (const rock of this.rocks) rock.update(seconds);
    if (this.state === 'exploding' || this.state === 'launching' || this.state === 'arriving') this.#clearTheMiddle(seconds);
    this.#bulletsMeetRocks();
    if (this.state === 'playing' && this.invulnerableLeft === 0) this.#shipMeetsRocks();
    this.#advance(seconds);
  }

  #advance(seconds: number): void {
    const round = this.#options.round;
    this.#timer += seconds;
    switch (this.state) {
      case 'launching':
        if (this.#timer >= round.launchSeconds) this.#beginArriving();
        break;
      case 'arriving':
        this.#flyIn(Math.min(1, this.#timer / round.arriveSeconds));
        if (this.#timer >= round.arriveSeconds) {
          this.#enter('playing');
          this.invulnerableLeft = this.#options.invulnerableSeconds;
        }
        break;
      case 'playing':
        // A short pause once the last rock goes, then the ship flies home.
        if (this.rocks.length > 0) this.#timer = 0;
        else if (this.#timer >= round.levelPauseSeconds) this.#beginDeparting();
        break;
      case 'departing':
        this.#flyOut(Math.min(1, this.#timer / round.departSeconds));
        if (this.#timer >= round.departSeconds) this.#beginLanding();
        break;
      case 'landing':
        // The ship carries on out past the corner while the frame takes over.
        this.ship.x += this.ship.vx * seconds;
        this.ship.y += this.ship.vy * seconds;
        if (this.#timer >= round.landSeconds) this.#celebrate();
        break;
      case 'celebrating':
        if (this.#timer >= this.#options.celebrateSeconds) this.#launch();
        break;
      case 'exploding':
        if (this.#timer >= round.respawnSeconds && this.#middleIsClear()) {
          // If the crash cleared the last rock, celebrate the level; otherwise send the next ship.
          if (this.rocks.length === 0) this.#celebrate();
          else this.#launch();
        }
        break;
      case 'gameOver':
        if (this.#timer >= round.gameOverSeconds) this.quit();
        break;
      case 'ended':
        break;
    }
  }

  #enter(state: RoundState): void {
    this.state = state;
    this.#timer = 0;
  }

  #launch(): void {
    this.#enter('launching');
    // The ship crosses the corner heading for the middle, at the gate speed.
    const gate = this.gate;
    const speed = this.#options.round.gateSpeed / Math.hypot(gate.x, gate.y);
    this.shipLaunched.emit({ seconds: this.#options.round.launchSeconds, x: gate.x, y: gate.y, vx: -gate.x * speed, vy: -gate.y * speed });
  }

  #beginArriving(): void {
    this.#enter('arriving');
    this.ship.reset();
    const gate = this.gate;
    this.#flight = { fromX: gate.x, fromY: gate.y, fromAngle: Math.atan2(gate.x, -gate.y) };
    this.#flyIn(0);
  }

  /**
   * The ship's place on its flight in from the corner to the middle. It
   * crosses the corner nose first at the gate speed, speeds up, then slows to
   * a stop in the middle, turning to point up as it does.
   */
  #flyIn(t: number): void {
    const { fromX, fromY, fromAngle } = this.#flight;
    const startSpeed = this.#gateSpeedAlong(Math.hypot(fromX, fromY), this.#options.round.arriveSeconds);
    const along = progress(t, startSpeed, 0);
    this.ship.x = fromX * (1 - along);
    this.ship.y = fromY * (1 - along);
    const turn = Math.max(0, (t - 0.55) / 0.45);
    this.ship.angle = fromAngle * (1 - turn * turn * (3 - 2 * turn));
    // The engines burn while the ship speeds up, and go out as it slows.
    this.ship.thrusting = 6 - 12 * t + startSpeed * (6 * t - 4) > 0;
  }

  /** The gate speed in path lengths per unit of t, for a path of this length flown in this many seconds. */
  #gateSpeedAlong(length: number, seconds: number): number {
    // Above 3 the curve would overshoot and come back, so cap it.
    return length > 0 ? Math.min(3, (this.#options.round.gateSpeed * seconds) / length) : 0;
  }

  #beginDeparting(): void {
    this.#enter('departing');
    this.bullets.clear();
    const ship = this.ship;
    this.#flight = { fromX: ship.x, fromY: ship.y, fromAngle: ship.angle };
    ship.vx = 0;
    ship.vy = 0;
    ship.thrusting = true;
  }

  /** The ship's place on its flight out to the corner: it turns to face it, then speeds up to cross it at the gate speed. */
  #flyOut(t: number): void {
    const { fromX, fromY, fromAngle } = this.#flight;
    const gate = this.gate;
    const heading = Math.atan2(-(gate.x - fromX), gate.y - fromY);
    // Turn the short way round to face the gate in the first third of the flight.
    const turn = Math.min(1, t / 0.33);
    const difference = Math.atan2(Math.sin(heading - fromAngle), Math.cos(heading - fromAngle));
    this.ship.angle = fromAngle + difference * turn * turn * (3 - 2 * turn);
    const endSpeed = this.#gateSpeedAlong(Math.hypot(gate.x - fromX, gate.y - fromY), this.#options.round.departSeconds);
    const along = progress(t, 0, endSpeed);
    this.ship.x = fromX + (gate.x - fromX) * along;
    this.ship.y = fromY + (gate.y - fromY) * along;
    this.ship.turning = 0;
    // The engines burn all the way out.
    this.ship.thrusting = true;
  }

  /** The ship crosses the corner: the frame takes over and flies it home. */
  #beginLanding(): void {
    const round = this.#options.round;
    const { fromX, fromY } = this.#flight;
    const gate = this.gate;
    const length = Math.hypot(gate.x - fromX, gate.y - fromY);
    const rate = progressRate(1, 0, this.#gateSpeedAlong(length, round.departSeconds)) / round.departSeconds;
    const ship = this.ship;
    ship.x = gate.x;
    ship.y = gate.y;
    ship.vx = (gate.x - fromX) * rate;
    ship.vy = (gate.y - fromY) * rate;
    this.#enter('landing');
    this.shipLanding.emit({ seconds: round.landSeconds, x: gate.x, y: gate.y, vx: ship.vx, vy: ship.vy });
  }

  #celebrate(): void {
    this.level += 1;
    this.#enter('celebrating');
    this.levelChanged.emit(this.level);
    this.levelCleared.emit(this.level);
    this.#startLevel();
  }

  #startLevel(): void {
    const round = this.#options.round;
    const count = Math.min(round.firstLevelRocks + (this.level - 1) * round.extraRocksPerLevel, round.mostRocks);
    for (const material of this.#levelMaterials(count)) this.#addRock(this.#newLargeRock(material));
    if (this.state === 'celebrating' && this.level === 1) this.#launch();
  }

  /**
   * A large rock just outside the play area, drifting in towards somewhere
   * near the middle, so it comes fully onto the screen. Rocks never start at
   * the top right corner, where the ship comes in.
   */
  /** The materials for a level's rocks, each picked by how common it is. */
  #levelMaterials(count: number): RockMaterial[] {
    const materials = this.#options.rocks.materials;
    const names = Object.keys(materials) as RockMaterial[];
    const total = names.reduce((sum, name) => sum + materials[name].share, 0);
    const pick = (): RockMaterial => {
      let roll = this.#random.range(0, total);
      for (const name of names) {
        roll -= materials[name].share;
        if (roll < 0) return name;
      }
      return names[names.length - 1] ?? 'grey';
    };
    // For play-testing, one of each material first, then the rest picked as usual.
    const each = this.#options.round.everyMaterial && count >= names.length ? names : [];
    return [...each, ...Array.from({ length: count - each.length }, pick)];
  }

  #newLargeRock(material: RockMaterial): Rock {
    const { bounds, rocks, shape } = this.#options;
    const random = this.#random;
    const radius = rocks.radius[0] ?? 2;
    const outside = radius * 1.8;
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 20; tries++) {
      // A side, then a place along it, just beyond the edge.
      const side = random.int(0, 3);
      const along = random.range(-0.8, 0.8);
      x = side === 0 ? -bounds.halfWidth - outside : side === 1 ? bounds.halfWidth + outside : along * bounds.halfWidth;
      y = side === 2 ? -bounds.halfHeight - outside : side === 3 ? bounds.halfHeight + outside : along * bounds.halfHeight;
      const gate = this.gate;
      if (Math.hypot(x - gate.x, y - gate.y) > bounds.halfHeight) break;
    }
    // Aim at a point near the middle.
    const aimX = random.range(-0.5, 0.5) * bounds.halfWidth;
    const aimY = random.range(-0.5, 0.5) * bounds.halfHeight;
    const distance = Math.hypot(aimX - x, aimY - y) || 1;
    const speed = rocks.driftSpeed[0] ?? 1;
    const rock = new Rock(random.int(1, 0x7fffffff), 0, rocks, shape, bounds, {
      x,
      y,
      vx: ((aimX - x) / distance) * speed,
      vy: ((aimY - y) / distance) * speed,
    }, material);
    rock.entering = true;
    return rock;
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
    if (rock.crumbs.length > 0) this.rockCrumbled.emit(rock);
    for (const piece of pieces) this.#addRock(piece);
    this.#addScore(rock.score);
  }

  #addScore(points: number): void {
    const every = this.#options.round.extraLifeEvery;
    const before = Math.floor(this.score / every);
    this.score += points;
    this.scoreChanged.emit(this.score);
    const gained = Math.floor(this.score / every) - before;
    if (gained > 0 && this.state !== 'gameOver') {
      this.lives += gained;
      this.reserveChanged.emit(this.reserve);
    }
  }

  #bulletsMeetRocks(): void {
    for (const bullet of this.bullets.all) {
      if (!bullet.active) continue;
      // The first rock the bullet is inside takes the hit, counting the shortest way round the edges.
      const rock = this.rocks.find((r) => r.touches(bullet.x, bullet.y));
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
    // Any point round the ship's outline touching a rock's outline is a crash.
    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);
    const points = this.#options.ship.hitPoints.map(([x, y]) => [ship.x + x * cos - y * sin, ship.y + x * sin + y * cos] as const);
    const rock = this.rocks.find((r) => points.some(([x, y]) => r.touches(x, y)));
    if (!rock) return;
    // The rock breaks as the ship strikes it, as in the classic game, and still scores.
    const offset = rock.offsetTo(ship.x, ship.y);
    const distance = Math.hypot(offset.x, offset.y) || 1;
    this.#breakRock(rock, -offset.x / distance, -offset.y / distance);
    this.shipDestroyed.emit({ x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy });
    this.lives -= 1;
    if (this.lives <= 0) {
      this.#enter('gameOver');
      this.gameOver.emit();
    } else {
      this.#enter('exploding');
    }
  }

  /** Push rocks near the middle away, so the next ship has a safe space to arrive in. */
  #clearTheMiddle(seconds: number): void {
    const { safeDistance, clearPush } = this.#options.round;
    for (const rock of this.rocks) {
      if (rock.entering) continue;
      const distance = Math.hypot(rock.x, rock.y);
      if (distance >= safeDistance + rock.hitRadius + 1.5) continue;
      const away = distance > 0.01 ? { x: rock.x / distance, y: rock.y / distance } : { x: 1, y: 0 };
      rock.vx += away.x * clearPush * seconds;
      rock.vy += away.y * clearPush * seconds;
    }
  }

  /** Whether no rock is near the middle, where the ship arrives. */
  #middleIsClear(): boolean {
    const safe = this.#options.round.safeDistance;
    return this.rocks.every((rock) => rock.distanceTo(0, 0) >= safe + rock.hitRadius);
  }

  /** Disconnect everything listening to the round. */
  dispose(): void {
    for (const signal of [this.scoreChanged, this.reserveChanged, this.levelChanged, this.shipLaunched, this.shipLanding, this.levelCleared, this.ended]) {
      signal.clear();
    }
    this.rockAdded.clear();
    this.rockRemoved.clear();
    this.rockHit.clear();
    this.rockBurst.clear();
    this.rockCrumbled.clear();
    this.shipFired.clear();
    this.shipDestroyed.clear();
    this.gameOver.clear();
  }
}
