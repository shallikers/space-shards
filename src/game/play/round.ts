import { bumpRocks } from './rockBumps';
import { Signal } from '../../core/signal';
import { SeededRandom } from '../../core/random';
import { Bullets, type BulletSettings } from './bullets';
import { Rock, type RockMaterial, type RockSettings, type RockShapeSettings } from './rock';
import { Saucer, type SaucerSettings } from './saucer';
import { Ship, type ShipControls, type ShipSettings } from './ship';
import type { PlayBounds } from './wrap';

/** The numbers for the round itself. Times are in seconds. */
export interface RoundSettings {
  readonly firstLevelRocks: number;
  /** For play-testing: every level starts with at least one rock of each material, if it has enough rocks. */
  readonly everyMaterial: boolean;
  /** One extra rock at the start of every this many levels. */
  readonly levelsPerExtraRock: number;
  readonly mostRocks: number;
  /** How fast rocks drift on the first level, as a share of their full speed. */
  readonly firstLevelPace: number;
  /** The level on which rocks reach full speed. The pace grows evenly until then. */
  readonly fullPaceLevel: number;
  readonly levelPauseSeconds: number;
  readonly launchSeconds: number;
  readonly arriveSeconds: number;
  /** How long the celebration lap takes, in seconds. */
  readonly lapSeconds: number;
  /** How big the lap is: the oval's size as a share of the play area. */
  readonly lapSize: number;
  /** How far round the screen the lap goes, in turns, including the spiral into the middle. */
  readonly lapTurns: number;
  /** How fast the ship crosses the play area's corner on its way in or out, in units per second. */
  readonly gateSpeed: number;
  readonly respawnSeconds: number;
  readonly safeDistance: number;
  readonly clearPush: number;
  /** A rock wholly out of sight for this long, in seconds, is steered back onto the screen. */
  readonly lostRockSeconds: number;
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
  readonly saucers: SaucerSettings;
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

/** A bullet striking a rock: where, which way the bullet was going, and whether the rock broke. */
export interface RockHit {
  readonly rock: Rock;
  readonly broken: boolean;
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
 * - lapping: the level is clear, and the ship flies a celebration lap round the screen while the
 *   new level's number shows and the frame's letters recede and come back, then comes to rest in the middle.
 * - celebrating: the same celebration with no ship in play, at the start of a game or when a crash
 *   cleared the last rock. A ship then flies in from the lives counter.
 * - exploding: the ship was destroyed, and the next one waits for a safe space.
 * - gameOver: GAME OVER shows. ended: the round is over.
 */
export type RoundState =
  | 'launching' | 'arriving' | 'playing' | 'lapping' | 'celebrating' | 'exploding' | 'gameOver' | 'ended';

/** The longest step the rules take at once, in seconds. Bullets move about half a unit in a step. */
const LONGEST_STEP = 1 / 60;

/** A ship's flight from the frame into the play area, as it crosses the corner. */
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
function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** An angle moved a share of the way to another, the short way round. */
function turnTowards(from: number, to: number, share: number): number {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share;
}

function progress(t: number, startSpeed: number, endSpeed: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return -2 * t3 + 3 * t2 + startSpeed * (t3 - 2 * t2 + t) + endSpeed * (t3 - t2);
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
 * drift in from beyond the edges. When a level is clear, the ship flies a
 * celebration lap round the screen and comes to rest in the middle, as the
 * next level's rocks drift in.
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
  /** Two rocks bumped into each other and bounced apart. Strength is how fast they were closing, in units per second. */
  readonly rocksBumped = new Signal<{ readonly a: Rock; readonly b: Rock; readonly strength: number }>();
  readonly shipFired = new Signal();
  /** A flying saucer came. */
  readonly saucerArrived = new Signal<Saucer>();
  /** The saucer was shot down, or rammed by the ship. */
  readonly saucerDestroyed = new Signal<Saucer>();
  /** The saucer left without being hit. */
  readonly saucerLeft = new Signal<Saucer>();
  readonly shipDestroyed = new Signal<ShipLoss>();
  /** A ship leaves the lives counter for the play area. The payload is how long that flight takes. */
  readonly shipLaunched = new Signal<ShipFlight>();
  /** A level was cleared. The payload is the new level's number. */
  readonly levelCleared = new Signal<number>();
  /** The last life is gone. GAME OVER shows until the round ends. */
  readonly gameOver = new Signal();
  /** The round is over, with its final score. */
  readonly ended = new Signal<number>();

  readonly ship: Ship;
  readonly bullets: Bullets;
  readonly rocks: Rock[] = [];
  /** The flying saucer on screen, if there is one. */
  saucer: Saucer | undefined;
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
  /** How long each rock has been wholly out of sight, in seconds. */
  readonly #lostFor = new Map<Rock, number>();
  /** Seconds of play before the next saucer comes. */
  #saucerWait: number;
  #flight = { fromX: 0, fromY: 0, fromAngle: 0 };

  constructor(seed: number, options: RoundOptions) {
    this.#options = options;
    this.#random = new SeededRandom(seed);
    this.ship = new Ship(options.ship, options.bounds);
    this.bullets = new Bullets(options.bullets, options.bounds);
    this.lives = options.startingLives;
    this.#saucerWait = this.#saucerGap();
  }

  /** Whether the ship is on screen: flying in, in play, or flying its celebration lap. */
  get shipVisible(): boolean {
    return this.state === 'arriving' || this.state === 'playing' || this.state === 'lapping';
  }

  /** Ships waiting in the lives counter. */
  get reserve(): number {
    const away = this.state === 'launching' || this.shipVisible;
    return this.lives - (away ? 1 : 0);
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

  /**
   * Move the round on. A long frame is split into short steps, so a fast
   * bullet cannot jump over a small rock when the frame rate is low.
   */
  update(seconds: number, controls: ShipControls): void {
    const steps = Math.max(1, Math.ceil(seconds / LONGEST_STEP));
    for (let i = 0; i < steps; i++) this.#step(seconds / steps, controls);
  }

  #step(seconds: number, controls: ShipControls): void {
    if (this.state === 'ended') return;
    if (this.state === 'playing') {
      this.ship.update(seconds, controls);
      this.invulnerableLeft = Math.max(0, this.invulnerableLeft - seconds);
    }
    this.bullets.update(seconds);
    for (const rock of this.rocks) rock.update(seconds);
    this.#findLostRocks(seconds);
    this.#flySaucer(seconds);
    if (this.state === 'exploding' || this.state === 'launching' || this.state === 'arriving') this.#clearTheMiddle(seconds);
    this.#rocksMeetRocks();
    this.#bulletsMeetRocks();
    this.#bulletsMeetSaucer();
    if (this.state === 'playing' && this.invulnerableLeft === 0) this.#shipMeetsRocks();
    if (this.state === 'playing' && this.invulnerableLeft === 0) this.#shipMeetsSaucer();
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
        // A short pause once the last rock goes, then the celebration lap.
        if (this.rocks.length > 0) this.#timer = 0;
        else if (this.#timer >= round.levelPauseSeconds) this.#beginLap();
        break;
      case 'lapping':
        this.#lap(Math.min(1, this.#timer / round.lapSeconds));
        if (this.#timer >= round.lapSeconds) {
          this.#enter('playing');
          this.invulnerableLeft = this.#options.invulnerableSeconds;
        }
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

  /** The level is clear: the next level begins with a celebration lap, as its rocks drift in. */
  #beginLap(): void {
    this.bullets.clear();
    const ship = this.ship;
    this.#flight = { fromX: ship.x, fromY: ship.y, fromAngle: ship.angle };
    ship.vx = 0;
    ship.vy = 0;
    this.#celebrate('lapping');
  }

  /** Where the ship is on its lap, for t from 0 to 1. */
  #lapPoint(t: number, turn: number): { x: number; y: number } {
    const { fromX, fromY, fromAngle } = this.#flight;
    const { halfWidth, halfHeight } = this.#options.bounds;
    const share = this.#options.round.lapSize;
    // The lap is an oval round the screen: rx and ry are its half-width and half-height.
    const rx = halfWidth * share;
    const ry = halfHeight * share;
    const start = Math.hypot(fromX / rx, fromY / ry);
    // A ship starting in the middle sets off the way it faces.
    const from = start > 0.01 ? Math.atan2(fromY / ry, fromX / rx) : fromAngle + Math.PI / 2;
    // Out to the oval over the first quarter, round it, then spiralling into the middle over the last 40%.
    const out = smooth(Math.min(1, t / 0.25));
    const inward = smooth(Math.max(0, (t - 0.6) / 0.4));
    const reach = (start + (1 - start) * out) * (1 - inward);
    const angle = from + turn * Math.PI * 2 * this.#options.round.lapTurns * smooth(t);
    return { x: rx * reach * Math.cos(angle), y: ry * reach * Math.sin(angle) };
  }

  /**
   * The celebration lap: the ship swings out round the screen, banking into
   * the turn, then spirals into the middle and turns to point up, ready to play.
   */
  #lap(t: number): void {
    const { fromX, fromY, fromAngle } = this.#flight;
    // Go round whichever way the ship already faces, so it turns as little as it can at the start.
    const facing = { x: -Math.sin(fromAngle), y: Math.cos(fromAngle) };
    const turn = facing.y * fromX - facing.x * fromY >= 0 ? 1 : -1;
    const here = this.#lapPoint(t, turn);
    const ahead = this.#lapPoint(Math.min(1, t + 0.01), turn);
    const behind = this.#lapPoint(Math.max(0, t - 0.01), turn);
    const heading = Math.atan2(-(ahead.x - behind.x), ahead.y - behind.y);
    const ship = this.ship;
    ship.x = here.x;
    ship.y = here.y;
    // From its own heading onto the path at the start, and round to point up at the end.
    const settle = smooth(Math.max(0, (t - 0.82) / 0.18));
    ship.angle = turnTowards(turnTowards(fromAngle, heading, smooth(Math.min(1, t / 0.12))), 0, settle);
    ship.turning = t > 0.1 && t < 0.85 ? turn * 0.7 : 0;
    ship.thrusting = t < 0.75;
  }

  #celebrate(state: 'celebrating' | 'lapping' = 'celebrating'): void {
    this.level += 1;
    this.#enter(state);
    this.levelChanged.emit(this.level);
    this.levelCleared.emit(this.level);
    this.#startLevel();
  }

  #startLevel(): void {
    const round = this.#options.round;
    const extra = Math.floor((this.level - 1) / Math.max(1, round.levelsPerExtraRock));
    const count = Math.min(round.firstLevelRocks + extra, round.mostRocks);
    for (const material of this.#levelMaterials(count)) this.#addRock(this.#newLargeRock(material));
    if (this.state === 'celebrating' && this.level === 1) this.#launch();
  }

  /**
   * A large rock just outside the play area, drifting in towards somewhere
   * near the middle, so it comes fully onto the screen. Rocks never start at
   * the top right corner, where the ship comes in.
   */
  /**
   * How common each material is on this level. A material is absent before
   * its first level, then its share grows to full over its growing levels.
   */
  levelShares(level: number): Record<RockMaterial, number> {
    const materials = this.#options.rocks.materials;
    const shares = { slate: 0, grey: 0, iron: 0 };
    for (const name of Object.keys(materials) as RockMaterial[]) {
      const { share, fromLevel, growLevels } = materials[name];
      const grown = Math.min(1, (level - fromLevel + 1) / Math.max(1, growLevels));
      shares[name] = level < fromLevel ? 0 : share * grown;
    }
    return shares;
  }

  /**
   * The materials for a level's rocks. A material arriving on this level
   * comes first, so the player always meets it. The rest are each picked by
   * how common they are on this level.
   */
  #levelMaterials(count: number): RockMaterial[] {
    const materials = this.#options.rocks.materials;
    const names = Object.keys(materials) as RockMaterial[];
    const shares = this.levelShares(this.level);
    const total = names.reduce((sum, name) => sum + shares[name], 0);
    const pick = (): RockMaterial => {
      let roll = this.#random.range(0, total);
      for (const name of names) {
        roll -= shares[name];
        if (roll < 0) return name;
      }
      return 'grey';
    };
    // For play-testing, one of each material first.
    const arriving = this.#options.round.everyMaterial ? names : names.filter((name) => materials[name].fromLevel === this.level);
    const first = arriving.slice(0, count);
    return [...first, ...Array.from({ length: count - first.length }, pick)];
  }

  /**
   * How fast rocks drift on a level, as a share of their full speed: gentle
   * on the first level, growing evenly to full by the full-pace level.
   */
  levelPace(level: number): number {
    const { firstLevelPace, fullPaceLevel } = this.#options.round;
    if (level >= fullPaceLevel) return 1;
    const grown = (level - 1) / Math.max(1, fullPaceLevel - 1);
    return firstLevelPace + (1 - firstLevelPace) * Math.max(0, grown);
  }

  /** The rocks' settings for this level: their drift speeds scaled by the level's pace. Their pieces inherit them. */
  #levelRockSettings(): RockSettings {
    const rocks = this.#options.rocks;
    const pace = this.levelPace(this.level);
    return pace === 1 ? rocks : { ...rocks, driftSpeed: rocks.driftSpeed.map((speed) => speed * pace) };
  }

  #newLargeRock(material: RockMaterial): Rock {
    const { bounds, shape } = this.#options;
    const rocks = this.#levelRockSettings();
    const random = this.#random;
    const radius = rocks.radius[0] ?? 2;
    let outside = radius * 1.8;
    let x = 0;
    let y = 0;
    // If every try fails, the last place tried is used. With at most eleven rocks, and the distance growing, that is very unlikely.
    for (let tries = 0; tries < 80; tries++) {
      // If the edges are crowded, start further out: the rock just takes a little longer to arrive.
      if (tries > 0 && tries % 20 === 0) outside += radius * 2;
      // A side, then a place along it, just beyond the edge.
      const side = random.int(0, 3);
      const along = random.range(-0.8, 0.8);
      x = side === 0 ? -bounds.halfWidth - outside : side === 1 ? bounds.halfWidth + outside : along * bounds.halfWidth;
      y = side === 2 ? -bounds.halfHeight - outside : side === 3 ? bounds.halfHeight + outside : along * bounds.halfHeight;
      // Away from where the ship comes in, and clear of the rocks already placed, so none start overlapped.
      const gate = this.gate;
      const clear = this.rocks.every((other) => Math.hypot(other.x - x, other.y - y) > other.reach + radius * 1.5);
      if (Math.hypot(x - gate.x, y - gate.y) > bounds.halfHeight && clear) break;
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
      this.rockHit.emit({ rock, broken, x: bullet.x, y: bullet.y, dx, dy });
      if (broken) this.#breakRock(rock, dx, dy);
    }
  }

  /** Rocks that meet bounce apart; see bumpRocks. Each bump is signalled, for its sound. */
  #rocksMeetRocks(): void {
    for (const bump of bumpRocks(this.rocks, this.#options.rocks.bounce)) this.rocksBumped.emit(bump);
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
    this.#loseShip();
  }

  /** The ship is destroyed: one life fewer, then the next ship, or GAME OVER. */
  #loseShip(): void {
    const ship = this.ship;
    this.shipDestroyed.emit({ x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy });
    this.lives -= 1;
    if (this.lives <= 0) {
      this.#enter('gameOver');
      this.gameOver.emit();
    } else {
      this.#enter('exploding');
    }
  }

  /** The wait before the next saucer, picked from the tuning range. */
  #saucerGap(): number {
    const { fewest, most } = this.#options.saucers.gapSeconds;
    return this.#random.range(fewest, most);
  }

  /**
   * Saucers visit from their first level on, one at a time, while the player
   * has the ship and rocks remain. The wait counts only during play. A saucer
   * leaves at once when the level is cleared or the game is over, so it never
   * flies over the celebration lap or GAME OVER.
   */
  #flySaucer(seconds: number): void {
    const settings = this.#options.saucers;
    const saucer = this.saucer;
    if (saucer) {
      saucer.update(seconds);
      if (this.state === 'gameOver' || this.state === 'ended' || this.rocks.length === 0) saucer.active = false;
      if (!saucer.active) {
        this.saucer = undefined;
        this.saucerLeft.emit(saucer);
      }
      return;
    }
    if (this.state !== 'playing' || this.level < settings.fromLevel || this.rocks.length === 0) return;
    this.#saucerWait -= seconds;
    if (this.#saucerWait > 0) return;
    this.#saucerWait = this.#saucerGap();
    this.saucer = new Saucer(settings, this.#options.bounds, this.#random);
    this.saucerArrived.emit(this.saucer);
  }

  #destroySaucer(saucer: Saucer): void {
    saucer.active = false;
    this.saucer = undefined;
    this.saucerDestroyed.emit(saucer);
  }

  #bulletsMeetSaucer(): void {
    const saucer = this.saucer;
    if (!saucer) return;
    const bullet = this.bullets.all.find((b) => b.active && saucer.touches(b.x, b.y));
    if (!bullet) return;
    bullet.active = false;
    this.#destroySaucer(saucer);
    this.#addScore(this.#options.saucers.score);
  }

  /**
   * The ship ramming the saucer destroys both, and the saucer still scores.
   * It counts as ramming only when the ship flies towards the saucer fast
   * enough: the saucer's own loops never knock the ship out. So the player
   * only loses a ship to it by choosing to.
   */
  #shipMeetsSaucer(): void {
    const saucer = this.saucer;
    if (!saucer) return;
    const ship = this.ship;
    const apart = Math.hypot(saucer.x - ship.x, saucer.y - ship.y);
    const towards = apart === 0 ? ship.speed : (ship.vx * (saucer.x - ship.x) + ship.vy * (saucer.y - ship.y)) / apart;
    if (towards < this.#options.saucers.ramSpeed) return;
    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);
    const hit = this.#options.ship.hitPoints.some(([x, y]) => saucer.touches(ship.x + x * cos - y * sin, ship.y + x * sin + y * cos));
    if (!hit) return;
    this.#destroySaucer(saucer);
    this.#addScore(this.#options.saucers.score);
    this.#loseShip();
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

  /**
   * A safety net, so a level can always be finished, behind the rule that
   * rocks drifting in always head for the screen (see Rock.update). A rock
   * whose position has gone wrong is removed, and a rock that has been wholly
   * out of sight for a while is steered back towards the middle.
   */
  #findLostRocks(seconds: number): void {
    const { halfWidth, halfHeight } = this.#options.bounds;
    for (const rock of [...this.rocks]) {
      if (![rock.x, rock.y, rock.vx, rock.vy].every(Number.isFinite)) {
        // Removed quietly: there is nowhere sensible to show dust.
        this.#lostFor.delete(rock);
        this.#removeRock(rock);
        continue;
      }
      const hidden = Math.abs(rock.x) - rock.radius >= halfWidth || Math.abs(rock.y) - rock.radius >= halfHeight;
      const lost = hidden ? (this.#lostFor.get(rock) ?? 0) + seconds : 0;
      this.#lostFor.set(rock, lost);
      if (lost < this.#options.round.lostRockSeconds) continue;
      // Towards somewhere near the middle, as a new level's rocks are aimed, at its drift speed or more.
      const aimX = this.#random.range(-0.5, 0.5) * halfWidth;
      const aimY = this.#random.range(-0.5, 0.5) * halfHeight;
      const distance = Math.hypot(aimX - rock.x, aimY - rock.y) || 1;
      const speed = Math.max(rock.speed, this.#levelRockSettings().driftSpeed[rock.size] ?? 0);
      rock.vx = ((aimX - rock.x) / distance) * speed;
      rock.vy = ((aimY - rock.y) / distance) * speed;
      rock.entering = true;
      this.#lostFor.set(rock, 0);
    }
    for (const rock of this.#lostFor.keys()) if (!this.rocks.includes(rock)) this.#lostFor.delete(rock);
  }

  /** Whether no rock is near the middle, where the ship arrives. */
  #middleIsClear(): boolean {
    const safe = this.#options.round.safeDistance;
    return this.rocks.every((rock) => rock.distanceTo(0, 0) >= safe + rock.hitRadius);
  }

  /** Disconnect everything listening to the round. */
  dispose(): void {
    for (const signal of [this.scoreChanged, this.reserveChanged, this.levelChanged, this.shipLaunched, this.levelCleared, this.ended]) {
      signal.clear();
    }
    this.rockAdded.clear();
    this.rockRemoved.clear();
    this.rockHit.clear();
    this.rockBurst.clear();
    this.rockCrumbled.clear();
    this.rocksBumped.clear();
    this.saucerArrived.clear();
    this.saucerDestroyed.clear();
    this.saucerLeft.clear();
    this.shipFired.clear();
    this.shipDestroyed.clear();
    this.gameOver.clear();
  }
}
