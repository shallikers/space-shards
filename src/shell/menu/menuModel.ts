/**
 * The rules of a menu: a list of items and which one is chosen. Moving past
 * either end wraps round. It holds no drawing, so it can be tested alone.
 */
export class MenuModel<Id extends string> {
  readonly items: readonly Id[];
  #selected = 0;

  constructor(items: readonly Id[]) {
    if (items.length === 0) throw new Error('A menu needs at least one item');
    this.items = items;
  }

  /** The place of the chosen item, counting from 0. */
  get selectedIndex(): number {
    return this.#selected;
  }

  get selected(): Id {
    const item = this.items[this.#selected];
    if (item === undefined) throw new Error('The menu has lost its chosen item');
    return item;
  }

  /** Move the choice up (-1) or down (+1), wrapping round at the ends. */
  move(step: -1 | 1): void {
    this.#selected = (this.#selected + step + this.items.length) % this.items.length;
  }

  /** Choose the item at a place, for example the one under the mouse. Places outside the list are ignored. */
  select(index: number): void {
    if (Number.isInteger(index) && index >= 0 && index < this.items.length) this.#selected = index;
  }
}
