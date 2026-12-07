import type { Group } from 'three';
import type { Action } from '../../core/input';
import { buttonReach } from './buttonPlate';
import { SelectableList, type ListLook } from './selectableList';
import type { PlayAreaPoint, ScreenKit } from './screen';

/**
 * A single BACK item at the foot of a screen, chosen and glowing. Select,
 * Escape or a click on it all mean "go back".
 */
export class BackButton {
  readonly #list: SelectableList<'back'>;
  /** How far the button reaches above its middle. */
  readonly #reach: number;

  constructor(kit: ScreenKit, look: ListLook, parent: Group) {
    const height = look.itemHeight * 0.75;
    this.#list = new SelectableList(kit, { ...look, itemHeight: height }, [{ id: 'back', label: 'BACK' }]);
    // On a phone, BACK sits on a raised button, which must clear the play area's bottom edge.
    const plateReach = look.buttons ? buttonReach(look.itemSpacing * look.buttons.height, look.buttons) : 0;
    this.#reach = Math.max(height, plateReach);
    this.#list.object.position.y = -kit.height / 2 + Math.max(look.itemHeight * 0.9, plateReach + height * 0.2);
    parent.add(this.#list.object);
  }

  /** Where the button's top edge is, so content can stay above it. */
  get top(): number {
    return this.#list.object.position.y + this.#reach;
  }

  update(seconds: number): void {
    this.#list.update(seconds);
  }

  /** True if the action means go back. */
  wantsBack(action: Action): boolean {
    return action === 'select' || action === 'back';
  }

  /** True if the point is on the button. */
  isAt(point: PlayAreaPoint): boolean {
    return this.#list.itemAt(point) !== null;
  }

  dispose(): void {
    this.#list.dispose();
  }
}
