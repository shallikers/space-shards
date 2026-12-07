import type { Rock } from './rock';

/** Two rocks that bumped, and how hard: how fast they were closing, in units per second. */
export interface RockBump {
  readonly a: Rock;
  readonly b: Rock;
  readonly strength: number;
}

/**
 * Rocks that bump into each other bounce apart, as snooker balls do, with
 * heavier rocks pushed less. A rock's weight goes with its volume. Bounce is
 * how much of their closing speed they keep: 1 for all of it, 0 for none.
 *
 * Shared by the game and the home screen, so rocks behave the same in both.
 * Rocks still drifting in bump too: one knocked away turns back by itself,
 * so a level's rocks still all arrive. Returns the bumps, for sounds.
 */
export function bumpRocks(rocks: readonly Rock[], bounce: number): RockBump[] {
  const bumps: RockBump[] = [];
  for (let i = 0; i < rocks.length; i++) {
    const a = rocks[i];
    if (!a) continue;
    for (let j = i + 1; j < rocks.length; j++) {
      const b = rocks[j];
      if (!b) continue;
      // A rock drifting in sits outside the wrapped play area, so measure straight across, not round the edges.
      const offset = a.entering || b.entering ? { x: b.x - a.x, y: b.y - a.y } : a.offsetTo(b.x, b.y);
      const distance = Math.hypot(offset.x, offset.y);
      if (distance === 0 || distance > a.reach + b.reach) continue;
      const nx = offset.x / distance;
      const ny = offset.y / distance;
      if (distance >= a.outlineReach(nx, ny) + b.outlineReach(-nx, -ny)) continue;
      // Only rocks moving together bounce. Rocks already moving apart, such as fresh pieces, are left alone.
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      const massA = a.radius ** 3;
      const massB = b.radius ** 3;
      const push = ((1 + bounce) * closing) / (massA + massB);
      a.vx -= push * massB * nx;
      a.vy -= push * massB * ny;
      b.vx += push * massA * nx;
      b.vy += push * massA * ny;
      bumps.push({ a, b, strength: closing });
    }
  }
  return bumps;
}
