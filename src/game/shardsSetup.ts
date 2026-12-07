import type { GameControls } from '../core/input';
import type { ScreenKit } from '../shell/screens/screen';
import { tuning } from '../tuning';
import type { InvulnerableLook } from './play/shipView';
import { ShardsGame } from './shardsGame';
import type { GameSounds } from './sound/shardsSounds';
import type { ThrustRamp } from './play/aimSteering';

/** What the page decides for a new game, beyond the tuning file. */
export interface ShardsSetup {
  readonly seed: number;
  /** How long the level celebration lasts, to match the frame's letters. */
  readonly celebrateSeconds: number;
  /** How the ship shows it cannot be hurt. */
  readonly invulnerableLook: InvulnerableLook;
  readonly sounds?: GameSounds;
  /** On a phone: thrust starts gently and builds, as a thumb cannot dab as lightly as a finger on a key. */
  readonly thrustRamp?: ThrustRamp;
}

/** How each material's rocks are drawn, from the tuning file. Shared by the game and the home screen. */
export const ROCK_LOOKS = {
  slate: { ...tuning.play.rockLook, colours: tuning.play.rockLook.colours.slate },
  grey: { ...tuning.play.rockLook, colours: tuning.play.rockLook.colours.grey },
  iron: { ...tuning.play.rockLook, colours: tuning.play.rockLook.colours.iron },
};

/** How the saucer is drawn, and its morse, from the tuning file. Shared by the game and the home screen. */
export const SAUCER_LOOK = {
  ...tuning.play.saucers.look,
  radius: tuning.play.saucers.radius,
  morse: tuning.play.saucers.morse,
  morseUnit: tuning.play.saucers.morseUnit,
};

/** The rocks' shape settings: the tuning file's, less the menu-only large radius. */
const { largeRadius: _large, ...ROCK_SHAPE } = tuning.rock;
export { ROCK_SHAPE };

/**
 * Build a Space Shards game from the tuning file: the rules' numbers and the
 * look. Kept out of the page's start-up code so tests can build a real game.
 */
export function makeShardsGame(kit: ScreenKit, controls: GameControls, setup: ShardsSetup): ShardsGame {
  const { ship, bullets, rocks, debris, round, saucers } = tuning.play;
  const shape = ROCK_SHAPE;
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
    steering: tuning.phone.stick,
    wheel: tuning.play.mouse,
    fireEvery: tuning.play.bullets.heldEvery,
    ...(setup.thrustRamp ? { thrustRamp: setup.thrustRamp } : {}),
  }, {
    ship: {
      length: tuning.ship.length,
      bank: ship.bank,
      bankRate: ship.bankRate,
      invulnerable: { look: setup.invulnerableLook, colour: tuning.play.invulnerable.colour, breathe: tuning.play.invulnerable.breathe },
    },
    shipColours: tuning.ship,
    bullets,
    rocks: ROCK_LOOKS,
    debris,
    explosion: tuning.play.explosion,
    saucer: SAUCER_LOOK,
    points: saucers.points,
    saucerDebris: saucers.debris,
    headingHeight: tuning.shell.headingHeight,
  }, setup.sounds);
}
