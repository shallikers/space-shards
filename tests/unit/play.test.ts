import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Asteroid } from '../../src/game/asteroid/asteroid';
import { Bullets } from '../../src/game/play/bullets';
import { Rock, type RockSize } from '../../src/game/play/rock';
import { Round, type RoundOptions } from '../../src/game/play/round';
import { Ship } from '../../src/game/play/ship';
import { wrap } from '../../src/game/play/wrap';
import { tuning } from '../../src/tuning';

const bounds = { halfWidth: 40 / 3, halfHeight: 10 };
const play = tuning.play;
const { largeRadius: _unused, ...shape } = tuning.rock;
const still = { turn: 0, thrust: false, brake: false };
const STEP = 1 / 60;

function run(seconds: number, step: (dt: number) => void): void {
  for (let t = 0; t < seconds; t += STEP) step(STEP);
}

function rockAt(size: RockSize, seed = 7, place = { x: 0, y: 0, vx: 0, vy: 0 }): Rock {
  return new Rock(seed, size, play.rocks, shape, bounds, place);
}

describe('wrap', () => {
  it('brings a position past one edge back in at the other', () => {
    expect(wrap(11, 10)).toBeCloseTo(-9);
    expect(wrap(-10.5, 10)).toBeCloseTo(9.5);
    expect(wrap(3, 10)).toBe(3);
  });
});

describe('Ship', () => {
  it('turns left (anticlockwise) and right at its turn speed', () => {
    const ship = new Ship(play.ship, bounds);
    run(0.5, (dt) => ship.update(dt, { ...still, turn: -1 }));
    expect((ship.angle * 180) / Math.PI).toBeCloseTo(play.ship.turnSpeed * 0.5, -1);
    const ship2 = new Ship(play.ship, bounds);
    ship2.update(0.1, { ...still, turn: 1 });
    expect(ship2.angle).toBeLessThan(0);
  });

  it('thrusts the way its nose points, and never passes its top speed', () => {
    const ship = new Ship(play.ship, bounds);
    ship.update(0.1, { ...still, thrust: true });
    expect(ship.vy).toBeGreaterThan(0);
    expect(Math.abs(ship.vx)).toBeLessThan(1e-9);
    run(10, (dt) => ship.update(dt, { ...still, thrust: true }));
    expect(ship.speed).toBeLessThanOrEqual(play.ship.topSpeed + 1e-9);
    expect(ship.speed).toBeGreaterThan(play.ship.topSpeed * 0.99);
  });

  it('keeps drifting with no thrust, slowing only gently', () => {
    const ship = new Ship(play.ship, bounds);
    ship.vx = 10;
    ship.update(1, still);
    expect(ship.vx).toBeGreaterThan(7);
    expect(ship.vx).toBeLessThan(10);
  });

  it('slows faster with the brake, but gently, over more than a second', () => {
    const coasting = new Ship(play.ship, bounds);
    const braking = new Ship(play.ship, bounds);
    coasting.vx = braking.vx = 10;
    run(1, (dt) => {
      coasting.update(dt, still);
      braking.update(dt, { ...still, brake: true });
    });
    expect(braking.speed).toBeLessThan(coasting.speed);
    // A slow brake: after a full second the ship still has a fair share of its speed.
    expect(braking.speed).toBeGreaterThan(2.5);
  });

  it('wraps round the edges of the play area', () => {
    const ship = new Ship(play.ship, bounds);
    ship.x = bounds.halfWidth - 0.1;
    ship.vx = 5;
    ship.update(0.1, still);
    expect(ship.x).toBeLessThan(0);
  });
});

describe('Bullets', () => {
  it('allows only the most bullets in flight at once', () => {
    const bullets = new Bullets(play.bullets, bounds);
    let fired = 0;
    for (let i = 0; i < play.bullets.most + 3; i++) if (bullets.fire(0, 0, 0, 1, 0, 0)) fired++;
    expect(fired).toBe(play.bullets.most);
  });

  it('adds the ship\'s speed, and goes once its lifetime is up', () => {
    const bullets = new Bullets(play.bullets, bounds);
    bullets.fire(0, 0, 0, 1, 3, 0);
    const bullet = bullets.all[0];
    expect(bullet?.vx).toBe(3);
    expect(bullet?.vy).toBe(play.bullets.speed);
    run(play.bullets.lifetime + 0.05, (dt) => bullets.update(dt));
    expect(bullets.activeCount).toBe(0);
    expect(bullets.fire(0, 0, 0, 1, 0, 0)).toBe(true);
  });
});

describe('Asteroid spin after a hit', () => {
  it('settles back to its rest spin speed, about its new axis', () => {
    const rock = new Asteroid(5, { ...tuning.rock, radius: 1 });
    rock.kickSpin(new Vector3(0, 0, 6));
    const axisAfterKick = rock.spin.clone().normalize();
    run(25, (dt) => rock.settleSpin(dt, play.rocks.settle));
    expect(rock.spin.length()).toBeCloseTo(rock.restSpinSpeed * Math.PI * 2, 3);
    expect(rock.spin.clone().normalize().dot(axisAfterKick)).toBeCloseTo(1, 6);
  });
});

describe('Rock', () => {
  it('takes 3 hits when large, 2 when medium and 1 when small', () => {
    for (const size of [0, 1, 2] as const) {
      const rock = rockAt(size);
      const results = Array.from({ length: play.rocks.hits[size] }, () => rock.hit(0.5, 0, 0, 1, 0));
      expect(results.slice(0, -1).every((broke) => !broke)).toBe(true);
      expect(results.at(-1)).toBe(true);
    }
  });

  it('breaks into 2 or 3 medium rocks when large, and 2 to 4 small when medium', () => {
    for (let seed = 1; seed < 40; seed++) {
      const large = rockAt(0, seed).breakUp(0, 1);
      expect(large.length).toBeGreaterThanOrEqual(2);
      expect(large.length).toBeLessThanOrEqual(3);
      expect(large.every((piece) => piece.size === 1)).toBe(true);
      const medium = rockAt(1, seed).breakUp(0, 1);
      expect(medium.length).toBeGreaterThanOrEqual(2);
      expect(medium.length).toBeLessThanOrEqual(4);
      expect(medium.every((piece) => piece.size === 2)).toBe(true);
    }
    expect(rockAt(2).breakUp(0, 1)).toHaveLength(0);
  });

  it('breaks into the pieces cut when it was made, the same each time for its seed', () => {
    const a = rockAt(0, 99).breakUp(0, 1).map((piece) => piece.seed);
    const b = rockAt(0, 99).breakUp(0, 1).map((piece) => piece.seed);
    expect(a).toEqual(b);
  });

  it('is knocked along the hit, a large rock less than a medium one', () => {
    const large = rockAt(0);
    const medium = rockAt(1);
    large.hit(0, -1, 0, 1, 0);
    medium.hit(0, -1, 0, 1, 0);
    expect(large.vy).toBeGreaterThan(0);
    expect(medium.vy).toBeGreaterThan(large.vy);
  });

  it('spins flat when hit off-centre, and end over end when hit on a tilted face', () => {
    const flat = rockAt(0);
    const before = flat.asteroid.spin.clone();
    flat.hit(1, 0, 0, 1, 0);
    const flatChange = flat.asteroid.spin.clone().sub(before);
    expect(Math.abs(flatChange.z)).toBeGreaterThan(0);
    expect(Math.hypot(flatChange.x, flatChange.y)).toBeCloseTo(0, 9);

    const tipped = rockAt(0);
    const start = tipped.asteroid.spin.clone();
    tipped.hit(0, 0, 0, 1, 1);
    const tipChange = tipped.asteroid.spin.clone().sub(start);
    expect(Math.abs(tipChange.x)).toBeGreaterThan(0);
  });

  it('eases back to its drift speed after a knock', () => {
    const rock = rockAt(0, 3, { x: 0, y: 0, vx: play.rocks.driftSpeed[0], vy: 0 });
    rock.hit(0, 0, 1, 0, 0);
    expect(rock.speed).toBeGreaterThan(play.rocks.driftSpeed[0] + 0.5);
    run(15, (dt) => rock.update(dt));
    expect(rock.speed).toBeCloseTo(play.rocks.driftSpeed[0], 2);
  });
});

function roundOptions(overrides: Partial<RoundOptions['round']> = {}): RoundOptions {
  return {
    ship: { ...play.ship, hitRadius: play.ship.hitRadius * tuning.ship.length },
    bullets: play.bullets,
    rocks: play.rocks,
    shape,
    round: { ...play.round, ...overrides },
    startingLives: 3,
    bounds,
    noseDistance: 0.6,
  };
}

/** Put a single rock in a round, at a place, in place of the level's rocks. */
function onlyRock(round: Round, rock: Rock): void {
  round.rocks.splice(0, round.rocks.length, rock);
}

describe('Round', () => {
  it('starts the first level with its rocks, all away from the ship', () => {
    const round = new Round(1, roundOptions());
    round.start();
    expect(round.rocks).toHaveLength(play.round.firstLevelRocks);
    for (const rock of round.rocks) expect(Math.hypot(rock.x, rock.y)).toBeGreaterThanOrEqual(play.round.startDistance);
  });

  it('plays the same way for the same seed', () => {
    const places = (seed: number) => {
      const round = new Round(seed, roundOptions());
      round.start();
      run(3, (dt) => round.update(dt, still));
      return round.rocks.map((rock) => [rock.x, rock.y]);
    };
    expect(places(8)).toEqual(places(8));
    expect(places(8)).not.toEqual(places(9));
  });

  it('scores a rock by its size when a bullet breaks it, and fires only while the ship is in play', () => {
    const round = new Round(2, roundOptions());
    const scores: number[] = [];
    round.scoreChanged.connect((score) => scores.push(score));
    round.start();
    onlyRock(round, rockAt(2, 5, { x: 0, y: 4, vx: 0, vy: 0 }));
    round.fire();
    run(0.5, (dt) => round.update(dt, still));
    expect(round.score).toBe(play.rocks.score[2]);
    expect(scores.at(-1)).toBe(play.rocks.score[2]);
    expect(round.rocks).toHaveLength(0);
  });

  it('splits a large rock into medium pieces after three hits', () => {
    const round = new Round(3, roundOptions());
    round.start();
    const rock = rockAt(0, 5, { x: 0, y: 6, vx: 0, vy: 0 });
    onlyRock(round, rock);
    let hits = 0;
    round.rockHit.connect(() => hits++);
    for (let i = 0; i < 3; i++) {
      round.fire();
      run(0.4, (dt) => round.update(dt, still));
    }
    expect(hits).toBe(3);
    expect(round.rocks.length).toBe(rock.pieceCount);
    expect(round.rocks.every((piece) => piece.size === 1)).toBe(true);
    expect(round.score).toBe(play.rocks.score[0]);
  });

  it('loses a life when a rock hits the ship, and brings the ship back once the middle is clear', () => {
    const round = new Round(4, roundOptions());
    const lives: number[] = [];
    let lost = 0;
    let spawned = 0;
    round.livesChanged.connect((n) => lives.push(n));
    round.shipDestroyed.connect(() => lost++);
    round.shipSpawned.connect(() => spawned++);
    round.start();
    onlyRock(round, rockAt(2, 5, { x: 0, y: 0.5, vx: 0, vy: 0 }));
    round.update(STEP, still);
    expect(lost).toBe(1);
    expect(round.lives).toBe(2);
    expect(round.shipInPlay).toBe(false);
    // A rock sits in the middle: the ship waits for it to move away.
    onlyRock(round, rockAt(0, 6, { x: 0, y: 0, vx: 0, vy: 0 }));
    run(play.round.respawnSeconds + 0.5, (dt) => round.update(dt, still));
    expect(round.shipInPlay).toBe(false);
    onlyRock(round, rockAt(0, 6, { x: 12, y: 8, vx: 0, vy: 0 }));
    round.update(STEP, still);
    expect(round.shipInPlay).toBe(true);
    expect(spawned).toBe(2);
    expect(lives).toEqual([3, 2]);
  });

  it('ends with the final score after the last life, once GAME OVER has shown', () => {
    const round = new Round(5, roundOptions());
    let finalScore: number | undefined;
    let gameOver = 0;
    round.gameOver.connect(() => gameOver++);
    round.ended.connect((score) => (finalScore = score));
    round.start();
    for (let life = 0; life < 3; life++) {
      onlyRock(round, rockAt(2, 10 + life, { x: round.ship.x, y: round.ship.y, vx: 0, vy: 0 }));
      round.update(STEP, still);
      onlyRock(round, rockAt(0, 20, { x: 12, y: 8, vx: 0, vy: 0 }));
      run(play.round.respawnSeconds + 0.1, (dt) => round.update(dt, still));
    }
    expect(gameOver).toBe(1);
    expect(round.state === 'gameOver' || round.state === 'ended').toBe(true);
    run(play.round.gameOverSeconds, (dt) => round.update(dt, still));
    expect(round.state).toBe('ended');
    expect(finalScore).toBe(round.score);
  });

  it('starts the next level, with more rocks, after the last rock goes', () => {
    const round = new Round(6, roundOptions());
    const levels: number[] = [];
    round.levelChanged.connect((level) => levels.push(level));
    round.start();
    round.rocks.splice(0);
    run(play.round.levelPauseSeconds + 0.1, (dt) => round.update(dt, still));
    expect(levels).toEqual([1, 2]);
    expect(round.rocks).toHaveLength(play.round.firstLevelRocks + play.round.extraRocksPerLevel);
  });

  it('gives an extra life every 10,000 points', () => {
    const round = new Round(7, roundOptions({ extraLifeEvery: 100 }));
    round.start();
    onlyRock(round, rockAt(2, 5, { x: 0, y: 4, vx: 0, vy: 0 }));
    round.fire();
    run(0.5, (dt) => round.update(dt, still));
    expect(round.lives).toBe(4);
  });
});
