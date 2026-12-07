import { Group } from 'three';
import type { Action } from '../../core/input';
import { Signal } from '../../core/signal';
import type { TextView } from '../text/textView';
import { BackButton } from './backButton';
import type { ListLook } from './selectableList';
import type { PlayAreaPoint, Screen, ScreenKit } from './screen';
import { addText } from './text';

/** One control: the keys, and what they do. Each game supplies its own. */
export interface ControlLine {
  readonly keys: string;
  readonly does: string;
}

export interface ControlsLook {
  readonly headingHeight: number;
  /** Height of each line's letters, and the distance from one line to the next. */
  readonly lineHeight: number;
  readonly lineSpacing: number;
  /** How far apart the keys and what they do sit, either side of the middle. */
  readonly gap: number;
  /** Height of the tips' letters. */
  readonly tipHeight: number;
  readonly menu: ListLook;
}

/**
 * How to play: each key on the left, dim, and what it does on the right,
 * bright, with any tips below. Escape or BACK returns to the menu.
 */
export class ControlsScreen implements Screen {
  readonly object = new Group();
  readonly back = new Signal();
  readonly #texts: TextView[] = [];
  readonly #button: BackButton;

  constructor(kit: ScreenKit, look: ControlsLook, controls: readonly ControlLine[], tips: readonly string[]) {
    this.#button = new BackButton(kit, look.menu, this.object);
    const top = kit.height / 2 - look.headingHeight * 2;
    this.#texts.push(addText(kit, this.object, 'CONTROLS', look.headingHeight, top, kit.bright));
    const first = top - look.headingHeight * 1.6;
    // With many controls, the lines shrink and close up, so the last tip still clears BACK.
    const fit = Math.min(1, controlsFit(first, this.#button.top, look, controls.length, tips.length));
    const spacing = look.lineSpacing * fit;
    controls.forEach(({ keys, does }, i) => {
      const y = first - i * spacing;
      this.#texts.push(addText(kit, this.object, keys, look.lineHeight * fit, y, kit.dim, 'right', -look.gap / 2));
      this.#texts.push(addText(kit, this.object, does, look.lineHeight * fit, y, kit.bright, 'left', look.gap / 2));
    });
    const tipsTop = first - (controls.length + 0.5) * spacing;
    tips.forEach((tip, i) => {
      this.#texts.push(addText(kit, this.object, tip, look.tipHeight * fit, tipsTop - i * spacing * 0.8, kit.dim));
    });
  }

  /** Where the lowest tip's letters reach down to. For tests. */
  static lowest(kit: { readonly height: number }, look: ControlsLook, buttonTop: number, lines: number, tips: number): number {
    const top = kit.height / 2 - look.headingHeight * 2;
    const first = top - look.headingHeight * 1.6;
    const fit = Math.min(1, controlsFit(first, buttonTop, look, lines, tips));
    const spacing = look.lineSpacing * fit;
    const lastTip = first - (lines + 0.5) * spacing - Math.max(0, tips - 1) * spacing * 0.8;
    return lastTip - (look.tipHeight * fit) / 2;
  }

  update(seconds: number): void {
    this.#button.update(seconds);
  }

  onAction(action: Action): void {
    if (this.#button.wantsBack(action)) this.back.emit();
  }

  onPointerMove(): void {}

  onPointerPress(point: PlayAreaPoint): void {
    if (this.#button.isAt(point)) this.back.emit();
  }

  dispose(): void {
    for (const text of this.#texts) text.dispose();
    this.#button.dispose();
    this.back.clear();
  }
}

/**
 * How much to shrink the lines so they and the tips fit between the first
 * line and BACK, with half a line's gap above BACK: 1 or more if they fit as
 * they are.
 */
function controlsFit(first: number, buttonTop: number, look: ControlsLook, lines: number, tips: number): number {
  const room = first - buttonTop - look.lineSpacing * 0.5;
  const needed = (lines + 0.5) * look.lineSpacing + Math.max(0, tips - 1) * look.lineSpacing * 0.8 + look.tipHeight / 2;
  return needed > 0 ? room / needed : 1;
}
