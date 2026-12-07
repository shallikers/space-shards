import { Group } from 'three';
import type { Action } from '../../core/input';
import { Signal } from '../../core/signal';
import { SelectableList, type ListLook } from './selectableList';
import type { PlayAreaPoint, Screen, ScreenKit } from './screen';

export type MenuChoice = 'start' | 'scores' | 'options' | 'controls' | 'credits';

const ITEMS: readonly { id: MenuChoice; label: string }[] = [
  { id: 'start', label: 'START' },
  { id: 'scores', label: 'HIGH SCORES' },
  { id: 'options', label: 'OPTIONS' },
  { id: 'controls', label: 'CONTROLS' },
  { id: 'credits', label: 'CREDITS' },
];

/** The main menu. It emits `chosen` when the player picks an item. */
export class MenuScreen implements Screen {
  readonly object = new Group();
  readonly chosen = new Signal<MenuChoice>();
  readonly #list: SelectableList<MenuChoice>;

  constructor(kit: ScreenKit, look: ListLook) {
    this.#list = new SelectableList(kit, look, ITEMS);
    this.object.add(this.#list.object);
  }

  update(seconds: number): void {
    this.#list.update(seconds);
  }

  onAction(action: Action): void {
    if (action === 'up') this.#list.model.move(-1);
    else if (action === 'down') this.#list.model.move(1);
    else if (action === 'select') this.chosen.emit(this.#list.model.selected);
  }

  onPointerMove(point: PlayAreaPoint): void {
    const index = this.#list.itemAt(point);
    if (index !== null) this.#list.model.select(index);
  }

  onPointerPress(point: PlayAreaPoint): void {
    const index = this.#list.itemAt(point);
    if (index === null) return;
    this.#list.model.select(index);
    this.chosen.emit(this.#list.model.selected);
  }

  dispose(): void {
    this.#list.dispose();
    this.chosen.clear();
  }
}
