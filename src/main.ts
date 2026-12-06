import { Timer } from 'three';
import packageInfo from '../package.json';
import { CREDITS } from './credits';
import { AmbientMusic } from './core/ambientMusic';
import { AudioOut } from './core/audio';
import { Input } from './core/input';
import { randomSeed } from './core/random';
import { PLAYFIELD_HEIGHT, Stage } from './core/stage';
import { makeFrameRocks } from './game/asteroid/frameRocks';
import { MenuRocks } from './game/asteroid/menuRocks';
import type { InvulnerableLook } from './game/play/shipView';
import { ShardsGame } from './game/shardsGame';
import { ShipModel } from './game/ship/shipModel';
import { ShardsSounds } from './game/sound/shardsSounds';
import { ArcadeFrame } from './shell/frame/arcadeFrame';
import { FRAME_HEIGHT } from './shell/frame/frameArt';
import { browserStore } from './shell/scores/highScores';
import type { ScreenKit } from './shell/screens/screen';
import { Settings } from './shell/settings';
import { Shell } from './shell/shell';
import { LetterFont } from './shell/text/letterFont';
import { tuning } from './tuning';

/** The longest step the game takes in one frame, so a paused tab does not jump on return. */
const MAX_FRAME_SECONDS = 0.1;

/** Use ?seed=42 in the address to play a particular game again. Otherwise each game is new. */
function seedFromAddress(): number {
  const text = new URLSearchParams(window.location.search).get('seed');
  if (text !== null && /^\d+$/.test(text)) return Number(text) >>> 0;
  return randomSeed();
}

/** Use ?shield=flash, ?shield=shield or ?shield=glow in the address to try each way of showing the ship cannot be hurt. */
function invulnerableLook(): InvulnerableLook {
  const text = new URLSearchParams(window.location.search).get('shield');
  return text === 'flash' || text === 'shield' || text === 'glow' ? text : tuning.play.invulnerable.look;
}

/**
 * The level celebration lasts as long as the frame's letters take to recede
 * and come back: one letter's recede, plus the stagger down the longer word.
 */
const LEFT_WORD = 'SPACE';
const RIGHT_WORD = 'SHARDS';
const LONGER_WORD = Math.max(LEFT_WORD.length, RIGHT_WORD.length);
const CELEBRATE_SECONDS = tuning.frame.letters.recedeSeconds + tuning.frame.letters.recedeStagger * (LONGER_WORD - 1);

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('The page has no #game canvas');

// The frame goes first, so the canvas already has its play-area size when the stage starts.
const { rocks, rockColour, rockDriftSpeed, ...frameLook } = tuning.frame;
// The ship in the frame is the size it is in the game: play-area units scaled to frame units.
const frameUnitsPerPlayUnit = (FRAME_HEIGHT * (1 - 2 * tuning.screen.bandHeight)) / PLAYFIELD_HEIGHT;
const lifeSize = tuning.ship.length * frameUnitsPerPlayUnit;
const frame = new ArcadeFrame(document.body, canvas, {
  leftWord: LEFT_WORD,
  rightWord: RIGHT_WORD,
  screen: tuning.screen,
  ...frameLook,
  riders: makeFrameRocks(rocks, tuning.rock, rockColour),
  driftSpeed: rockDriftSpeed,
  lives: {
    makeIcon: () => new ShipModel(tuning.ship),
    size: lifeSize,
    spacing: lifeSize * tuning.lives.spacing,
    lean: tuning.lives.lean,
    spinSpeed: tuning.lives.spinSpeed,
  },
});
const stage = new Stage(canvas);
const input = new Input(canvas);

// The play area's letters: the same shape as the frame's, one unit tall, scaled to each text's size.
const width = PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect;
const kit: ScreenKit = {
  font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
  bright: tuning.shell.bright,
  dim: tuning.shell.dim,
  width,
  height: PLAYFIELD_HEIGHT,
};

// Sound follows the SOUND ON/OFF setting, and starts on the player's first key press or click.
const settings = new Settings(browserStore('space-shards.settings'));
const audio = new AudioOut(settings.soundOn, tuning.sound.volume);
audio.listen(window);
settings.changed.connect((changed) => {
  audio.enabled = changed.soundOn;
});
const sounds = new ShardsSounds(audio, tuning.sound);
const music = new AmbientMusic(audio, tuning.sound.music);

const shell = new Shell({
  kit,
  look: tuning.shell,
  input,
  frame,
  scene: stage.scene,
  toPlayArea: (point) => stage.toWorld(point),
  store: browserStore('space-shards.high-scores'),
  credits: CREDITS,
  version: `V${packageInfo.version}`,
  settings,
  company: 'SHALLIGAMES',
  tagline: 'POWERED BY AI',
  startingLives: tuning.lives.count,
  makeGame: () => {
    const { ship, bullets, rocks, debris, round, saucers } = tuning.play;
    const { largeRadius: _large, ...shape } = tuning.rock;
    return new ShardsGame(kit, input, seedFromAddress(), {
      ship: { ...ship, hitPoints: ship.hitPoints.map(([x, y]): [number, number] => [x * tuning.ship.length, y * tuning.ship.length]) },
      bullets,
      rocks,
      shape,
      saucers,
      round,
      invulnerableSeconds: tuning.play.invulnerable.seconds,
      celebrateSeconds: CELEBRATE_SECONDS,
      startingLives: tuning.lives.count,
      bounds: { halfWidth: width / 2, halfHeight: PLAYFIELD_HEIGHT / 2 },
      noseDistance: tuning.ship.length * 0.5,
    }, {
      ship: {
        length: tuning.ship.length,
        bank: ship.bank,
        bankRate: ship.bankRate,
        invulnerable: { look: invulnerableLook(), colour: tuning.play.invulnerable.colour },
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
      pointsHeight: tuning.shell.headingHeight * 0.5,
      headingHeight: tuning.shell.headingHeight,
    }, sounds);
  },
  backdrop: new MenuRocks(tuning.menuRocks, tuning.rock, width, PLAYFIELD_HEIGHT),
});

// A testing aid: with ?debug in the address, tests and play-testers can reach the frame and the shell.
if (new URLSearchParams(window.location.search).has('debug')) {
  (window as Window & { spaceShards?: { frame: ArcadeFrame; shell: Shell } }).spaceShards = { frame, shell };
}

const timer = new Timer();
stage.renderer.setAnimationLoop((time) => {
  timer.update(time);
  shell.update(Math.min(timer.getDelta(), MAX_FRAME_SECONDS));
  music.update();
  stage.render();
  canvas.dataset['frames'] = String(Number(canvas.dataset['frames'] ?? 0) + 1);
});
