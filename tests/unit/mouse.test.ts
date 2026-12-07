import { describe, expect, it } from 'vitest';
import { wheelClicks } from '../../src/core/input';
import { PLAYFIELD_HEIGHT } from '../../src/core/stage';
import { WheelTurn } from '../../src/game/play/wheelTurn';
import { makeShardsGame } from '../../src/game/shardsSetup';
import { LetterFont } from '../../src/shell/text/letterFont';
import { tuning } from '../../src/tuning';

const { mouse } = tuning.play;
const turnSpeed = tuning.play.ship.turnSpeed;
const STEP = 1 / 60;

describe('the mouse wheel', () => {
  it('counts a mouse wheel click, in pixels or lines, as one, and a trackpad\'s smooth scroll as parts of one', () => {
    expect(wheelClicks({ deltaY: 100, deltaMode: 0 })).toBe(1);
    expect(wheelClicks({ deltaY: -3, deltaMode: 1 })).toBe(-1);
    expect(wheelClicks({ deltaY: 12, deltaMode: 0 })).toBeCloseTo(0.12);
  });

  it('turns a small step for each click, stacking up to the limit', () => {
    const wheel = new WheelTurn(mouse);
    wheel.add(1);
    expect(wheel.waiting).toBe(mouse.stepDegrees);
    wheel.add(2);
    expect(wheel.waiting).toBe(mouse.stepDegrees * 3);
    wheel.add(100);
    expect(wheel.waiting).toBe(mouse.mostDegrees);
    wheel.add(-1000);
    expect(wheel.waiting).toBe(-mouse.mostDegrees);
  });

  it('works through the waiting turn at the ship\'s turn speed, no faster, and stops exactly', () => {
    const wheel = new WheelTurn(mouse);
    wheel.add(mouse.mostDegrees / mouse.stepDegrees);
    let turned = 0;
    let frames = 0;
    while (wheel.waiting !== 0 && frames < 1000) {
      const turn = wheel.take(STEP, turnSpeed);
      expect(Math.abs(turn)).toBeLessThanOrEqual(1);
      turned += turn * turnSpeed * STEP;
      frames++;
    }
    expect(turned).toBeCloseTo(mouse.mostDegrees);
    // At full turn speed, the most that can wait takes a few frames, not one.
    expect(frames).toBe(Math.ceil(mouse.mostDegrees / (turnSpeed * STEP)));
    expect(wheel.take(STEP, turnSpeed)).toBe(0);
  });

  it('takes only the room the keys leave, and keeps the rest waiting', () => {
    const wheel = new WheelTurn(mouse);
    wheel.add(1);
    // The right arrow already turns at full speed, so the wheel waits.
    expect(wheel.take(STEP, turnSpeed, 1)).toBe(0);
    expect(wheel.waiting).toBe(mouse.stepDegrees);
    // Half a turn from the stick leaves half for the wheel.
    expect(wheel.take(STEP, turnSpeed, 0.5)).toBeCloseTo(0.5);
    expect(wheel.waiting).toBeCloseTo(mouse.stepDegrees - 0.5 * turnSpeed * STEP);
  });

  it('turns the real ship clockwise by a click\'s step, and drops clicks made while paused', () => {
    const kit = {
      font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
      bright: tuning.shell.bright,
      dim: tuning.shell.dim,
      width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
      height: PLAYFIELD_HEIGHT,
    };
    let clicks = 0;
    const controls = {
      isHeld: () => false,
      takeWheel: () => {
        const taken = clicks;
        clicks = 0;
        return taken;
      },
    };
    const game = makeShardsGame(kit, controls, { seed: 7, celebrateSeconds: 2, invulnerableLook: 'glow' });
    for (let t = 0; t < 10 && game.round.state !== 'playing'; t += STEP) game.update(STEP);
    const start = game.round.ship.angle;
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += STEP) {
        game.round.invulnerableLeft = 100;
        game.update(STEP);
      }
    };
    // Two clicks down: clockwise, which lowers the angle, by two steps.
    clicks = 2;
    run(0.5);
    expect(((start - game.round.ship.angle) * 180) / Math.PI).toBeCloseTo(mouse.stepDegrees * 2, 5);
    // Clicks while paused are dropped, so the ship does not jump on return.
    const before = game.round.ship.angle;
    game.setPaused(true);
    clicks = 5;
    game.update(STEP);
    game.setPaused(false);
    run(0.5);
    expect(game.round.ship.angle).toBeCloseTo(before, 9);
    game.dispose();
  });

  it('drops clicks made while no ship is in play, so a new ship does not turn as it arrives', () => {
    const kit = {
      font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
      bright: tuning.shell.bright,
      dim: tuning.shell.dim,
      width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
      height: PLAYFIELD_HEIGHT,
    };
    let clicks = 0;
    const controls = {
      isHeld: () => false,
      takeWheel: () => {
        const taken = clicks;
        clicks = 0;
        return taken;
      },
    };
    const game = makeShardsGame(kit, controls, { seed: 7, celebrateSeconds: 2, invulnerableLook: 'glow' });
    expect(game.round.state).toBe('launching');
    // Clicks while the ship flies in.
    for (let t = 0; t < 10 && game.round.state !== 'playing'; t += STEP) {
      clicks = 1;
      game.update(STEP);
    }
    expect(game.round.state).toBe('playing');
    const start = game.round.ship.angle;
    for (let t = 0; t < 0.5; t += STEP) {
      game.round.invulnerableLeft = 100;
      game.update(STEP);
    }
    expect(game.round.ship.angle).toBeCloseTo(start, 9);
    game.dispose();
  });
});
