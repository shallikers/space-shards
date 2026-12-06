import { Group } from 'three';
import type { Action } from '../../core/input';
import { Signal } from '../../core/signal';
import { InitialsEntry } from '../scores/initialsEntry';
import type { TextView } from '../text/textView';
import type { ListLook } from './selectableList';
import type { PlayAreaPoint, Screen, ScreenKit } from './screen';
import { addText } from './text';

export interface InitialsLook {
  readonly headingHeight: number;
  readonly noteHeight: number;
  readonly menu: ListLook;
}

/**
 * Entering three initials for a new high score. The letter being changed
 * glows, pulses and tips forward, like a chosen menu item.
 *
 * Keyboard: up and down change the letter, Space, Return or right move on,
 * left moves back. Mouse: click a letter to change it, its top half for the
 * next letter and its bottom half for the one before, and click END to finish.
 * Emits `entered` with the initials.
 */
export class InitialsScreen implements Screen {
  readonly object = new Group();
  readonly entered = new Signal<string>();
  readonly #kit: ScreenKit;
  readonly #look: InitialsLook;
  readonly #entry = new InitialsEntry();
  readonly #texts: TextView[] = [];
  readonly #letters = new Group();
  #letterViews: TextView[] = [];
  readonly #end: TextView;
  #shownInitials = '';
  #clock = 0;
  readonly #size: number;
  readonly #spacing: number;
  readonly #endY: number;

  constructor(kit: ScreenKit, look: InitialsLook, score: number) {
    this.#kit = kit;
    this.#look = look;
    this.#size = look.menu.itemHeight * 2;
    this.#spacing = this.#size * 1.3;
    const top = kit.height / 2;
    this.#texts.push(
      addText(kit, this.object, 'NEW HIGH SCORE', look.headingHeight, top - look.headingHeight * 1.5, kit.bright),
      addText(kit, this.object, String(score), look.headingHeight, top - look.headingHeight * 3.2, kit.bright),
      addText(kit, this.object, 'ENTER YOUR INITIALS', look.noteHeight, top - look.headingHeight * 4.8, kit.dim),
    );
    this.object.add(this.#letters);
    this.#endY = -kit.height / 2 + look.menu.itemHeight * 2;
    this.#end = addText(kit, this.object, 'END', look.menu.itemHeight * 0.75, this.#endY, kit.dim);
    this.#rebuild();
  }

  update(seconds: number): void {
    this.#clock += seconds;
    if (this.#entry.initials !== this.#shownInitials) this.#rebuild();
    const { pulseAmount, pulseSeconds, tip } = this.#look.menu;
    this.#letterViews.forEach((view, i) => {
      const chosen = i === this.#entry.current;
      view.setPaint(chosen ? this.#kit.bright : this.#kit.dim);
      view.object.rotation.x = chosen ? -tip : 0;
      const pulse = chosen ? 1 + pulseAmount * Math.sin((this.#clock / pulseSeconds) * Math.PI * 2) : 1;
      view.object.scale.setScalar(this.#size * pulse);
    });
  }

  onAction(action: Action): void {
    if (action === 'up') this.#entry.change(1);
    else if (action === 'down') this.#entry.change(-1);
    else if (action === 'left') this.#entry.back();
    else if (action === 'select' || action === 'right') this.#entry.next();
    this.#finishIfDone();
  }

  onPointerMove(): void {}

  onPointerPress(point: PlayAreaPoint): void {
    if (Math.abs(point.y - this.#endY) < this.#look.menu.itemHeight && Math.abs(point.x) < this.#look.menu.itemHeight * 2) {
      this.entered.emit(this.#entry.initials);
      return;
    }
    const index = Math.round(point.x / this.#spacing) + 1;
    if (index < 0 || index > 2 || Math.abs(point.y) > this.#size) return;
    if (index !== this.#entry.current) {
      this.#entry.pick(index);
      return;
    }
    this.#entry.change(point.y >= 0 ? 1 : -1);
  }

  dispose(): void {
    for (const text of [...this.#texts, ...this.#letterViews, this.#end]) text.dispose();
    this.entered.clear();
  }

  /** Remake the three letters after one changes. */
  #rebuild(): void {
    for (const view of this.#letterViews) {
      this.#letters.remove(view.object);
      view.dispose();
    }
    this.#letterViews = [...this.#entry.initials].map((letter, i) =>
      addText(this.#kit, this.#letters, letter, this.#size, 0, this.#kit.dim, 'centre', (i - 1) * this.#spacing),
    );
    this.#shownInitials = this.#entry.initials;
  }

  #finishIfDone(): void {
    if (this.#entry.done) this.entered.emit(this.#entry.initials);
  }
}
