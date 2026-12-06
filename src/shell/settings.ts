import { Signal } from '../core/signal';
import type { ScoreStore } from './scores/highScores';

/**
 * The player's settings, such as sound on or off. They are saved in the
 * browser, so they last between visits. This holds no drawing.
 */
export class Settings {
  /** A setting changed. */
  readonly changed = new Signal<Settings>();
  #soundOn: boolean;
  readonly #store: ScoreStore;

  /** Read the settings from a store. Missing or damaged settings fall back to the defaults: sound on. */
  constructor(store: ScoreStore) {
    this.#store = store;
    this.#soundOn = true;
    try {
      const saved: unknown = JSON.parse(store.load() ?? '{}');
      if (typeof saved === 'object' && saved !== null && 'soundOn' in saved && typeof saved.soundOn === 'boolean') {
        this.#soundOn = saved.soundOn;
      }
    } catch {
      // Damaged settings: keep the defaults.
    }
  }

  get soundOn(): boolean {
    return this.#soundOn;
  }

  /** Turn the sound on or off, save it, and tell anyone listening. */
  setSound(on: boolean): void {
    this.#soundOn = on;
    this.#store.save(JSON.stringify({ soundOn: on }));
    this.changed.emit(this);
  }
}
