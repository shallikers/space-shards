import type { SeededRandom } from '../../core/random';
import type { PlayBounds } from './wrap';

/** The numbers for flying saucers, from the tuning file. Distances are in play-area units, times in seconds. */
export interface SaucerSettings {
  /** The first level saucers visit. */
  readonly fromLevel: number;
  /** The wait before each saucer comes, picked between these, while the player has the ship. */
  readonly gapSeconds: { readonly fewest: number; readonly most: number };
  /** Points for shooting one down. */
  readonly score: number;
  /** Its size for hitting things: a circle of this radius. */
  readonly radius: number;
  /** How big the circles it flies are: their radius. */
  readonly loopRadius: number;
  /** How long each circle takes. */
  readonly loopSeconds: number;
  /** How fast it drifts across the screen as it circles, in units per second. Below loop speed, so its path makes loops. */
  readonly driftSpeed: number;
  /** How fast it spins about its middle, in turns per second. */
  readonly spinSpeed: number;
  /** How far above or below the middle its path may run, as a share of half the play area's height. */
  readonly pathHeight: number;
  /**
   * How it steers clear of the ship. It slides the line it drifts along up or
   * down, never changing its circles, so it flies the same way throughout.
   */
  readonly dodge: {
    /** How far ahead it looks, in seconds. */
    readonly lookSeconds: number;
    /** It dodges when its path would come closer than this to the ship, in units, middle to middle. */
    readonly clearance: number;
    /** How fast it slides its line, in units per second, at most. */
    readonly speed: number;
    /** How quickly it changes that speed, in units per second, every second: this keeps its path smooth. */
    readonly easing: number;
    /** How fast it drifts back to its own line once clear, in units per second. */
    readonly returnSpeed: number;
  };
}

/** Where the ship is and how it is moving, for the saucer to steer clear of. */
export interface SaucerThreat {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

/** How many points along its path it checks when it looks ahead. */
const LOOK_STEPS = 12;

/**
 * A flying saucer: its rules, with no drawing.
 *
 * It comes in from beyond the left or right edge and flies smooth circles as
 * it drifts across the screen, spinning as it goes. If nobody shoots it, it
 * leaves past the other edge. It does not wrap round, and it passes over the
 * rocks. Shooting it is worth a lot of points.
 *
 * Its path is a circle whose centre drifts in a straight line, so the loops
 * are smooth all the way.
 *
 * It steers clear of the ship if it can. It looks ahead, and if its path
 * would come near where the ship is heading, it slides the line it drifts
 * along up or down, easing into and out of the slide. Its circles never
 * change, so it always flies the same way. A ship flying straight at it
 * can still catch it.
 */
export class Saucer {
  x = 0;
  y = 0;
  /** Its spin about its middle, in radians. */
  spin = 0;
  /** How long it has been flying. */
  age = 0;
  /** False once it has been shot down or has left. */
  active = true;

  readonly #settings: SaucerSettings;
  readonly #bounds: PlayBounds;
  /** Its path: where the circle's centre starts, which way it drifts (1 is right), the height it drifts along, and which way it circles. */
  readonly #startX: number;
  readonly #direction: 1 | -1;
  readonly #height: number;
  readonly #turn: 1 | -1;
  readonly #phase: number;
  /** How far its drift line has slid from where it started, and how fast it is sliding. */
  #shift = 0;
  #shiftSpeed = 0;

  constructor(settings: SaucerSettings, bounds: PlayBounds, random: SeededRandom) {
    this.#settings = settings;
    this.#bounds = bounds;
    this.#direction = random.next() < 0.5 ? 1 : -1;
    this.#turn = random.next() < 0.5 ? 1 : -1;
    this.#height = random.range(-settings.pathHeight, settings.pathHeight) * bounds.halfHeight;
    // Start far enough out that the whole circle is off screen.
    const outside = bounds.halfWidth + settings.loopRadius + settings.radius;
    this.#startX = -this.#direction * outside;
    // Start on the side of the circle nearest the screen, heading in.
    this.#phase = this.#direction === 1 ? 0 : Math.PI;
    this.#place();
  }

  /** How fast it moves round its circles, in units per second. */
  get loopSpeed(): number {
    return (Math.PI * 2 * this.#settings.loopRadius) / this.#settings.loopSeconds;
  }

  /** Which way it is heading across the screen: 1 to the right, -1 to the left. */
  get direction(): 1 | -1 {
    return this.#direction;
  }

  /** How far it has slid its line to dodge the ship. For tests. */
  get shift(): number {
    return this.#shift;
  }

  /** Fly on. Given the ship, it steers clear of it if it can. */
  update(seconds: number, threat?: SaucerThreat): void {
    if (!this.active) return;
    const { easing } = this.#settings.dodge;
    const wanted = this.#slowForEdge(this.#wantedShiftSpeed(threat));
    const change = Math.max(-easing * seconds, Math.min(easing * seconds, wanted - this.#shiftSpeed));
    this.#shiftSpeed += change;
    this.#shift = this.#keepLine(this.#shift + this.#shiftSpeed * seconds);
    this.age += seconds;
    this.spin += seconds * this.#settings.spinSpeed * Math.PI * 2;
    this.#place();
    // Gone once the whole circle is past the far edge.
    const centre = this.#centreX();
    const outside = this.#bounds.halfWidth + this.#settings.loopRadius + this.#settings.radius;
    if (centre * this.#direction > outside) this.active = false;
  }

  /** Whether a point is inside the saucer. */
  touches(x: number, y: number): boolean {
    return this.active && Math.hypot(x - this.x, y - this.y) < this.#settings.radius;
  }

  #centreX(age = this.age): number {
    return this.#startX + this.#direction * this.#settings.driftSpeed * age;
  }

  /** The farthest its line may slide, so its circles stay on screen. */
  #keepLine(shift: number): number {
    const most = Math.max(0, this.#bounds.halfHeight - this.#settings.loopRadius);
    return Math.max(-most, Math.min(most, this.#height + shift)) - this.#height;
  }

  /** A slide speed, slowed as the line nears the edge it may not pass, so it eases to a stop there rather than jolting. */
  #slowForEdge(wanted: number): number {
    const most = Math.max(0, this.#bounds.halfHeight - this.#settings.loopRadius);
    const line = this.#height + this.#shift;
    const room = wanted > 0 ? most - line : most + line;
    const fastest = Math.sqrt(2 * this.#settings.dodge.easing * Math.max(0, room));
    return Math.max(-fastest, Math.min(fastest, wanted));
  }

  /**
   * How fast it wants to slide its line. With no ship near its path, it drifts
   * back to its own line. If drifting back would bring it near the ship, it
   * holds its line. If that is not clear either, it slides whichever way keeps
   * it farthest from the ship.
   */
  #wantedShiftSpeed(threat: SaucerThreat | undefined): number {
    const { speed, clearance, returnSpeed } = this.#settings.dodge;
    const back = Math.max(-returnSpeed, Math.min(returnSpeed, -this.#shift));
    if (!threat) return back;
    if (this.#nearest(threat, back) >= clearance) return back;
    const hold = this.#nearest(threat, 0);
    if (hold >= clearance) return 0;
    const up = this.#nearest(threat, speed);
    const down = this.#nearest(threat, -speed);
    if (hold >= up && hold >= down) return 0;
    return up >= down ? speed : -speed;
  }

  /** How close it would come to the ship over the next moment, sliding its line at this speed while the ship flies straight on. */
  #nearest(threat: SaucerThreat, shiftSpeed: number): number {
    const { lookSeconds } = this.#settings.dodge;
    let nearest = Infinity;
    for (let step = 0; step <= LOOK_STEPS; step++) {
      const ahead = (step / LOOK_STEPS) * lookSeconds;
      const at = this.#positionAt(this.age + ahead, this.#keepLine(this.#shift + shiftSpeed * ahead));
      nearest = Math.min(nearest, Math.hypot(at.x - (threat.x + threat.vx * ahead), at.y - (threat.y + threat.vy * ahead)));
    }
    return nearest;
  }

  #positionAt(age: number, shift: number): { x: number; y: number } {
    const { loopRadius, loopSeconds } = this.#settings;
    const angle = this.#phase + this.#turn * (age / loopSeconds) * Math.PI * 2;
    return { x: this.#centreX(age) + loopRadius * Math.cos(angle), y: this.#height + shift + loopRadius * Math.sin(angle) };
  }

  #place(): void {
    const at = this.#positionAt(this.age, this.#shift);
    this.x = at.x;
    this.y = at.y;
  }
}
