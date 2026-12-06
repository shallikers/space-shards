import { Timer } from 'three';
import { randomSeed } from './core/random';
import { Stage } from './core/stage';
import { Asteroid } from './game/asteroid/asteroid';
import { AsteroidView } from './game/asteroid/asteroidView';
import { makeFrameRocks } from './game/asteroid/frameRocks';
import { ArcadeFrame } from './shell/frame/arcadeFrame';
import { tuning } from './tuning';

/** The longest step the game takes in one frame, so a paused tab does not jump on return. */
const MAX_FRAME_SECONDS = 0.1;

/** Use ?seed=42 in the address to see a particular rock. Otherwise each visit gets a new one. */
function seedFromAddress(): number {
  const text = new URLSearchParams(window.location.search).get('seed');
  if (text !== null && /^\d+$/.test(text)) return Number(text) >>> 0;
  return randomSeed();
}

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('The page has no #game canvas');

// The frame goes first, so the canvas already has its play-area size when the stage starts.
const { rocks, rockColour, rockDriftSpeed, ...frameLook } = tuning.frame;
const frame = new ArcadeFrame(document.body, canvas, {
  leftWord: 'SPACE',
  rightWord: 'SHARDS',
  screen: tuning.screen,
  ...frameLook,
  riders: makeFrameRocks(rocks, tuning.rock, rockColour),
  driftSpeed: rockDriftSpeed,
});
// The letters fly in as the game starts, then pulse slowly. Later, the game will trigger these:
// the fly-in when the player is told to get ready, and the pulse while the player is playing.
frame.flyIn();
frame.setPulsing(true);

// A testing aid: with ?debug in the address, tests and play-testers can make the frame fly in or shake.
if (new URLSearchParams(window.location.search).has('debug')) {
  (window as Window & { spaceShards?: { frame: ArcadeFrame } }).spaceShards = { frame };
}
const stage = new Stage(canvas);
const asteroid = new Asteroid(seedFromAddress(), { ...tuning.rock, radius: tuning.rock.largeRadius });
const view = new AsteroidView(asteroid);
stage.scene.add(view.object);

// Recorded on the page so tests and play-testers can see which rock is showing.
canvas.dataset['seed'] = String(asteroid.seed);

const timer = new Timer();
stage.renderer.setAnimationLoop((time) => {
  timer.update(time);
  asteroid.update(Math.min(timer.getDelta(), MAX_FRAME_SECONDS));
  view.update();
  stage.render();
  canvas.dataset['frames'] = String(Number(canvas.dataset['frames'] ?? 0) + 1);
});
