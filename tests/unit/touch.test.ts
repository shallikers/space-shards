import { describe, expect, it } from 'vitest';
import type { Aim } from '../../src/core/input';
import { PLAYFIELD_HEIGHT } from '../../src/core/stage';
import { pushedFar, stickAim } from '../../src/core/stick';
import { steerByAim, thrustPower } from '../../src/game/play/aimSteering';
import { makeShardsGame } from '../../src/game/shardsSetup';
import { layoutScreen } from '../../src/shell/frame/screenLayout';
import { phoneAspect } from '../../src/shell/phone';
import { controlSpots, pairPressed } from '../../src/shell/touch/controlSpots';
import { LetterFont } from '../../src/shell/text/letterFont';
import { tuning } from '../../src/tuning';

const { phone } = tuning;
const steering = phone.stick;

describe('the stick', () => {
  it('measures how far it is pushed, with y up, never past its reach', () => {
    const resting = stickAim(0, 0, 50);
    expect(Math.hypot(resting.x, resting.y)).toBe(0);
    const half = stickAim(25, 0, 50);
    expect(half.x).toBeCloseTo(0.5);
    expect(half.y).toBeCloseTo(0);
    // Screen pixels count down; aim counts up.
    expect(stickAim(0, -50, 50).y).toBeCloseTo(1);
    const far = stickAim(300, 400, 50);
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1);
    expect(far.x).toBeCloseTo(0.6);
    expect(far.y).toBeCloseTo(-0.8);
    expect(stickAim(10, 10, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('thrusting with the stick', () => {
  it('thrusts only pushed to the edge, with the ship facing the way it is pushed', () => {
    // The ship points up. Pushed up to the edge: thrust.
    expect(steerByAim({ x: 0, y: 1 }, 0, steering, true).thrust).toBe(true);
    // Pushed up, but not far enough: no thrust.
    expect(steerByAim({ x: 0, y: steering.thrustShare - 0.05 }, 0, steering, true).thrust).toBe(false);
    expect(pushedFar({ x: 0, y: steering.thrustShare }, steering.thrustShare)).toBe(true);
    // Pushed hard to the right while pointing up: it turns first, without thrusting.
    const right = steerByAim({ x: 1, y: 0 }, 0, steering, true);
    expect(right).toEqual({ turn: 1, thrust: false });
    // Once it faces within the lined-up angle of the push, it thrusts.
    const nearly = -((steering.alignDegrees - 2) * Math.PI) / 180;
    expect(steerByAim({ x: 0, y: 1 }, nearly, steering, true).thrust).toBe(true);
    const notYet = ((steering.alignDegrees + 2) * Math.PI) / 180;
    expect(steerByAim({ x: 0, y: 1 }, notYet, steering, true).thrust).toBe(false);
  });

  it('never thrusts when thrust is on the button', () => {
    expect(steerByAim({ x: 0, y: 1 }, 0, steering, false).thrust).toBe(false);
  });
});

describe('the phone easing into thrust', () => {
  it('makes a short dab on the phone a smaller push than the same dab on a key, and a long hold the same top speed', () => {
    const kit = {
      font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
      bright: tuning.shell.bright,
      dim: tuning.shell.dim,
      width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
      height: PLAYFIELD_HEIGHT,
    };
    const step = 1 / 60;
    const speedAfter = (holdSeconds: number, onPhone: boolean): number => {
      let up = false;
      const controls = { isHeld: (action: string) => up && action === 'up' };
      const game = makeShardsGame(kit, controls, { seed: 7, celebrateSeconds: 2, invulnerableLook: 'glow', ...(onPhone ? { thrustRamp: phone.thrustRamp } : {}) });
      for (let t = 0; t < 10 && game.round.state !== 'playing'; t += step) game.update(step);
      up = true;
      for (let t = 0; t < holdSeconds; t += step) {
        game.round.invulnerableLeft = 100;
        game.update(step);
      }
      const speed = Math.hypot(game.round.ship.vx, game.round.ship.vy);
      game.dispose();
      return speed;
    };
    expect(speedAfter(0.1, true)).toBeLessThan(speedAfter(0.1, false) * 0.5);
    expect(speedAfter(3, true)).toBeCloseTo(speedAfter(3, false), 0);
  });

  it('starts gently again after a thrust held through the lap that celebrates a cleared level', () => {
    const kit = {
      font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
      bright: tuning.shell.bright,
      dim: tuning.shell.dim,
      width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
      height: PLAYFIELD_HEIGHT,
    };
    const step = 1 / 60;
    const controls = { isHeld: (action: string) => action === 'up' };
    const game = makeShardsGame(kit, controls, { seed: 7, celebrateSeconds: 2, invulnerableLook: 'glow', thrustRamp: phone.thrustRamp });
    for (let t = 0; t < 10 && game.round.state !== 'playing'; t += step) game.update(step);
    // Clear the level while thrust is held, and keep holding through the lap until the ship is back in play.
    game.round.rocks.splice(0);
    let lapped = false;
    for (let t = 0; t < 20 && !(lapped && game.round.state === 'playing'); t += step) {
      game.update(step);
      lapped ||= game.round.state === 'lapping';
    }
    expect(lapped).toBe(true);
    expect(game.round.state).toBe('playing');
    game.round.invulnerableLeft = 100;
    game.update(step);
    // One frame in, it is moving at the gentle start's pace, not full thrust's.
    const speed = Math.hypot(game.round.ship.vx, game.round.ship.vy);
    expect(speed).toBeLessThan(tuning.play.ship.thrust * step * (phone.thrustRamp.start + 0.05));
    game.dispose();
  });

  const ramp = phone.thrustRamp;
  it('starts gently and builds to full, so a dab gives a small push', () => {
    expect(thrustPower(0, ramp)).toBeCloseTo(ramp.start);
    expect(thrustPower(ramp.seconds / 2, ramp)).toBeCloseTo((ramp.start + 1) / 2);
    expect(thrustPower(ramp.seconds, ramp)).toBe(1);
    expect(thrustPower(ramp.seconds * 5, ramp)).toBe(1);
    expect(thrustPower(1, { start: 0.3, seconds: 0 })).toBe(1);
  });
});

describe('the aiming stick', () => {
  it('does nothing while the thumb rests near the middle', () => {
    expect(steerByAim({ x: 0.1, y: 0.05 }, 0, steering, true)).toEqual({ turn: 0, thrust: false });
  });

  it('turns the ship the short way round towards the stick', () => {
    // The ship points up. Stick to the right: turn clockwise, which is +1, as the right arrow does.
    expect(steerByAim({ x: 0.4, y: 0 }, 0, steering, false).turn).toBe(1);
    expect(steerByAim({ x: -0.4, y: 0 }, 0, steering, false).turn).toBe(-1);
    // The ship points left (a quarter turn anticlockwise). Stick down-ish and right of straight down: the short way is anticlockwise.
    expect(steerByAim({ x: 0.1, y: -0.4 }, Math.PI / 2, steering, false).turn).toBe(-1);
  });

  it('eases off as the ship lines up, and stops when it points along the stick', () => {
    const aligned = steerByAim({ x: 0, y: 0.4 }, 0, steering, false);
    expect(Math.abs(aligned.turn)).toBeLessThan(1e-9);
    const close = steerByAim({ x: 0, y: 0.4 }, (steering.easeDegrees / 2) * (Math.PI / 180), steering, false);
    expect(close.turn).toBeCloseTo(0.5);
  });


  it('flies the real ship round to the stick and holds it there, without wobbling past', () => {
    const kit = {
      font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
      bright: tuning.shell.bright,
      dim: tuning.shell.dim,
      width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
      height: PLAYFIELD_HEIGHT,
    };
    let aim: Aim | null = null;
    const controls = { isHeld: () => false, get aim() { return aim; } };
    const game = makeShardsGame(kit, controls, { seed: 7, celebrateSeconds: 2, invulnerableLook: 'glow' });
    const step = 1 / 60;
    for (let t = 0; t < 10 && game.round.state !== 'playing'; t += step) game.update(step);
    expect(game.round.state).toBe('playing');
    // Point the stick down and to the left, all the way: a turn of 135 degrees anticlockwise.
    aim = { x: -0.7, y: -0.7 };
    const wanted = (135 * Math.PI) / 180;
    const off = (): number => Math.abs(Math.atan2(Math.sin(game.round.ship.angle - wanted), Math.cos(game.round.ship.angle - wanted)));
    let worst = 0;
    for (let t = 0; t < 1.5; t += step) {
      game.round.invulnerableLeft = 100;
      game.update(step);
      if (t > 0.6) worst = Math.max(worst, off());
    }
    // 135 degrees at 300 a second takes under half a second; after that it holds steady.
    expect(worst).toBeLessThan(0.02);
    // Pushed all the way, it still does not thrust.
    expect(Math.hypot(game.round.ship.vx, game.round.ship.vy)).toBeLessThan(1e-6);
    game.dispose();
  });
});

describe('where the touch controls go', () => {
  const placing = { ...phone.controls, wordInset: phone.wordInset, letterHalf: tuning.frame.letters.height * phone.controls.letterHalf, unitsTall: 9 };

  function spotsFor(width: number, height: number): ReturnType<typeof controlSpots> & { layout: ReturnType<typeof layoutScreen> } {
    const aspect = phoneAspect(width, height, phone.narrowest, phone.widest);
    const layout = layoutScreen(width, height, { ...tuning.screen, aspect, bandHeight: phone.bandHeight });
    return { ...controlSpots(layout, placing), layout };
  }

  it('puts the fire button bottom left and the stick bottom right, in the side panels', () => {
    const { fire, stick, layout } = spotsFor(844, 390);
    expect(fire.x + fire.size / 2).toBeLessThan(layout.playArea.x);
    expect(stick.x - stick.size / 2).toBeGreaterThan(layout.playArea.x + layout.playArea.width);
    expect(fire.y).toBeGreaterThan(390 * 0.6);
    expect(fire.y + fire.size / 2).toBeLessThanOrEqual(390);
    expect(fire.y).toBe(stick.y);
    // Big enough for a thumb: Apple's 44 points at the least.
    expect(fire.size).toBeGreaterThan(44);
  });

  it('keeps clear of the side words, shrinking on a squarer phone', () => {
    for (const [width, height] of [[844, 390], [740, 360], [640, 360], [932, 430]] as const) {
      const { fire, stick, layout } = spotsFor(width, height);
      const unit = layout.screen.height / 9;
      const lettersStart = layout.leftWord.width - (placing.wordInset + placing.letterHalf) * unit;
      expect(fire.x - layout.screen.x + fire.size / 2).toBeLessThanOrEqual(lettersStart + 1e-9);
      expect(layout.screen.x + layout.screen.width - stick.x + stick.size / 2).toBeLessThanOrEqual(lettersStart + 1e-9);
      expect(fire.size).toBeLessThanOrEqual(placing.size * unit + 1e-9);
      expect(fire.size).toBeGreaterThan(36);
    }
  });

  it('fits fire and thrust as a pair under the left thumb, on screen, clear of the letters and each other', () => {
    for (const [width, height] of [[844, 390], [740, 360], [640, 360], [932, 430]] as const) {
      const { pair, layout } = spotsFor(width, height);
      const unit = layout.screen.height / 9;
      const lettersStart = layout.screen.x + layout.leftWord.width - (placing.wordInset + placing.letterHalf) * unit;
      for (const spot of [pair.fire, pair.thrust]) {
        expect(spot.x - spot.size / 2).toBeGreaterThanOrEqual(layout.screen.x);
        expect(spot.x + spot.size / 2).toBeLessThanOrEqual(lettersStart + 1e-9);
        expect(spot.y + spot.size / 2).toBeLessThanOrEqual(layout.screen.y + layout.screen.height);
        expect(spot.size).toBeGreaterThan(30);
      }
      // Thrust above fire, and the two buttons do not overlap.
      expect(pair.thrust.y).toBeLessThan(pair.fire.y);
      expect(Math.hypot(pair.fire.x - pair.thrust.x, pair.fire.y - pair.thrust.y)).toBeGreaterThanOrEqual(pair.fire.size);
    }
  });

  it('presses only the button a thumb is on, anywhere on it, and both from the gap between them', () => {
    const { pair } = spotsFor(844, 390);
    const slack = phone.controls.slack;
    const { fire, thrust } = pair;
    // Anywhere on fire's face, even its edge nearest thrust: fire only. The same for thrust.
    for (const [button, other] of [[fire, thrust], [thrust, fire]] as const) {
      const towards = Math.atan2(other.y - button.y, other.x - button.x);
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
        for (const share of [0, 0.25, 0.5]) {
          const x = button.x + Math.cos(towards + a) * button.size * share;
          const y = button.y + Math.sin(towards + a) * button.size * share;
          const pressed = pairPressed(x, y, pair, slack);
          expect(pressed.fire).toBe(button === fire);
          expect(pressed.thrust).toBe(button === thrust);
        }
      }
    }
    // Halfway between their middles, in the gap: both.
    expect(pairPressed((fire.x + thrust.x) / 2, (fire.y + thrust.y) / 2, pair, slack)).toEqual({ fire: true, thrust: true });
    // Well away from both: neither.
    expect(pairPressed(fire.x + fire.size * 2, fire.y, pair, slack)).toEqual({ fire: false, thrust: false });
  });
});
