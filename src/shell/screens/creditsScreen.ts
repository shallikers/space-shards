import { Group, Plane, Vector3 } from 'three';
import type { Action } from '../../core/input';
import { Signal } from '../../core/signal';
import type { TextView } from '../text/textView';
import { BackButton } from './backButton';
import type { ListLook } from './selectableList';
import type { PlayAreaPoint, Screen, ScreenKit } from './screen';
import { addText } from './text';

/** One line of the credits. Headings are dim, other lines bright. An empty line is a gap. */
export interface CreditLine {
  readonly text: string;
  readonly heading?: boolean;
}

export interface CreditsLook {
  readonly lineHeight: number;
  readonly lineSpacing: number;
  readonly scrollSpeed: number;
  readonly menu: ListLook;
}

/**
 * The credits, scrolling slowly up the play area like the end of a film, and
 * starting again from the bottom when they have gone. Emits `back` when the
 * player goes back, and `rolled` each time the credits have scrolled past.
 */
export class CreditsScreen implements Screen {
  readonly object = new Group();
  readonly back = new Signal();
  readonly rolled = new Signal();
  readonly #roll = new Group();
  readonly #texts: TextView[] = [];
  readonly #button: BackButton | null;
  readonly #look: CreditsLook;
  readonly #start: number;
  readonly #end: number;

  /** @param bottom The lowest the credits show, in play-area units. Lower lines are hidden. */
  constructor(kit: ScreenKit, look: CreditsLook, lines: readonly CreditLine[], withBack: boolean, bottom = -kit.height / 2) {
    this.#look = look;
    this.#button = withBack ? new BackButton(kit, look.menu, this.object) : null;
    const floor = this.#button ? this.#button.top + look.lineHeight : bottom;
    // Keep the scrolling lines between the floor and the top of the play area.
    const clip = [new Plane(new Vector3(0, 1, 0), -floor), new Plane(new Vector3(0, -1, 0), kit.height / 2)];
    lines.forEach((line, i) => {
      if (line.text === '') return;
      const text = addText(kit, this.#roll, line.text, look.lineHeight, -i * look.lineSpacing, line.heading ? kit.dim : kit.bright);
      text.setClipping(clip);
      this.#texts.push(text);
    });
    this.object.add(this.#roll);
    this.#start = floor - look.lineHeight;
    this.#end = kit.height / 2 + look.lineHeight + (lines.length - 1) * look.lineSpacing;
    this.#roll.position.y = this.#start;
  }

  update(seconds: number): void {
    this.#button?.update(seconds);
    this.#roll.position.y += this.#look.scrollSpeed * seconds;
    if (this.#roll.position.y > this.#end) {
      this.#roll.position.y = this.#start;
      this.rolled.emit();
    }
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
    this.rolled.clear();
  }
}
