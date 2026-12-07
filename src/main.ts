import { Timer, Vector2 } from 'three';
import { version } from '../package.json';
import { CREDITS } from './credits';
import { AmbientMusic } from './core/ambientMusic';
import { AudioOut } from './core/audio';
import { Input } from './core/input';
import { randomSeed } from './core/random';
import { PLAYFIELD_HEIGHT, Stage } from './core/stage';
import { Starfield } from './shell/stars/starfield';
import { StarfieldView } from './shell/stars/starfieldView';
import { makeFrameRocks } from './game/asteroid/frameRocks';
import { MenuRocks } from './game/asteroid/menuRocks';
import type { InvulnerableLook } from './game/play/shipView';
import { makeShardsGame, ROCK_LOOKS, ROCK_SHAPE, SAUCER_LOOK } from './game/shardsSetup';
import { ShipModel } from './game/ship/shipModel';
import { ShardsSounds } from './game/sound/shardsSounds';
import { ArcadeFrame } from './shell/frame/arcadeFrame';
import { FRAME_HEIGHT } from './shell/frame/frameArt';
import { browserStore } from './shell/scores/highScores';
import type { ScreenKit } from './shell/screens/screen';
import { Signal } from './core/signal';
import { isPhone, phoneAspect } from './shell/phone';
import { controlSpots } from './shell/touch/controlSpots';
import { TouchControls } from './shell/touch/touchControls';
import { LOUDEST, Settings } from './shell/settings';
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

/** Use ?idle=5 in the address to start attract mode after 5 untouched seconds on the menu, rather than the tuning file's wait. */
function idleFromAddress(): number {
  const text = new URLSearchParams(window.location.search).get('idle');
  return text !== null && /^\d+$/.test(text) ? Number(text) : tuning.shell.idleSeconds;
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

// On a phone, the frame takes the phone's shape, held sideways, with slimmer bands, and the words hug the play area.
// The shape comes from the phone's whole screen, not the browser's window, so it is the same whether the page
// loads upright or sideways, and fits exactly once the game goes full screen.
const phone = isPhone();
document.body.classList.toggle('phone', phone);
const { phone: phoneLook } = tuning;
const screen = phone
  ? { ...tuning.screen, aspect: phoneAspect(window.screen.width, window.screen.height, phoneLook.narrowest, phoneLook.widest), bandHeight: phoneLook.bandHeight }
  : tuning.screen;

// The frame goes first, so the canvas already has its play-area size when the stage starts.
const { rocks, rockColour, rockDriftSpeed, ...desktopFrameLook } = tuning.frame;
const frameLook = phone
  ? {
      ...desktopFrameLook,
      score: { ...desktopFrameLook.score, height: desktopFrameLook.score.height * phoneLook.bandText },
      corners: { ...desktopFrameLook.corners, height: desktopFrameLook.corners.height * phoneLook.bandText },
      wordInset: phoneLook.wordInset,
    }
  : desktopFrameLook;
// The ship in the frame is the size it is in the game: play-area units scaled to frame units.
const frameUnitsPerPlayUnit = (FRAME_HEIGHT * (1 - 2 * screen.bandHeight)) / PLAYFIELD_HEIGHT;
const lifeSize = tuning.ship.length * frameUnitsPerPlayUnit;
const frame = new ArcadeFrame(document.body, canvas, {
  leftWord: LEFT_WORD,
  rightWord: RIGHT_WORD,
  screen,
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
// Twinkling stars drift behind everything in the play area, in the game and behind the menus.
const stars = new Starfield(tuning.stars, seedFromAddress());
const starsView = new StarfieldView(stars, tuning.stars);
stage.scene.add(starsView.object);
const input = new Input(canvas);
/** The phone's touch controls have just been hidden. */
const controlsHidden = new Signal();
const settings = new Settings(browserStore('space-shards.settings'), tuning.sound.defaultVolume);

// On a phone: fire, and thrust with the aiming stick, for the left thumb, and a stick for the right, in the
// side panels' outer bottom corners. A tap on the top band pauses, as Escape does. How the stick steers
// is set in OPTIONS or the pause menu, for play-testing.
if (phone) {
  const touch = new TouchControls(document.body, phoneLook.controls, phoneLook.stick);
  const placing = {
    ...phoneLook.controls,
    wordInset: phoneLook.wordInset,
    letterHalf: tuning.frame.letters.height * phoneLook.controls.letterHalf,
    unitsTall: FRAME_HEIGHT,
  };
  const place = (): void => {
    touch.place(controlSpots(frame.layout, placing));
  };
  frame.fitted.connect(place);
  place();
  touch.setStyle(settings.thrust);
  settings.changed.connect(() => touch.setStyle(settings.thrust));
  touch.fire.connect(() => input.press('fire'));
  touch.fireHeld.connect((on) => input.hold('fire', on));
  touch.thrust.connect((on) => input.hold('up', on));
  controlsHidden.connect(() => touch.releaseAll());
  input.useStick(touch, () => settings.thrust);
  frame.topInfo.addEventListener('pointerdown', () => input.press('pause'));
  // A tap goes full screen and holds the phone sideways, where the browser allows it. Browsers only allow it
  // as a finger lifts, so ask then, and keep asking at each tap until it works.
  if (typeof document.documentElement.requestFullscreen === 'function') {
    const tryFullScreen = (): void => {
      void goFullScreen().then((done) => {
        if (done) window.removeEventListener('pointerup', tryFullScreen);
      });
    };
    window.addEventListener('pointerup', tryFullScreen);
  }
}

/**
 * Fill the whole phone screen, held sideways. Returns whether it went full
 * screen. Browsers that refuse, as iPhones do, keep the page as it is.
 */
async function goFullScreen(): Promise<boolean> {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    return false;
  }
  try {
    const orientation = window.screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> };
    await orientation.lock?.('landscape');
  } catch {
    // Full screen, but free to turn: the page asks to be held sideways if it is turned upright.
  }
  return true;
}

// The play area's letters: the same shape as the frame's, one unit tall, scaled to each text's size.
const width = PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect;
const kit: ScreenKit = {
  font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
  bright: tuning.shell.bright,
  dim: tuning.shell.dim,
  width,
  height: PLAYFIELD_HEIGHT,
};

// Sound starts on the player's first key press or click. The sound effects and the music each
// have their own on and off, and both go through the volume setting.
const loudness = (volume: number): number => (tuning.sound.loudest * volume) / LOUDEST;
const audio = new AudioOut(true, loudness(settings.volume));
audio.listen(window);
const effects = audio.channel(settings.soundOn);
const musicChannel = audio.channel(settings.musicOn);
settings.changed.connect((changed) => {
  effects.enabled = changed.soundOn;
  musicChannel.enabled = changed.musicOn;
  audio.volume = loudness(changed.volume);
});
const sounds = new ShardsSounds(effects, tuning.sound);
const music = new AmbientMusic(musicChannel, tuning.sound.music);

/** The keys and mouse, for the controls screen on a desktop. */
const DESKTOP_CONTROLS = [
  { keys: 'LEFT  RIGHT', does: 'TURN' },
  { keys: 'UP', does: 'THRUST' },
  { keys: 'DOWN', does: 'BRAKE' },
  { keys: 'SPACE', does: 'FIRE' },
  { keys: 'ESC', does: 'PAUSE' },
  { keys: 'WHEEL', does: 'TURN' },
  { keys: 'RIGHT CLICK', does: 'THRUST' },
  { keys: 'LEFT CLICK', does: 'FIRE' },
];

const shell = new Shell({
  kit,
  look: {
    ...tuning.shell,
    // On a phone, menu items are raised buttons, bigger and further apart, so a finger can press them.
    menu: phone ? { ...tuning.shell.menu, ...phoneLook.menu, buttons: phoneLook.buttons } : tuning.shell.menu,
    idleSeconds: idleFromAddress(),
  },
  input,
  frame,
  scene: stage.scene,
  toPlayArea: (point) => stage.toWorld(point),
  store: browserStore('space-shards.high-scores'),
  credits: CREDITS,
  controls: () =>
    !phone
      ? DESKTOP_CONTROLS
      : settings.thrust === 'button'
        ? [
            { keys: 'STICK', does: 'AIM' },
            { keys: 'BLUE BUTTON', does: 'THRUST' },
            { keys: 'GOLD BUTTON', does: 'FIRE' },
            { keys: 'TAP SCORES', does: 'PAUSE' },
          ]
        : [
            { keys: 'STICK', does: 'AIM' },
            { keys: 'STICK TO EDGE', does: 'THRUST' },
            { keys: 'BUTTON', does: 'FIRE' },
            { keys: 'TAP SCORES', does: 'PAUSE' },
          ],
  stickSetting: phone,
  tips: ['SHOOT EVERY ROCK TO CLEAR THE LEVEL', `SAUCERS ARE WORTH ${tuning.play.saucers.score}`],
  version: `V${version}`,
  settings,
  company: 'SHALLIGAMES',
  tagline: 'POWERED BY AI',
  startingLives: tuning.lives.count,
  makeGame: () =>
    makeShardsGame(kit, input, {
      seed: seedFromAddress(),
      celebrateSeconds: CELEBRATE_SECONDS,
      invulnerableLook: invulnerableLook(),
      sounds,
      ...(phone ? { thrustRamp: phoneLook.thrustRamp } : {}),
    }),
  backdrop: new MenuRocks(tuning.menuRocks, {
    rocks: tuning.play.rocks,
    shape: ROCK_SHAPE,
    rockLooks: ROCK_LOOKS,
    saucer: tuning.play.saucers,
    saucerLook: SAUCER_LOOK,
    bounds: { halfWidth: width / 2, halfHeight: PLAYFIELD_HEIGHT / 2 },
  }, seedFromAddress()),
});

// On a phone, a game left for another app pauses, so the player comes back to the pause menu, not a lost ship.
if (phone) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) shell.pause();
  });
}

// A testing aid: with ?debug in the address, tests and play-testers can reach the frame and the shell.
if (new URLSearchParams(window.location.search).has('debug')) {
  (window as Window & { spaceShards?: { frame: ArcadeFrame; shell: Shell; input: Input; stars: StarfieldView } }).spaceShards = { frame, shell, input, stars: starsView };
}

const timer = new Timer();
const drawingBuffer = new Vector2();
/** The play area's size, for the stars, kept between frames. */
const sky = { halfWidth: 1, halfHeight: 1 };
stage.renderer.setAnimationLoop((time) => {
  timer.update(time);
  const seconds = Math.min(timer.getDelta(), MAX_FRAME_SECONDS);
  shell.update(seconds);
  sky.halfWidth = stage.camera.right;
  sky.halfHeight = stage.camera.top;
  stars.update(seconds, sky);
  starsView.update(sky, stage.renderer.getDrawingBufferSize(drawingBuffer).y / PLAYFIELD_HEIGHT);
  // The touch controls show only while a game is being played. As they hide, they let go of everything.
  const playing = shell.screenName === 'game' && !shell.isPaused;
  if (!playing && document.body.classList.contains('playing')) controlsHidden.emit();
  document.body.classList.toggle('playing', playing);
  music.update();
  stage.render();
  canvas.dataset['frames'] = String(Number(canvas.dataset['frames'] ?? 0) + 1);
});
