import { Group } from 'three';
import { Signal } from '../../core/signal';
import type { TextView } from '../text/textView';
import type { Screen, ScreenKit } from './screen';
import { addText } from './text';

/** The words shown while the frame's letters fly in. */
export const READY_WORDS = 'READY PLAYER ONE';

/** READY PLAYER ONE, on one line, shown while the frame's letters fly in. Emits `done` when it is time to play. */
export class ReadyScreen implements Screen {
  readonly object = new Group();
  readonly done = new Signal();
  readonly #texts: TextView[];
  #left: number;

  constructor(kit: ScreenKit, headingHeight: number, seconds: number) {
    this.#left = seconds;
    this.#texts = [addText(kit, this.object, READY_WORDS, headingHeight, 0, kit.bright)];
  }

  update(seconds: number): void {
    if (this.#left <= 0) return;
    this.#left -= seconds;
    if (this.#left <= 0) this.done.emit();
  }

  onAction(): void {}
  onPointerMove(): void {}
  onPointerPress(): void {}

  dispose(): void {
    for (const text of this.#texts) text.dispose();
    this.done.clear();
  }
}
