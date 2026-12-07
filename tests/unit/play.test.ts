import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Asteroid } from '../../src/game/asteroid/asteroid';
import { Bullets } from '../../src/game/play/bullets';
import { Rock, type RockMaterial, type RockSize } from '../../src/game/play/rock';
import { Round, type RoundOptions, type ShipFlight } from '../../src/game/play/round';
import { Saucer } from '../../src/game/play/saucer';
import { SAUCER_ABOVE_ROCKS } from '../../src/game/play/saucerView';
import { MENU_ROCKS_BEHIND } from '../../src/game/asteroid/menuRocks';
import { PAUSE_MENU_IN_FRONT } from '../../src/shell/shell';
import { Morse } from '../../src/game/play/morse';
import { SeededRandom } from '../../src/core/random';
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

function rockAt(size: RockSize, seed = 7, place = { x: 0, y: 0, vx: 0, vy: 0 }, material: RockMaterial = 'grey'): Rock {
  return new Rock(seed, size, play.rocks, shape, bounds, place, material);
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

  it('goes when it leaves the play area, instead of wrapping round', () => {
    const bullets = new Bullets(play.bullets, bounds);
    bullets.fire(bounds.halfWidth - 0.2, 0, 1, 0, 0, 0);
    bullets.update(0.05);
    expect(bullets.activeCount).toBe(0);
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

describe('Rock wrapping', () => {
  it('wraps exactly at the edge, so its far side shows straight away', () => {
    const rock = rockAt(0, 3, { x: bounds.halfWidth - 0.05, y: 0, vx: 2, vy: 0 });
    rock.update(0.1);
    expect(rock.x).toBeLessThan(-bounds.halfWidth + 0.5);
  });

  it('counts a point just past one edge as close to a rock just inside the other', () => {
    const rock = rockAt(2, 3, { x: bounds.halfWidth - 0.2, y: 0, vx: 0, vy: 0 });
    expect(rock.distanceTo(-bounds.halfWidth + 0.2, 0)).toBeCloseTo(0.4, 6);
  });

  it('drifts in from outside without wrapping, and wraps once fully inside', () => {
    const rock = rockAt(0, 3, { x: -bounds.halfWidth - 4, y: 0, vx: 4, vy: 0 });
    rock.entering = true;
    rock.update(0.5);
    expect(rock.x).toBeLessThan(-bounds.halfWidth);
    run(3, (dt) => rock.update(dt));
    expect(rock.entering).toBe(false);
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
  it('breaks into pieces about the next size down, crumbling the rest to dust', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const large = rockAt(0, seed);
      const pieces = large.breakUp(0, 1);
      expect(large.crumbs.length).toBeGreaterThan(0);
      for (const piece of pieces) {
        expect(piece.radius).toBeGreaterThan(play.rocks.radius[2] * 0.8);
        expect(piece.radius).toBeLessThan(play.rocks.radius[2] * 1.2);
        for (const small of piece.breakUp(1, 0)) {
          expect(small.radius).toBeGreaterThan(play.rocks.radius[3] * 0.75);
          expect(small.radius).toBeLessThan(play.rocks.radius[3] * 1.25);
        }
      }
    }
  });

  it('makes slate brittle, iron hard: hits, how they break, and points', () => {
    const hits = (material: RockMaterial, size: RockSize): number => rockAt(size, 7, undefined, material).hitsNeeded;
    expect([hits('slate', 0), hits('slate', 3)]).toEqual([2, 1]);
    expect([hits('grey', 0), hits('grey', 2), hits('grey', 3)]).toEqual([3, 2, 1]);
    expect([hits('iron', 0), hits('iron', 1), hits('iron', 2), hits('iron', 3)]).toEqual([4, 3, 3, 2]);
    expect(rockAt(0, 7, undefined, 'iron').score).toBe(play.rocks.score[0] * 2);
    expect(rockAt(0, 7, undefined, 'slate').score).toBe(play.rocks.score[0] / 2);
    for (let seed = 1; seed <= 10; seed++) {
      // Slate shatters straight into small pieces.
      const slate = rockAt(0, seed, undefined, 'slate').breakUp(0, 1);
      expect(slate.length).toBeGreaterThanOrEqual(4);
      expect(slate.every((piece) => piece.size === 3 && piece.material === 'slate')).toBe(true);
      // Iron splits in two, through every size.
      let iron = [rockAt(0, seed, undefined, 'iron')];
      for (const size of [1, 2, 3]) {
        iron = iron.flatMap((rock) => rock.breakUp(0, 1));
        expect(iron.every((piece) => piece.size === size && piece.material === 'iron')).toBe(true);
      }
      expect(iron[0]?.breakUp(0, 1)).toHaveLength(0);
    }
  });

  it('takes 3 hits when large, 2 when medium and 1 when small', () => {
    for (const size of [0, 2, 3] as const) {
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
      expect(large.every((piece) => piece.size === 2)).toBe(true);
      const medium = rockAt(2, seed).breakUp(0, 1);
      expect(medium.length).toBeGreaterThanOrEqual(2);
      expect(medium.length).toBeLessThanOrEqual(4);
      expect(medium.every((piece) => piece.size === 3)).toBe(true);
    }
    expect(rockAt(3).breakUp(0, 1)).toHaveLength(0);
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
    expect(rock.speed).toBeGreaterThan(play.rocks.driftSpeed[0] + 0.2);
    run(15, (dt) => rock.update(dt));
    expect(rock.speed).toBeCloseTo(play.rocks.driftSpeed[0], 2);
  });
});

function roundOptions(overrides: Partial<RoundOptions['round']> = {}): RoundOptions {
  return {
    ship: { ...play.ship, hitPoints: play.ship.hitPoints.map(([x, y]): [number, number] => [x * tuning.ship.length, y * tuning.ship.length]) },
    bullets: play.bullets,
    rocks: play.rocks,
    shape,
    saucers: play.saucers,
    round: { ...play.round, ...overrides },
    invulnerableSeconds: play.invulnerable.seconds,
    celebrateSeconds: 2.2,
    startingLives: 3,
    bounds,
    noseDistance: 0.6,
  };
}

/** Put a single rock in a round, at a place, in place of the level's rocks. */
function onlyRock(round: Round, rock: Rock): void {
  round.rocks.splice(0, round.rocks.length, rock);
}

/** Start a round and run it until the first ship has flown in and the player has it. */
function startPlaying(seed: number, overrides: Partial<RoundOptions['round']> = {}): Round {
  const round = new Round(seed, roundOptions(overrides));
  round.start();
  run(play.round.launchSeconds + play.round.arriveSeconds + 0.05, (dt) => round.update(dt, still));
  return round;
}

describe('Round', () => {
  it('starts with a ship leaving the lives counter, and rocks drifting in from beyond the edges', () => {
    const round = new Round(1, roundOptions());
    const launches: number[] = [];
    const reserves: number[] = [];
    round.shipLaunched.connect((flight) => launches.push(flight.seconds));
    round.reserveChanged.connect((n) => reserves.push(n));
    round.start();
    expect(launches).toEqual([play.round.launchSeconds]);
    expect(reserves).toEqual([3]);
    expect(round.reserve).toBe(2);
    expect(round.rocks).toHaveLength(play.round.firstLevelRocks);
    for (const rock of round.rocks) {
      expect(rock.entering).toBe(true);
      expect(Math.abs(rock.x) > bounds.halfWidth || Math.abs(rock.y) > bounds.halfHeight).toBe(true);
    }
  });

  it('flies the ship in from the top right corner to the middle, then gives the player it, safe for a few seconds', () => {
    const round = new Round(1, roundOptions());
    round.start();
    run(play.round.launchSeconds + 0.05, (dt) => round.update(dt, still));
    expect(round.state).toBe('arriving');
    expect(round.ship.x).toBeGreaterThan(bounds.halfWidth * 0.8);
    expect(round.ship.y).toBeGreaterThan(bounds.halfHeight * 0.8);
    run(play.round.arriveSeconds, (dt) => round.update(dt, still));
    expect(round.state).toBe('playing');
    expect(Math.hypot(round.ship.x, round.ship.y)).toBeLessThan(0.05);
    expect(round.ship.angle).toBeCloseTo(0, 6);
    expect(round.invulnerableLeft).toBeGreaterThan(play.invulnerable.seconds - 0.1);
  });

  it('cannot lose the ship while it is safe, and can once that time is up', () => {
    const round = startPlaying(4);
    let lost = 0;
    round.shipDestroyed.connect(() => lost++);
    onlyRock(round, rockAt(0, 6, { x: 0, y: 0, vx: 0, vy: 0 }));
    round.update(STEP, still);
    expect(lost).toBe(0);
    run(play.invulnerable.seconds, (dt) => {
      onlyRock(round, rockAt(0, 6, { x: round.ship.x, y: round.ship.y, vx: 0, vy: 0 }));
      round.update(dt, still);
    });
    expect(lost).toBe(1);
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

  it('brings in harder materials as the levels go up, and fewer extra rocks per level', () => {
    const round = new Round(9, roundOptions());
    const { slate, iron } = play.rocks.materials;
    expect(round.levelShares(1)).toEqual({ slate: 0, grey: play.rocks.materials.grey.share, iron: 0 });
    expect(round.levelShares(slate.fromLevel).slate).toBeGreaterThan(0);
    expect(round.levelShares(slate.fromLevel).slate).toBeLessThan(slate.share);
    expect(round.levelShares(iron.fromLevel - 1).iron).toBe(0);
    expect(round.levelShares(iron.fromLevel + iron.growLevels + 3).iron).toBe(iron.share);
    // Level 1 is all grey.
    round.start();
    expect(round.rocks.every((rock) => rock.material === 'grey')).toBe(true);
    expect(round.rocks).toHaveLength(play.round.firstLevelRocks);
  });

  it('starts each level with the number of rocks in the design table', () => {
    // docs/design.md section 7: three rocks, one more every two levels, up to eleven.
    const table = [3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 11];
    table.forEach((rocks, i) => {
      const round = new Round(5, roundOptions());
      round.level = i + 1;
      round.start();
      expect(round.rocks, `level ${i + 1}`).toHaveLength(rocks);
    });
  });

  it('starts gently: rocks drift slower on the first levels, and their pieces keep that pace', () => {
    const round = new Round(5, roundOptions());
    expect(round.levelPace(1)).toBeCloseTo(play.round.firstLevelPace);
    expect(round.levelPace(2)).toBeGreaterThan(round.levelPace(1));
    expect(round.levelPace(play.round.fullPaceLevel)).toBe(1);
    expect(round.levelPace(play.round.fullPaceLevel + 5)).toBe(1);
    // A level 1 rock drifts at the gentle pace, and so do its pieces.
    round.start();
    const rock = round.rocks[0]!;
    const full = play.rocks.driftSpeed[0]!;
    expect(rock.speed).toBeCloseTo(full * play.round.firstLevelPace);
    // Break it in the middle, once it is fully on screen, so its pieces settle to their drift speed.
    rock.entering = false;
    rock.x = 0;
    rock.y = 0;
    const pieces = rock.breakUp(1, 0);
    for (const piece of pieces) {
      for (let i = 0; i < 600; i++) piece.update(1 / 60);
      expect(piece.speed).toBeCloseTo((play.rocks.driftSpeed[piece.size] ?? 1) * play.round.firstLevelPace, 1);
    }
  });

  it('has no slate before slate arrives, nor iron before iron', () => {
    const round = new Round(9, roundOptions());
    const { slate, iron } = play.rocks.materials;
    for (let level = 1; level < slate.fromLevel; level++) expect(round.levelShares(level).slate).toBe(0);
    for (let level = 1; level < iron.fromLevel; level++) expect(round.levelShares(level).iron).toBe(0);
  });

  it('puts at least one rock of a new material in the level it arrives on', () => {
    for (const material of ['slate', 'iron'] as const) {
      const round = new Round(3, roundOptions());
      // Start the round on the level the material arrives on.
      round.level = play.rocks.materials[material].fromLevel;
      round.start();
      expect(round.rocks.some((rock) => rock.material === material)).toBe(true);
    }
  });

  it('starts each level with a rock of each material while play-testing', () => {
    const round = new Round(9, roundOptions({ everyMaterial: true }));
    round.start();
    expect(new Set(round.rocks.map((rock) => rock.material))).toEqual(new Set(['slate', 'grey', 'iron']));
  });

  it('scores a rock by its size when a bullet breaks it, and fires only while the player has the ship', () => {
    const waiting = new Round(2, roundOptions());
    waiting.start();
    waiting.fire();
    expect(waiting.bullets.activeCount).toBe(0);

    const round = startPlaying(2);
    const scores: number[] = [];
    round.scoreChanged.connect((score) => scores.push(score));
    onlyRock(round, rockAt(3, 5, { x: 0, y: 4, vx: 0, vy: 0 }));
    round.fire();
    run(0.5, (dt) => round.update(dt, still));
    expect(round.score).toBe(play.rocks.score[3]);
    expect(scores.at(-1)).toBe(play.rocks.score[3]);
    expect(round.rocks).toHaveLength(0);
  });

  it('splits a large rock into medium pieces after three hits', () => {
    const round = startPlaying(3);
    const rock = rockAt(0, 5, { x: 0, y: 6, vx: 0, vy: 0 });
    onlyRock(round, rock);
    const broken: boolean[] = [];
    round.rockHit.connect((hit) => broken.push(hit.broken));
    for (let i = 0; i < 3; i++) {
      round.fire();
      run(0.4, (dt) => round.update(dt, still));
    }
    // Only the third hit breaks it: the sound uses this to rumble louder.
    expect(broken).toEqual([false, false, true]);
    expect(round.rocks.length).toBe(rock.pieceCount);
    expect(round.rocks.every((piece) => piece.size === 2)).toBe(true);
    expect(round.score).toBe(play.rocks.score[0]);
  });

  it('crashes when any part of the ship touches a rock as drawn, such as the nose, and not before', () => {
    for (const [share, crashes] of [[0.9, true], [1.1, false]] as const) {
      const round = startPlaying(4);
      round.invulnerableLeft = 0;
      const rock = rockAt(1, 5);
      // How far the rock's outline reaches straight down, as it faces now.
      let reach = 0;
      while (rock.touches(0, -reach - 0.01)) reach += 0.01;
      const nose = 0.55 * tuning.ship.length;
      rock.x = round.ship.x;
      rock.y = round.ship.y + nose + reach * share;
      rock.vx = 0;
      rock.vy = 0;
      onlyRock(round, rock);
      let lost = 0;
      round.shipDestroyed.connect(() => lost++);
      round.update(1 / 600, still);
      expect(lost).toBe(crashes ? 1 : 0);
    }
  });

  it('after a crash, pushes rocks away from the middle and sends the next ship once it is clear', () => {
    const round = startPlaying(4);
    run(play.invulnerable.seconds + 0.1, (dt) => round.update(dt, still));
    let launches = 0;
    round.shipLaunched.connect(() => launches++);
    onlyRock(round, rockAt(2, 5, { x: 0, y: 0.5, vx: 0, vy: 0 }));
    round.rocks.push(rockAt(0, 6, { x: 2, y: 0, vx: -1, vy: 0 }));
    round.update(STEP, still);
    expect(round.state).toBe('exploding');
    expect(round.lives).toBe(2);
    expect(round.reserve).toBe(2);
    const pushed = round.rocks.find((rock) => rock.size === 0);
    run(play.round.respawnSeconds + 3, (dt) => round.update(dt, still));
    expect(pushed && Math.hypot(pushed.x, pushed.y)).toBeGreaterThan(play.round.safeDistance);
    expect(launches).toBe(1);
    expect(round.reserve).toBe(1);
  });

  it('ends with the final score after the last life, once GAME OVER has shown', () => {
    const round = startPlaying(5, { respawnSeconds: 0.1 });
    let finalScore: number | undefined;
    let gameOver = 0;
    round.gameOver.connect(() => gameOver++);
    round.ended.connect((score) => (finalScore = score));
    for (let life = 0; life < 3; life++) {
      run(play.invulnerable.seconds + 0.1, (dt) => round.update(dt, still));
      onlyRock(round, rockAt(2, 10 + life, { x: round.ship.x, y: round.ship.y, vx: 0, vy: 0 }));
      round.update(STEP, still);
      onlyRock(round, rockAt(0, 20, { x: 12, y: 8, vx: 0, vy: 0 }));
      run(0.2 + play.round.launchSeconds + play.round.arriveSeconds, (dt) => round.update(dt, still));
    }
    expect(gameOver).toBe(1);
    run(play.round.gameOverSeconds, (dt) => round.update(dt, still));
    expect(round.state).toBe('ended');
    expect(finalScore).toBe(round.score);
  });

  it('hands the ship over at the corner nose first, at the same speed in the frame and the game', () => {
    const round = new Round(1, roundOptions());
    const flights: ShipFlight[] = [];
    round.shipLaunched.connect((flight) => flights.push(flight));
    round.start();
    const flight = flights[0];
    if (!flight) throw new Error('No flight was sent');
    expect(flight.x).toBeCloseTo(bounds.halfWidth, 6);
    expect(flight.y).toBeCloseTo(bounds.halfHeight, 6);
    expect(Math.hypot(flight.vx, flight.vy)).toBeCloseTo(play.round.gateSpeed, 6);
    // Heading for the middle.
    expect(flight.vx * flight.x + flight.vy * flight.y).toBeLessThan(0);
    run(play.round.launchSeconds, (dt) => round.update(dt, still));
    while (round.state === 'launching') round.update(0.001, still);
    // The game picks up where the frame leaves off: same place, same velocity, and pointing the way it goes.
    const startX = round.ship.x;
    const startY = round.ship.y;
    expect(Math.hypot(startX - flight.x, startY - flight.y)).toBeLessThan(0.05);
    const direction = { x: -Math.sin(round.ship.angle), y: Math.cos(round.ship.angle) };
    expect(direction.x * flight.vx + direction.y * flight.vy).toBeCloseTo(play.round.gateSpeed, 3);
    round.update(0.01, still);
    const speed = Math.hypot(round.ship.x - startX, round.ship.y - startY) / 0.01;
    expect(speed).toBeGreaterThan(play.round.gateSpeed * 0.9);
    expect(speed).toBeLessThan(play.round.gateSpeed * 1.2);
  });

  it('when a level is clear, flies a lap round the screen into the middle, as the next level starts', () => {
    const round = startPlaying(6);
    const levels: number[] = [];
    const cleared: number[] = [];
    let launches = 0;
    round.levelChanged.connect((level) => levels.push(level));
    round.levelCleared.connect((level) => cleared.push(level));
    round.shipLaunched.connect(() => launches++);
    round.ship.x = 3;
    round.ship.y = -2;
    round.rocks.splice(0);
    run(play.round.levelPauseSeconds + 0.05, (dt) => round.update(dt, still));
    expect(round.state).toBe('lapping');
    expect(round.shipVisible).toBe(true);
    expect(levels).toEqual([2]);
    expect(cleared).toEqual([2]);
    // Level 2 has as many rocks as level 1: an extra rock comes every other level.
    expect(round.rocks).toHaveLength(play.round.firstLevelRocks);
    // Round the screen: out near the edges at some point on the lap.
    let widest = 0;
    let fired = false;
    run(play.round.lapSeconds - 0.1, (dt) => {
      round.update(dt, still);
      widest = Math.max(widest, Math.hypot(round.ship.x / bounds.halfWidth, round.ship.y / bounds.halfHeight));
      round.fire();
      fired ||= round.bullets.activeCount > 0;
    });
    expect(widest).toBeGreaterThan(play.round.lapSize * 0.95);
    expect(fired).toBe(false);
    run(0.15, (dt) => round.update(dt, still));
    // Then at rest in the middle, pointing up, safe for a few seconds, with no trip to the lives counter.
    expect(round.state).toBe('playing');
    expect(Math.hypot(round.ship.x, round.ship.y)).toBeLessThan(0.05);
    expect(Math.abs(Math.sin(round.ship.angle))).toBeLessThan(0.01);
    expect(Math.cos(round.ship.angle)).toBeGreaterThan(0);
    expect(round.invulnerableLeft).toBeGreaterThan(play.invulnerable.seconds - 0.2);
    expect(round.reserve).toBe(2);
    expect(launches).toBe(0);
  });

  it('gives an extra life every 10,000 points', () => {
    const round = startPlaying(7, { extraLifeEvery: 100 });
    onlyRock(round, rockAt(3, 5, { x: 0, y: 4, vx: 0, vy: 0 }));
    round.fire();
    run(0.5, (dt) => round.update(dt, still));
    expect(round.lives).toBe(4);
  });
});

describe('Rocks bumping into each other', () => {
  /** A round with just these rocks, far from the ship. */
  function withRocks(...rocks: Rock[]): Round {
    const round = startPlaying(9);
    round.rocks.splice(0, round.rocks.length, ...rocks);
    round.ship.x = -12;
    round.ship.y = -9;
    round.invulnerableLeft = 100;
    return round;
  }

  it('bounces two rocks of the same size apart when they meet head on', () => {
    const a = rockAt(2, 3, { x: -3, y: 5, vx: 2.6, vy: 0 });
    const b = rockAt(2, 4, { x: 3, y: 5, vx: -2.6, vy: 0 });
    const round = withRocks(a, b);
    let bumps = 0;
    round.rocksBumped.connect(() => bumps++);
    run(2.5, (dt) => round.update(dt, still));
    expect(bumps).toBe(1);
    expect(a.vx).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
    expect(b.x - a.x).toBeGreaterThan(0);
  });

  it('pushes a small rock away hard and a large one only a little', () => {
    const large = rockAt(0, 3, { x: -3, y: 5, vx: 1, vy: 0 });
    const small = rockAt(3, 4, { x: 3, y: 5, vx: -3, vy: 0 });
    const round = withRocks(large, small);
    let bumped = false;
    round.rocksBumped.connect(() => {
      bumped = true;
      // Read the speeds straight after the bump, before they ease back to the drift speeds.
      expect(large.vx).toBeGreaterThan(0.5);
      expect(small.vx).toBeGreaterThan(0);
    });
    run(3, (dt) => round.update(dt, still));
    expect(bumped).toBe(true);
  });

  it('leaves rocks already moving apart, such as fresh pieces, to pass through', () => {
    const round = withRocks(rockAt(2, 4, { x: 0.3, y: 5, vx: 2, vy: 0 }), rockAt(2, 5, { x: -0.3, y: 5, vx: -2, vy: 0 }));
    let bumps = 0;
    round.rocksBumped.connect(() => bumps++);
    round.update(STEP, still);
    expect(bumps).toBe(0);
  });

  it('bumps rocks still drifting in too, so none overlap, and a rock knocked away still comes on screen', () => {
    // Two rocks drifting in from beyond the left edge, side by side, closing on each other.
    const left = -bounds.halfWidth - 3;
    const a = rockAt(0, 3, { x: left, y: 1.6, vx: 1, vy: -0.5 });
    const b = rockAt(0, 4, { x: left, y: -1.6, vx: 1, vy: 0.5 });
    a.entering = true;
    b.entering = true;
    const round = withRocks(a, b);
    round.invulnerableLeft = 1000;
    let bumps = 0;
    round.rocksBumped.connect(() => bumps++);
    run(20, (dt) => round.update(dt, still));
    expect(bumps).toBeGreaterThan(0);
    for (const rock of [a, b]) expect(rock.entering).toBe(false);
  });

  it('starts each level with no rocks overlapping', () => {
    for (let level = 1; level <= 15; level += 2) {
      const round = new Round(level, roundOptions());
      round.level = level;
      round.start();
      const rocks = round.rocks;
      for (let i = 0; i < rocks.length; i++) {
        for (let j = i + 1; j < rocks.length; j++) {
          const a = rocks[i]!;
          const b = rocks[j]!;
          expect(Math.hypot(a.x - b.x, a.y - b.y), `level ${level}`).toBeGreaterThan(a.reach + b.reach * 0.6);
        }
      }
    }
  });
});

describe('Morse', () => {
  it('times dots, dashes and gaps in units, and repeats', () => {
    // E (.) then T (-): dot at 0, dash after a three-unit gap, then seven units before it repeats.
    const morse = new Morse('. -', 0.1);
    expect(morse.tones.map((t) => [t.at, t.seconds].map((v) => Math.round(v * 10)))).toEqual([[0, 1], [4, 3]]);
    expect(morse.seconds).toBeCloseTo(1.4);
    const started = morse.update(0.05);
    expect(started).toHaveLength(1);
    expect(morse.isOn).toBe(true);
    morse.update(0.1);
    expect(morse.isOn).toBe(false);
    // On to 2.65 seconds: the dash, then both tones of the second repeat.
    let count = started.length;
    run(2.5, (dt) => (count += morse.update(dt).length));
    expect(count).toBe(4);
  });
});

describe('Saucer', () => {
  it('comes in from one side, flies smooth circles, and leaves past the other side', () => {
    const saucer = new Saucer(play.saucers, bounds, new SeededRandom(4));
    const startSide = Math.sign(saucer.x);
    expect(Math.abs(saucer.x)).toBeGreaterThan(bounds.halfWidth);
    expect(saucer.loopSpeed).toBeGreaterThan(play.saucers.driftSpeed);
    let onScreen = false;
    let lastX = saucer.x;
    let lastY = saucer.y;
    let biggestStep = 0;
    let turnsBack = 0;
    let lastDx = 0;
    run(30, (dt) => {
      saucer.update(dt);
      if (!saucer.active) return;
      if (Math.abs(saucer.x) < bounds.halfWidth) onScreen = true;
      const dx = saucer.x - lastX;
      biggestStep = Math.max(biggestStep, Math.hypot(dx, saucer.y - lastY));
      if (dx * lastDx < 0) turnsBack++;
      lastDx = dx;
      lastX = saucer.x;
      lastY = saucer.y;
    });
    expect(onScreen).toBe(true);
    expect(saucer.active).toBe(false);
    expect(Math.sign(lastX)).toBe(-startSide);
    // Smooth: no jumps. Circling: it doubles back on itself as it loops.
    expect(biggestStep).toBeLessThan((saucer.loopSpeed + play.saucers.driftSpeed) * STEP * 1.1);
    expect(turnsBack).toBeGreaterThan(4);
  });
});

describe('Saucers in a round', () => {
  /** A round on the saucers' first level, with the player in control, and a saucer arriving. */
  function withSaucer(): Round {
    const round = startPlaying(6);
    round.level = play.saucers.fromLevel;
    round.invulnerableLeft = 0;
    // Keep one rock far away, so the level does not end.
    onlyRock(round, rockAt(3, 5, { x: -12, y: -9, vx: 0, vy: 0 }));
    run(play.saucers.gapSeconds.most + 0.1, (dt) => {
      if (!round.saucer) round.update(dt, still);
    });
    // Then on until it is well onto the screen, with the ship out of its way.
    round.ship.x = 12;
    round.ship.y = -9;
    const invulnerable = round.invulnerableLeft;
    round.invulnerableLeft = 1000;
    run(10, (dt) => {
      const saucer = round.saucer;
      if (saucer && Math.abs(saucer.x) > bounds.halfWidth - 2) round.update(dt, still);
    });
    round.invulnerableLeft = invulnerable;
    return round;
  }

  it('does not come on the first level', () => {
    const round = startPlaying(6);
    round.invulnerableLeft = 1000;
    onlyRock(round, rockAt(3, 5, { x: -12, y: -9, vx: 0, vy: 0 }));
    run(play.saucers.gapSeconds.most + 1, (dt) => round.update(dt, still));
    expect(round.saucer).toBeUndefined();
  });

  it('comes on later levels, and leaves on its own if nobody shoots it', () => {
    const round = withSaucer();
    expect(round.saucer).toBeDefined();
    round.invulnerableLeft = 1000;
    let left = 0;
    round.saucerLeft.connect(() => left++);
    run(30, (dt) => round.update(dt, still));
    expect(left).toBeGreaterThan(0);
  });

  it('scores its points when shot down', () => {
    const round = withSaucer();
    const saucer = round.saucer!;
    let destroyed = 0;
    round.saucerDestroyed.connect(() => destroyed++);
    const before = round.score;
    // A bullet placed right on it.
    round.bullets.fire(saucer.x, saucer.y, 1, 0, 0, 0);
    round.update(STEP, still);
    expect(destroyed).toBe(1);
    expect(round.saucer).toBeUndefined();
    expect(round.score).toBe(before + play.saucers.score);
  });

  it('destroys the ship, and itself, if they collide, and still scores', () => {
    const round = withSaucer();
    let lost = 0;
    round.shipDestroyed.connect(() => lost++);
    const before = round.score;
    round.ship.x = round.saucer!.x;
    round.ship.y = round.saucer!.y;
    round.update(STEP, still);
    expect(lost).toBe(1);
    expect(round.saucer).toBeUndefined();
    expect(round.score).toBe(before + play.saucers.score);
  });

  /** Where a saucer will be in this many seconds, if nothing gets in its way: from a copy flown with no ship. */
  function aheadOf(seed: number, seconds: number): { x: number; y: number } {
    const saucer = new Saucer(play.saucers, bounds, new SeededRandom(seed));
    for (let t = 0; t < seconds; t += STEP) saucer.update(STEP);
    return { x: saucer.x, y: saucer.y };
  }

  /** How close the saucer and the ship can come without touching: the saucer's radius and the ship's farthest hit point. */
  const touching = play.saucers.radius + Math.max(...play.ship.hitPoints.map(([x, y]) => Math.hypot(x, y))) * tuning.ship.length;

  /** A still ship placed where the saucer would be after this many seconds, if nothing were in its way. */
  function shipInPath(seed: number, seconds: number): { x: number; y: number; vx: number; vy: number } {
    return { ...aheadOf(seed, seconds), vx: 0, vy: 0 };
  }

  it('steers clear of a ship sitting in its path', () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const when of [2, 4]) {
        const ship = shipInPath(seed, when);
        const saucer = new Saucer(play.saucers, bounds, new SeededRandom(seed));
        let nearest = Infinity;
        for (let t = 0; t < 10 && saucer.active; t += STEP) {
          saucer.update(STEP, ship);
          nearest = Math.min(nearest, Math.hypot(saucer.x - ship.x, saucer.y - ship.y));
        }
        expect(nearest, `seed ${seed}, ship at ${when} s`).toBeGreaterThan(touching);
      }
    }
  });

  it('keeps flying the same circles as it dodges: only its line slides, smoothly, even when it reaches an edge', () => {
    let reachedEdge = 0;
    const most = bounds.halfHeight - play.saucers.loopRadius - play.saucers.radius;
    for (let seed = 1; seed <= 200; seed++) {
      const ship = shipInPath(seed, 3);
      const free = new Saucer(play.saucers, bounds, new SeededRandom(seed));
      const dodging = new Saucer(play.saucers, bounds, new SeededRandom(seed));
      let lastShift = 0;
      let lastStep = 0;
      let atEdge = false;
      for (let t = 0; t < 8 && dodging.active; t += STEP) {
        free.update(STEP);
        dodging.update(STEP, ship);
        // Across the screen, it keeps exactly the same pace and loops.
        expect(dodging.x, `seed ${seed}`).toBeCloseTo(free.x, 6);
        // Up and down, it differs only by its slide.
        expect(dodging.y - free.y, `seed ${seed}`).toBeCloseTo(dodging.shift, 6);
        // The slide never jumps, and its speed never jolts: it changes by no more than the easing allows.
        const step = dodging.shift - lastShift;
        expect(Math.abs(step), `seed ${seed}`).toBeLessThanOrEqual(play.saucers.dodge.speed * STEP + 1e-9);
        expect(Math.abs(step - lastStep), `seed ${seed}`).toBeLessThanOrEqual(play.saucers.dodge.easing * STEP * STEP * 1.01 + 1e-9);
        lastShift = dodging.shift;
        lastStep = step;
        // Its line never passes the farthest it may slide.
        expect(Math.abs(dodging.line), `seed ${seed}`).toBeLessThanOrEqual(most + 1e-9);
        if (most - Math.abs(dodging.line) < 0.05) atEdge = true;
      }
      if (atEdge) reachedEdge++;
      expect(free.shift).toBe(0);
    }
    // Some of these do reach an edge, so the easing to a stop there is tested.
    expect(reachedEdge).toBeGreaterThan(0);
  });

  it('cannot escape a ship flying straight at it fast', () => {
    const saucer = new Saucer(play.saucers, bounds, new SeededRandom(3));
    for (let t = 0; t < 4; t += STEP) saucer.update(STEP);
    // A ship close by, at top speed, aimed at where it will be.
    const ahead = 0.25;
    const target = aheadOf(3, 4 + ahead);
    const speed = play.ship.topSpeed;
    const ship = { x: target.x - speed * ahead, y: target.y, vx: speed, vy: 0 };
    let nearest = Infinity;
    for (let t = 0; t < ahead * 2; t += STEP) {
      saucer.update(STEP, ship);
      ship.x += ship.vx * STEP;
      nearest = Math.min(nearest, Math.hypot(saucer.x - ship.x, saucer.y - ship.y));
    }
    expect(nearest).toBeLessThan(play.saucers.radius);
  });

  it('is drawn in front of every rock, and behind the pause menu and the menu words', () => {
    let highest = 0;
    for (let seed = 1; seed <= 200; seed++) for (const material of ['slate', 'grey', 'iron'] as const) highest = Math.max(highest, rockAt(0, seed, undefined, material).reach);
    // The saucer's own depth either side of its middle: its disc, tipped towards the viewer, and its dome.
    const saucerDepth = play.saucers.radius;
    // The deepest a menu word reaches behind its middle, tipped back and pulsing: within its own height.
    const wordDepth = tuning.shell.menu.itemHeight;
    // In the game: above the rocks, below the pause menu.
    expect(highest + saucerDepth).toBeLessThan(SAUCER_ABOVE_ROCKS);
    expect(SAUCER_ABOVE_ROCKS + saucerDepth).toBeLessThan(PAUSE_MENU_IN_FRONT - wordDepth);
    // Behind the menus, whose words sit at depth 0: the rocks and the saucer stay behind the words.
    expect(MENU_ROCKS_BEHIND + SAUCER_ABOVE_ROCKS + saucerDepth).toBeLessThan(-wordDepth);
    expect(MENU_ROCKS_BEHIND + highest).toBeLessThan(-wordDepth);
  });

  it('never slides any part of itself off the screen', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const saucer = new Saucer(play.saucers, bounds, new SeededRandom(seed));
      // A ship that always sits just above or below it, pushing it towards an edge.
      for (let t = 0; t < 10 && saucer.active; t += STEP) {
        saucer.update(STEP, { x: saucer.x, y: saucer.y + (seed % 2 ? 1 : -1), vx: 0, vy: 0 });
        expect(Math.abs(saucer.y) + play.saucers.radius, `seed ${seed}`).toBeLessThanOrEqual(bounds.halfHeight + 1e-6);
      }
    }
  });

  it('leaves at once when the last rock goes, so it does not fly over the lap', () => {
    const round = withSaucer();
    let left = 0;
    round.saucerLeft.connect(() => left++);
    round.rocks.length = 0;
    round.update(STEP, still);
    expect(left).toBe(1);
    expect(round.saucer).toBeUndefined();
  });

  it('leaves at GAME OVER, and a bullet still flying cannot score from it', () => {
    const round = withSaucer();
    round.lives = 1;
    let left = 0;
    round.saucerLeft.connect(() => left++);
    // The last ship crashes into a rock, while a bullet heads for the saucer.
    onlyRock(round, rockAt(0, 5, { x: round.ship.x, y: round.ship.y, vx: 0, vy: 0 }));
    round.update(STEP, still);
    expect(round.state).toBe('gameOver');
    const score = round.score;
    const saucer = round.saucer;
    if (saucer) round.bullets.fire(saucer.x, saucer.y, 1, 0, 0, 0);
    run(2, (dt) => round.update(dt, still));
    expect(left).toBe(1);
    expect(round.saucer).toBeUndefined();
    expect(round.score).toBe(score);
  });
});

/** The smallest rock size, which bursts. */
const SMALL = (play.rocks.radius.length - 1) as RockSize;

describe('Review fixes', () => {
  it('turns back a rock outside the play area that heads away, so it always comes on screen', () => {
    const rock = rockAt(2, 5, { x: -bounds.halfWidth - 1, y: 0, vx: -2, vy: 0 });
    rock.entering = true;
    run(6, (dt) => rock.update(dt));
    expect(rock.entering).toBe(false);
    expect(Math.abs(rock.x)).toBeLessThan(bounds.halfWidth);
  });

  it('still hits a small rock when the frame rate is very low', () => {
    const round = startPlaying(2);
    onlyRock(round, rockAt(SMALL, 5, { x: 0, y: 3, vx: 0, vy: 0 }));
    round.fire();
    // Ten frames a second: a bullet moves about 2.6 units a frame, more than the rock is wide.
    for (let i = 0; i < 5; i++) round.update(0.1, still);
    expect(round.score).toBe(play.rocks.score[SMALL]);
  });

  it('celebrates, then sends the next ship, when a crash clears the last rock', () => {
    const round = startPlaying(4);
    round.invulnerableLeft = 0;
    onlyRock(round, rockAt(SMALL, 5, { x: round.ship.x, y: round.ship.y, vx: 0, vy: 0 }));
    const launches: number[] = [];
    round.shipLaunched.connect((flight) => launches.push(flight.seconds));
    round.update(STEP, still);
    expect(round.state).toBe('exploding');
    expect(round.rocks).toHaveLength(0);
    run(play.round.respawnSeconds + 0.1, (dt) => round.update(dt, still));
    expect(round.state).toBe('celebrating');
    expect(round.level).toBe(2);
    run(2.3, (dt) => round.update(dt, still));
    expect(round.state).toBe('launching');
    expect(launches).toHaveLength(1);
  });
});

describe('Review fixes for breaking apart', () => {
  it('keeps slate\'s pieces about the small size, so they look as easy as they are', () => {
    for (const seed of [3, 8, 13]) {
      const pieces = rockAt(0, seed, undefined, 'slate').breakUp(0, 1);
      const average = pieces.reduce((sum, piece) => sum + piece.radius, 0) / pieces.length;
      expect(average).toBeLessThan((play.rocks.radius[3] ?? 0) * 1.35);
    }
  });

  it('hits only where the rock is drawn, not off the ends of a long rock', () => {
    // Look all round each rock, just inside its outer circle. A lumpy rock does not fill that
    // circle, so some of these points are off its drawn shape and must not count.
    let missesOffTheCorners = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const rock = rockAt(0, seed);
      for (let a = 0; a < 64; a++) {
        const ux = Math.cos((a / 64) * Math.PI * 2);
        const uy = Math.sin((a / 64) * Math.PI * 2);
        const reach = rock.radius * 0.97;
        if (!rock.touches(ux * reach, uy * reach)) missesOffTheCorners++;
      }
    }
    expect(missesOffTheCorners).toBeGreaterThan(0);
  });

  it('a shot straight at the middle still heats only some faces', () => {
    const rock = rockAt(0, 5);
    rock.hit(0, 0, 0, 1, 0);
    const heated = rock.asteroid.shape.heatedAt.filter((t) => t !== -1000).length;
    expect(heated).toBeGreaterThan(0);
    expect(heated).toBeLessThan(rock.asteroid.shape.faces.length / 2);
  });

  it('breaks a slate rock in good time', () => {
    const started = performance.now();
    rockAt(0, 21, undefined, 'slate').breakUp(1, 0);
    expect(performance.now() - started).toBeLessThan(250);
  });
});

describe('Play-testing fixes', () => {
  it('steers a rock back that has drifted out of sight along an edge, so the level can be finished', () => {
    const round = startPlaying(4);
    // Outside the left edge, drifting straight up: it would never come in on its own.
    const rock = rockAt(2, 5, { x: -bounds.halfWidth - 3, y: 0, vx: 0, vy: 1.5 });
    rock.entering = true;
    onlyRock(round, rock);
    round.invulnerableLeft = 1000;
    let seen = false;
    run(play.round.lostRockSeconds + 6, (dt) => {
      round.update(dt, still);
      if (Math.abs(rock.x) < bounds.halfWidth && Math.abs(rock.y) < bounds.halfHeight) seen = true;
    });
    expect(seen).toBe(true);
  });

  it('removes a rock whose position has gone wrong, and the level still ends', () => {
    const round = startPlaying(4);
    onlyRock(round, rockAt(2, 5, { x: Number.NaN, y: 0, vx: 0, vy: 0 }));
    let cleared = 0;
    round.levelCleared.connect(() => cleared++);
    run(play.round.levelPauseSeconds + 0.5, (dt) => round.update(dt, still));
    expect(round.rocks.some((rock) => Number.isNaN(rock.x))).toBe(false);
    expect(cleared).toBe(1);
  });

  it('sends every piece of a rock broken as it drifts in onto the screen, even pieces sent sideways', () => {
    for (const seed of [2, 5, 8, 11]) {
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0]] as const) {
        // Over the right-hand edge, coming in, and broken by a blow along the edge or outwards.
        const rock = rockAt(0, seed, { x: bounds.halfWidth + 0.8, y: 2, vx: -1.5, vy: 0 });
        rock.entering = true;
        const pieces = rock.breakUp(dx, dy);
        expect(pieces.length).toBeGreaterThan(0);
        // Moved by hand, rule by rule, with no safety net, to show the rule alone brings them in.
        run(play.round.lostRockSeconds * 0.9, (dt) => pieces.forEach((piece) => piece.update(dt)));
        for (const piece of pieces) expect(piece.entering, `seed ${seed}, blow ${dx},${dy}`).toBe(false);
      }
    }
  });
});
