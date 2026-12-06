import { Group } from 'three';
import type { HighScore } from '../scores/highScores';
import type { TextView } from '../text/textView';
import { CreditsScreen, type CreditLine, type CreditsLook } from './creditsScreen';
import { HighScoresScreen, type HighScoresLook } from './highScoresScreen';
import type { Screen, ScreenKit } from './screen';
import { addText } from './text';

export interface AttractLook {
  readonly highScoresSeconds: number;
  readonly blinkSeconds: number;
  /** The share of each blink that PRESS ANY KEY is showing. */
  readonly blinkOnShare: number;
  readonly noteHeight: number;
}

/**
 * Attract mode: what the cabinet shows when nobody is playing. The high
 * scores and the credits take turns, with PRESS ANY KEY blinking below. The
 * shell leaves attract mode on any key or click.
 */
export class AttractScreen implements Screen {
  readonly object = new Group();
  readonly #kit: ScreenKit;
  readonly #look: AttractLook;
  readonly #scoresLook: HighScoresLook;
  readonly #creditsLook: CreditsLook;
  readonly #entries: readonly HighScore[];
  readonly #credits: readonly CreditLine[];
  readonly #note: TextView;
  #showing: Screen;
  #timer = 0;
  #clock = 0;

  constructor(
    kit: ScreenKit,
    look: AttractLook,
    scoresLook: HighScoresLook,
    creditsLook: CreditsLook,
    entries: readonly HighScore[],
    credits: readonly CreditLine[],
  ) {
    this.#kit = kit;
    this.#look = look;
    this.#scoresLook = scoresLook;
    this.#creditsLook = creditsLook;
    this.#entries = entries;
    this.#credits = credits;
    this.#note = addText(kit, this.object, 'PRESS ANY KEY', look.noteHeight, -kit.height / 2 + look.noteHeight * 1.4, kit.bright);
    this.#note.object.position.z = 1;
    this.#showing = this.#makeScores();
    this.object.add(this.#showing.object);
  }

  update(seconds: number): void {
    this.#clock += seconds;
    this.#note.object.visible = this.#clock % this.#look.blinkSeconds < this.#look.blinkSeconds * this.#look.blinkOnShare;
    this.#timer += seconds;
    if (this.#showing instanceof HighScoresScreen && this.#timer >= this.#look.highScoresSeconds) {
      this.#show(this.#makeCredits());
    }
    this.#showing.update(seconds);
  }

  // Attract mode ends on any key or click, which the shell handles.
  onAction(): void {}
  onPointerMove(): void {}
  onPointerPress(): void {}

  dispose(): void {
    this.#showing.dispose();
    this.#note.dispose();
  }

  #show(next: Screen): void {
    this.object.remove(this.#showing.object);
    this.#showing.dispose();
    this.#showing = next;
    this.object.add(next.object);
    this.#timer = 0;
  }

  #makeScores(): HighScoresScreen {
    return new HighScoresScreen(this.#kit, this.#scoresLook, this.#entries, null, false);
  }

  #makeCredits(): CreditsScreen {
    const bottom = -this.#kit.height / 2 + this.#look.noteHeight * 2.8;
    const credits = new CreditsScreen(this.#kit, this.#creditsLook, this.#credits, false, bottom);
    // Once the credits have rolled past, show the high scores again.
    credits.rolled.connect(() => queueMicrotask(() => this.#show(this.#makeScores())));
    return credits;
  }
}
