import { Signal } from '../core/signal';
import type { ScoreStore } from './scores/highScores';

/** The loudest volume step. Volume runs from 0, silent, to this. */
export const LOUDEST = 10;

/** The settings as saved. */
interface Saved {
  readonly soundOn: boolean;
  readonly musicOn: boolean;
  readonly volume: number;
}

/**
 * The player's settings: sound effects on or off, music on or off, and the
 * volume, in steps from 0 to LOUDEST. They are saved in the browser, so they
 * last between visits. This holds no drawing.
 */
export class Settings {
  /** A setting changed. */
  readonly changed = new Signal<Settings>();
  #saved: Saved;
  readonly #store: ScoreStore;

  /**
   * Read the settings from a store. Missing or damaged settings fall back to
   * the defaults: sound and music on, at the default volume.
   */
  constructor(store: ScoreStore, defaultVolume = 7) {
    this.#store = store;
    const defaults: Saved = { soundOn: true, musicOn: true, volume: defaultVolume };
    let found: Partial<Record<keyof Saved, unknown>> = {};
    try {
      const parsed: unknown = JSON.parse(store.load() ?? '{}');
      if (typeof parsed === 'object' && parsed !== null) found = parsed;
    } catch {
      // Damaged settings: keep the defaults.
    }
    const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);
    const volume = typeof found.volume === 'number' && Number.isFinite(found.volume) ? Math.round(found.volume) : defaults.volume;
    this.#saved = {
      soundOn: flag(found.soundOn, defaults.soundOn),
      musicOn: flag(found.musicOn, defaults.musicOn),
      volume: Math.max(0, Math.min(LOUDEST, volume)),
    };
  }

  /** Whether the sound effects are on. */
  get soundOn(): boolean {
    return this.#saved.soundOn;
  }

  get musicOn(): boolean {
    return this.#saved.musicOn;
  }

  /** The volume, in steps from 0 to LOUDEST. */
  get volume(): number {
    return this.#saved.volume;
  }

  /** Turn the sound effects on or off, save it, and tell anyone listening. */
  setSound(on: boolean): void {
    this.#change({ soundOn: on });
  }

  setMusic(on: boolean): void {
    this.#change({ musicOn: on });
  }

  /** Set the volume, kept within 0 to LOUDEST. */
  setVolume(volume: number): void {
    this.#change({ volume: Math.max(0, Math.min(LOUDEST, Math.round(volume))) });
  }

  #change(change: Partial<Saved>): void {
    this.#saved = { ...this.#saved, ...change };
    this.#store.save(JSON.stringify(this.#saved));
    this.changed.emit(this);
  }
}
