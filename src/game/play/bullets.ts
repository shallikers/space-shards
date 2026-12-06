import { isInside, type PlayBounds } from './wrap';

export interface BulletSettings {
  /** How fast a bullet flies, on top of the ship's own speed. */
  readonly speed: number;
  /** How long a bullet flies before it goes, in seconds. */
  readonly lifetime: number;
  /** The most bullets in flight at once. */
  readonly most: number;
}

/** One bullet. Bullets are reused: an inactive one is waiting to be fired again. */
export interface Bullet {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds since it was fired. */
  age: number;
}

/**
 * The bullets in flight: their rules, with no drawing.
 *
 * They are a fixed pool, as large as the most bullets allowed in flight, so
 * firing never creates new objects. A bullet flies straight, and goes once
 * its lifetime is up or it leaves the play area. Bullets do not wrap round.
 */
export class Bullets {
  /** Every bullet, active or not. Views draw the active ones. */
  readonly all: readonly Bullet[];
  readonly #settings: BulletSettings;
  readonly #bounds: PlayBounds;

  constructor(settings: BulletSettings, bounds: PlayBounds) {
    this.#settings = settings;
    this.#bounds = bounds;
    this.all = Array.from({ length: settings.most }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0 }));
  }

  get activeCount(): number {
    return this.all.filter((bullet) => bullet.active).length;
  }

  /**
   * Fire a bullet from a point, in a direction of length 1, adding the
   * shooter's own speed. Returns false, firing nothing, if the most bullets
   * allowed are already in flight.
   */
  fire(x: number, y: number, dx: number, dy: number, vx: number, vy: number): boolean {
    const bullet = this.all.find((b) => !b.active);
    if (!bullet) return false;
    bullet.active = true;
    bullet.x = x;
    bullet.y = y;
    bullet.vx = vx + dx * this.#settings.speed;
    bullet.vy = vy + dy * this.#settings.speed;
    bullet.age = 0;
    return true;
  }

  update(seconds: number): void {
    for (const bullet of this.all) {
      if (!bullet.active) continue;
      bullet.age += seconds;
      if (bullet.age >= this.#settings.lifetime) {
        bullet.active = false;
        continue;
      }
      bullet.x += bullet.vx * seconds;
      bullet.y += bullet.vy * seconds;
      if (!isInside(bullet.x, bullet.y, this.#bounds)) bullet.active = false;
    }
  }

  /** Take every bullet out of flight. */
  clear(): void {
    for (const bullet of this.all) bullet.active = false;
  }
}
