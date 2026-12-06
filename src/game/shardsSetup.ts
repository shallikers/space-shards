import type { HeldActions } from '../core/input';
import type { ScreenKit } from '../shell/screens/screen';
import { tuning } from '../tuning';
import type { InvulnerableLook } from './play/shipView';
import { ShardsGame } from './shardsGame';
import type { GameSounds } from './sound/shardsSounds';

/** What the page decides for a new game, beyond the tuning file. */
export interface ShardsSetup {
  readonly seed: number;
  /** How long the level celebration lasts, to match the frame's letters. */
  readonly celebrateSeconds: number;
  /** How the ship shows it cannot be hurt. */
  readonly invulnerableLook: InvulnerableLook;
  readonly sounds?: GameSounds;
}

/**
 * Build a Space Shards game from the tuning file: the rules' numbers and the
 * look. Kept out of the page's start-up code so tests can build a real game.
 */
export function makeShardsGame(kit: ScreenKit, controls: HeldActions, setup: ShardsSetup): ShardsGame {
  const { ship, bullets, rocks, debris, round, saucers } = tuning.play;
  const { largeRadius: _large, ...shape } = tuning.rock;
  return new ShardsGame(kit, controls, setup.seed, {
    ship: { ...ship, hitPoints: ship.hitPoints.map(([x, y]): [number, number] => [x * tuning.ship.length, y * tuning.ship.length]) },
    bullets,
    rocks,
    shape,
    saucers,
    round,
    invulnerableSeconds: tuning.play.invulnerable.seconds,
    celebrateSeconds: setup.celebrateSeconds,
    startingLives: tuning.lives.count,
    bounds: { halfWidth: kit.width / 2, halfHeight: kit.height / 2 },
    noseDistance: tuning.ship.length * 0.5,
  }, {
    ship: {
      length: tuning.ship.length,
      bank: ship.bank,
      bankRate: ship.bankRate,
      invulnerable: { look: setup.invulnerableLook, colour: tuning.play.invulnerable.colour },
    },
    shipColours: tuning.ship,
    bullets,
    rocks: {
      slate: { ...tuning.play.rockLook, colours: tuning.play.rockLook.colours.slate },
      grey: { ...tuning.play.rockLook, colours: tuning.play.rockLook.colours.grey },
      iron: { ...tuning.play.rockLook, colours: tuning.play.rockLook.colours.iron },
    },
    debris,
    explosion: tuning.play.explosion,
    saucer: { ...saucers.look, radius: saucers.radius, morse: saucers.morse, morseUnit: saucers.morseUnit },
    pauseHint: 'ESC TO CARRY ON     ENTER TO QUIT',
    points: saucers.points,
    saucerDebris: saucers.debris,
    headingHeight: tuning.shell.headingHeight,
  }, setup.sounds);
}
