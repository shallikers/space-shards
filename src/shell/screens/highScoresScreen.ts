import { Group } from 'three';
import type { Action } from '../../core/input';
import { Signal } from '../../core/signal';
import type { HighScore } from '../scores/highScores';
import type { TextView } from '../text/textView';
import { BackButton } from './backButton';
import type { ListLook } from './selectableList';
import type { PlayAreaPoint, Screen, ScreenKit } from './screen';
import { addText } from './text';

export interface HighScoresLook {
  readonly headingHeight: number;
  readonly tableHeight: number;
  readonly menu: ListLook;
}

/**
 * The high score table. One line per place: its number, initials and score,
 * in columns. A newly entered score can be shown bright, with the rest dim.
 * Without a BACK button, as in attract mode, it only shows the table.
 */
export class HighScoresScreen implements Screen {
  readonly object = new Group();
  readonly back = new Signal();
  readonly #texts: TextView[] = [];
  readonly #button: BackButton | null;

  /**
   * @param highlight The place of a newly entered score, to show bright. Null shows every line bright.
   * @param withBack Whether to show a BACK button.
   */
  constructor(kit: ScreenKit, look: HighScoresLook, entries: readonly HighScore[], highlight: number | null, withBack: boolean) {
    const top = kit.height / 2;
    this.#texts.push(addText(kit, this.object, 'HIGH SCORES', look.headingHeight, top - look.headingHeight * 1.3, kit.bright));
    const first = top - look.headingHeight * 2.8;
    const spacing = look.tableHeight * 1.45;
    entries.forEach((entry, i) => {
      const line = `${String(i + 1).padStart(2, ' ')}. ${entry.initials}  ${String(entry.score).padStart(6, ' ')}`;
      const paint = highlight === null || highlight === i ? kit.bright : kit.dim;
      this.#texts.push(addText(kit, this.object, line, look.tableHeight, first - i * spacing, paint));
    });
    this.#button = withBack ? new BackButton(kit, look.menu, this.object) : null;
  }

  update(seconds: number): void {
    this.#button?.update(seconds);
  }

  onAction(action: Action): void {
    if (this.#button?.wantsBack(action)) this.back.emit();
  }

  onPointerMove(): void {}

  onPointerPress(point: PlayAreaPoint): void {
    if (this.#button?.isAt(point)) this.back.emit();
  }

  dispose(): void {
    for (const text of this.#texts) text.dispose();
    this.#button?.dispose();
    this.back.clear();
  }
}
