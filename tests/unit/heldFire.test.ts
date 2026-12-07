import { describe, expect, it } from 'vitest';
import { PLAYFIELD_HEIGHT } from '../../src/core/stage';
import { HeldFire } from '../../src/game/play/heldFire';
import { makeShardsGame } from '../../src/game/shardsSetup';
import { LetterFont } from '../../src/shell/text/letterFont';
import { tuning } from '../../src/tuning';

const STEP = 1 / 60;
const every = tuning.play.bullets.heldEvery;

describe('held fire', () => {
  it('fires at once when held with no press, then every gap', () => {
    const fire = new HeldFire(every);
    const shots: number[] = [];
    for (let t = 0; t < 1.01; t += STEP) if (fire.update(STEP, true, true)) shots.push(t);
    expect(shots).toHaveLength(Math.floor(1 / every) + 1);
    expect(shots[0]).toBe(0);
    for (let i = 1; i < shots.length; i++) expect(shots[i]! - shots[i - 1]!).toBeCloseTo(every, 1);
  });

  it('after a press, waits a full gap before the next held shot', () => {
    const fire = new HeldFire(every);
    fire.pressed();
    let first = -1;
    for (let t = STEP; t < 1 && first < 0; t += STEP) if (fire.update(STEP, true, true)) first = t;
    expect(first).toBeCloseTo(every, 1);
  });

  it('stops when let go, or when no shot can be fired, and never banks up shots', () => {
    const fire = new HeldFire(every);
    expect(fire.update(STEP, false, true)).toBe(false);
    expect(fire.update(STEP, true, false)).toBe(false);
    // A long frame fires once, not several times.
    expect(fire.update(2, true, true)).toBe(true);
    expect(fire.update(STEP, true, true)).toBe(false);
  });

  it('once latched, ignores fire held until it is let go', () => {
    const fire = new HeldFire(every);
    fire.latch();
    for (let t = 0; t < 1; t += STEP) expect(fire.update(STEP, true, true)).toBe(false);
    expect(fire.update(STEP, false, true)).toBe(false);
    expect(fire.update(STEP, true, true)).toBe(true);
  });

  it('a fresh press ends a latch, even if the release fell between frames', () => {
    const fire = new HeldFire(every);
    fire.latch();
    fire.pressed();
    let first = -1;
    for (let t = STEP; t < 1 && first < 0; t += STEP) if (fire.update(STEP, true, true)) first = t;
    expect(first).toBeCloseTo(every, 1);
  });
});

describe('held fire in the game', () => {
  const kit = {
    font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
    bright: tuning.shell.bright,
    dim: tuning.shell.dim,
    width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
    height: PLAYFIELD_HEIGHT,
  };

  it('holding fire shoots a steady stream, never more than four in flight, and nothing while paused or flying in', () => {
    let holding = true;
    const game = makeShardsGame(kit, { isHeld: (action) => holding && action === 'fire' }, { seed: 7, celebrateSeconds: 2, invulnerableLook: 'glow' });
    let shots = 0;
    game.round.shipFired.connect(() => shots++);
    // Held while the ship flies in: nothing fires until it is in play.
    for (let t = 0; t < 10 && game.round.state !== 'playing'; t += STEP) game.update(STEP);
    expect(shots).toBe(0);
    shots = 0;
    for (let t = 0; t < 2; t += STEP) {
      game.round.invulnerableLeft = 100;
      game.update(STEP);
      expect(game.round.bullets.activeCount).toBeLessThanOrEqual(tuning.play.bullets.most);
    }
    // About four a second, as the tuning sets.
    expect(shots).toBeGreaterThanOrEqual(Math.floor(2 / every) - 1);
    expect(shots).toBeLessThanOrEqual(Math.ceil(2 / every) + 1);
    // Paused: nothing.
    game.setPaused(true);
    shots = 0;
    for (let t = 0; t < 1; t += STEP) game.update(STEP);
    expect(shots).toBe(0);
    // Fire still held as the pause ends, as when Space chose CARRY ON: nothing until it is let go.
    game.setPaused(false);
    for (let t = 0; t < 1; t += STEP) game.update(STEP);
    expect(shots).toBe(0);
    // Let go: nothing more.
    holding = false;
    shots = 0;
    for (let t = 0; t < 1; t += STEP) game.update(STEP);
    expect(shots).toBe(0);
    game.dispose();
  });
});
