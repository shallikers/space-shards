import type { Group } from 'three';
import type { Action } from '../../core/input';
import { SelectableList, type ListLook } from './selectableList';
import type { PlayAreaPoint, ScreenKit } from './screen';

/**
 * A single BACK item at the foot of a screen, chosen and glowing. Select,
 * Escape or a click on it all mean "go back".
 */
export class BackButton {
  readonly #list: SelectableList<'back'>;
  readonly #height: number;

  constructor(kit: ScreenKit, look: ListLook, parent: Group) {
    this.#height = look.itemHeight * 0.75;
    this.#list = new SelectableList(kit, { ...look, itemHeight: this.#height }, [{ id: 'back', label: 'BACK' }]);
    this.#list.object.position.y = -kit.height / 2 + look.itemHeight * 0.9;
    parent.add(this.#list.object);
  }

  /** Where the button's top edge is, so content can stay above it. */
  get top(): number {
    return this.#list.object.position.y + this.#height;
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
