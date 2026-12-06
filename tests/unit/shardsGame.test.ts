import { describe, expect, it } from 'vitest';
import { PLAYFIELD_HEIGHT } from '../../src/core/stage';
import { makeShardsGame } from '../../src/game/shardsSetup';
import type { ShardsGame } from '../../src/game/shardsGame';
import type { GameSounds } from '../../src/game/sound/shardsSounds';
import { LetterFont } from '../../src/shell/text/letterFont';
import { tuning } from '../../src/tuning';

const STEP = 1 / 60;
const kit = {
  font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
  bright: tuning.shell.bright,
  dim: tuning.shell.dim,
  width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
  height: PLAYFIELD_HEIGHT,
};

/** A real game, with sounds that record what was asked for. */
function makeGame(): { game: ShardsGame; pans: number[] } {
  const pans: number[] = [];
  const sounds: GameSounds = {
    shot() {}, rockHit() {}, rockBump() {}, shipExploded() {}, saucerExploded() {},
    saucerBeep: (_seconds, pan) => pans.push(pan),
  };
  const game = makeShardsGame(kit, { isHeld: () => false }, { seed: 7, celebrateSeconds: 2, invulnerableLook: 'glow', sounds });
  return { game, pans };
}

/** Play on the saucers' first level, with the ship safe, until a saucer is well onto the screen. */
function untilSaucer(game: ShardsGame): void {
  game.round.level = tuning.play.saucers.fromLevel;
  for (let t = 0; t < 60; t += STEP) {
    game.round.invulnerableLeft = 1000;
    game.update(STEP);
    const saucer = game.round.saucer;
    if (saucer && Math.abs(saucer.x) < kit.width / 2 - 2) return;
  }
  throw new Error('No saucer came');
}

describe('ShardsGame and its saucer', () => {
  it('draws the saucer while it flies, beeps from its side of the screen, and takes it away when it leaves', () => {
    const { game, pans } = makeGame();
    const before = game.object.children.length;
    untilSaucer(game);
    expect(game.object.children.length).toBe(before + 1);
    for (let t = 0; t < 30 && game.round.saucer; t += STEP) {
      game.round.invulnerableLeft = 1000;
      game.update(STEP);
    }
    expect(game.round.saucer).toBeUndefined();
    expect(game.object.children.length).toBe(before);
    expect(pans.length).toBeGreaterThan(0);
    expect(pans.every((pan) => pan >= -1 && pan <= 1)).toBe(true);
    game.dispose();
  });

  it('takes the saucer away when it is shot down, and its points go after a moment', () => {
    const { game } = makeGame();
    const before = game.object.children.length;
    untilSaucer(game);
    const saucer = game.round.saucer!;
    game.round.bullets.fire(saucer.x, saucer.y, 1, 0, 0, 0);
    game.update(STEP);
    expect(game.round.saucer).toBeUndefined();
    // The saucer's drawing goes, and its points show in its place.
    expect(game.object.children.length).toBe(before + 1);
    for (let t = 0; t < tuning.play.saucers.points.seconds + 0.1; t += STEP) game.update(STEP);
    expect(game.object.children.length).toBe(before);
    game.dispose();
  });
});

describe('Pausing', () => {
  /** A real game, played until the player has the ship. */
  function playing(): ShardsGame {
    const { game } = makeGame();
    for (let t = 0; t < 10 && game.round.state !== 'playing'; t += STEP) game.update(STEP);
    return game;
  }

  it('pauses on Escape, holding everything still, and carries on with Escape again', () => {
    const game = playing();
    const paused: boolean[] = [];
    game.paused.connect((on) => paused.push(on));
    game.onAction('back');
    expect(game.isPaused).toBe(true);
    const rock = game.round.rocks[0]!;
    const where = [rock.x, rock.y];
    for (let t = 0; t < 1; t += STEP) game.update(STEP);
    expect([rock.x, rock.y]).toEqual(where);
    game.onAction('back');
    expect(game.isPaused).toBe(false);
    expect(paused).toEqual([true, false]);
    game.dispose();
  });

  it('while paused, Return quits, but Space and clicks do nothing', () => {
    const game = playing();
    let ended = 0;
    game.ended.connect(() => ended++);
    game.onAction('back');
    game.onAction('select');
    game.onPointerPress();
    expect(game.round.bullets.activeCount).toBe(0);
    expect(game.isPaused).toBe(true);
    game.onAction('confirm');
    expect(game.isPaused).toBe(false);
    expect(game.round.state).toBe('ended');
    expect(ended).toBe(1);
    game.dispose();
  });

  it('does not pause while a ship is on its way from the lives counter', () => {
    const { game } = makeGame();
    for (let t = 0; t < 10 && game.round.state !== 'launching'; t += STEP) game.update(STEP);
    expect(game.round.state).toBe('launching');
    game.onAction('back');
    expect(game.isPaused).toBe(false);
    game.dispose();
  });
});
