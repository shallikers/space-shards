import { Group } from 'three';
import type { Action } from '../../core/input';
import { Signal } from '../../core/signal';
import type { Settings } from '../settings';
import { addText } from './text';
import { SelectableList, type ListLook } from './selectableList';
import type { PlayAreaPoint, Screen, ScreenKit } from './screen';
import type { TextView } from '../text/textView';

type OptionId = 'sound' | 'back';

/**
 * The options screen: SOUND ON or OFF, and BACK. Choosing the sound item
 * switches it. Escape or BACK returns to the menu.
 */
export class OptionsScreen implements Screen {
  readonly object = new Group();
  readonly back = new Signal();
  readonly #kit: ScreenKit;
  readonly #look: ListLook;
  readonly #settings: Settings;
  readonly #heading: TextView;
  #list: SelectableList<OptionId>;

  constructor(kit: ScreenKit, look: ListLook & { readonly headingHeight: number }, settings: Settings) {
    this.#kit = kit;
    this.#look = look;
    this.#settings = settings;
    this.#heading = addText(kit, this.object, 'OPTIONS', look.headingHeight, kit.height / 2 - look.headingHeight * 2, kit.bright);
    this.#list = this.#makeList(0);
  }

  /** The list, rebuilt when the sound item's words change, keeping the same item chosen. */
  #makeList(chosen: number): SelectableList<OptionId> {
    const list = new SelectableList<OptionId>(this.#kit, this.#look, [
      { id: 'sound', label: this.#settings.soundOn ? 'SOUND ON' : 'SOUND OFF' },
      { id: 'back', label: 'BACK' },
    ]);
    list.model.select(chosen);
    list.update(0);
    this.object.add(list.object);
    return list;
  }

  #choose(): void {
    if (this.#list.model.selected === 'back') {
      this.back.emit();
      return;
    }
    this.#settings.setSound(!this.#settings.soundOn);
    const chosen = this.#list.model.selectedIndex;
    this.object.remove(this.#list.object);
    this.#list.dispose();
    this.#list = this.#makeList(chosen);
  }

  update(seconds: number): void {
    this.#list.update(seconds);
  }

  onAction(action: Action): void {
    if (action === 'up') this.#list.model.move(-1);
    else if (action === 'down') this.#list.model.move(1);
    else if (action === 'select') this.#choose();
    else if (action === 'back') this.back.emit();
  }

  onPointerMove(point: PlayAreaPoint): void {
    const index = this.#list.itemAt(point);
    if (index !== null) this.#list.model.select(index);
  }

  onPointerPress(point: PlayAreaPoint): void {
    const index = this.#list.itemAt(point);
    if (index === null) return;
    this.#list.model.select(index);
    this.#choose();
  }

  dispose(): void {
    this.#list.dispose();
    this.#heading.dispose();
    this.back.clear();
  }
}
