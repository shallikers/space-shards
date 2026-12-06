import { Group } from 'three';
import type { Action } from '../core/input';
import { Signal } from '../core/signal';
import type { TextView } from '../shell/text/textView';
import type { GameScene } from '../shell/shell';
import type { ScreenKit } from '../shell/screens/screen';
import { addText } from '../shell/screens/text';
import { Asteroid, type AsteroidSettings } from './asteroid/asteroid';
import { AsteroidView } from './asteroid/asteroidView';

/**
 * A stand-in for the game, until the real game scene is built. It shows the
 * spinning rock. Space or a click scores 1,000 points, so the score and the
 * high score table can be tried. Escape ends the game.
 */
export class PlaceholderGame implements GameScene {
  readonly object = new Group();
  readonly scoreChanged = new Signal<number>();
  readonly ended = new Signal<number>();
  readonly #rock: Asteroid;
  readonly #view: AsteroidView;
  readonly #hint: TextView;
  #score = 0;
  #over = false;

  constructor(kit: ScreenKit, seed: number, rockSettings: AsteroidSettings, noteHeight: number) {
    this.#rock = new Asteroid(seed, rockSettings);
    this.#view = new AsteroidView(this.#rock);
    this.object.add(this.#view.object);
    this.#hint = addText(kit, this.object, 'SPACE TO SCORE   ESC TO END', noteHeight, -kit.height / 2 + noteHeight * 1.5, kit.dim);
  }

  update(seconds: number): void {
    this.#rock.update(seconds);
    this.#view.update();
  }

  onAction(action: Action): void {
    if (action === 'select') this.#addPoints();
    else if (action === 'back') this.#end();
  }

  onPointerMove(): void {}

  onPointerPress(): void {
    this.#addPoints();
  }

  dispose(): void {
    this.#view.dispose();
    this.#hint.dispose();
    this.scoreChanged.clear();
    this.ended.clear();
  }

  #addPoints(): void {
    if (this.#over) return;
    this.#score += 1000;
    this.scoreChanged.emit(this.#score);
  }

  #end(): void {
    if (this.#over) return;
    this.#over = true;
    this.ended.emit(this.#score);
  }
}
