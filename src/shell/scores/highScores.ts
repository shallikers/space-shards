/** One line of the high score table. */
export interface HighScore {
  readonly initials: string;
  readonly score: number;
}

/** Where the table is kept between visits. The browser's local storage in the game, a stand-in in tests. */
export interface ScoreStore {
  load(): string | null;
  save(text: string): void;
}

/**
 * The high score table: a fixed number of places, best first. It holds no
 * drawing and no storage of its own, so it can be tested alone.
 */
export class HighScoreTable {
  readonly places: number;
  #entries: HighScore[];

  constructor(starting: readonly HighScore[], places: number) {
    this.places = places;
    this.#entries = sortScores(starting).slice(0, places);
  }

  get entries(): readonly HighScore[] {
    return this.#entries;
  }

  /** True if the score would earn a place in the table. */
  qualifies(score: number): boolean {
    if (score <= 0) return false;
    if (this.#entries.length < this.places) return true;
    const lowest = this.#entries[this.#entries.length - 1];
    return lowest === undefined || score > lowest.score;
  }

  /**
   * Add a score, if it earns a place. Returns its place, counting from 0, or
   * null if it did not earn one. A new score goes below an equal older one.
   */
  add(entry: HighScore): number | null {
    if (!this.qualifies(entry.score)) return null;
    const clean = { initials: cleanInitials(entry.initials), score: Math.floor(entry.score) };
    let place = this.#entries.findIndex((existing) => clean.score > existing.score);
    if (place === -1) place = this.#entries.length;
    this.#entries.splice(place, 0, clean);
    this.#entries = this.#entries.slice(0, this.places);
    return place;
  }

  /** The table as text, for storage. */
  toText(): string {
    return JSON.stringify(this.#entries);
  }

  /**
   * Read a table from storage. Anything unreadable or damaged falls back to
   * the starting scores, so a bad save never stops the game.
   */
  static fromStore(store: ScoreStore, starting: readonly HighScore[], places: number): HighScoreTable {
    const saved = parseScores(store.load());
    return new HighScoreTable(saved ?? starting, places);
  }
}

/** Three capital letters. Anything else is replaced, so the table always lines up. */
export function cleanInitials(text: string): string {
  return (text.toUpperCase().replace(/[^A-Z]/g, '') + 'AAA').slice(0, 3);
}

function sortScores(scores: readonly HighScore[]): HighScore[] {
  return [...scores].sort((a, b) => b.score - a.score);
}

function parseScores(text: string | null): HighScore[] | null {
  if (text === null) return null;
  try {
    const data: unknown = JSON.parse(text);
    if (!Array.isArray(data)) return null;
    const scores: HighScore[] = [];
    for (const item of data) {
      if (typeof item !== 'object' || item === null) return null;
      const { initials, score } = item as Record<string, unknown>;
      if (typeof initials !== 'string' || typeof score !== 'number' || !Number.isFinite(score) || score < 0) return null;
      scores.push({ initials: cleanInitials(initials), score: Math.floor(score) });
    }
    return scores.length > 0 ? scores : null;
  } catch {
    return null;
  }
}

/** Keep the table in the browser's local storage. Falls back to keeping nothing if storage is blocked. */
export function browserStore(key: string): ScoreStore {
  return {
    load(): string | null {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    save(text: string): void {
      try {
        window.localStorage.setItem(key, text);
      } catch {
        // Storage can be blocked, for example in a private window. The scores then last until the page closes.
      }
    },
  };
}
