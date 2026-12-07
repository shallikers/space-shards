import { Group } from 'three';
import type { Action } from '../../core/input';
import { Signal } from '../../core/signal';
import type { Settings } from '../settings';
import { addText } from './text';
import type { ListLook } from './selectableList';
import type { PlayAreaPoint, Screen, ScreenKit } from './screen';
import { SettingsList } from './settingsList';
import type { TextView } from '../text/textView';

/**
 * The options screen: SOUND ON or OFF, MUSIC ON or OFF, VOLUME, and BACK.
 * See SettingsList for how each works. Escape or BACK returns to the menu.
 */
export class OptionsScreen implements Screen {
  readonly object = new Group();
  readonly back = new Signal();
  readonly #heading: TextView;
  readonly #list: SettingsList<'back'>;

  /** @param stick Whether to offer how the phone thrusts. */
  constructor(kit: ScreenKit, look: ListLook & { readonly headingHeight: number }, settings: Settings, stick = false) {
    const headingY = kit.height / 2 - look.headingHeight * 2;
    this.#heading = addText(kit, this.object, 'OPTIONS', look.headingHeight, headingY, kit.bright);
    this.#list = new SettingsList(kit, look, settings, { after: [{ id: 'back', label: 'BACK' }], stick });
    // A list that would reach the heading, as the phone's larger buttons do, moves down to the middle of the room below it.
    const headingBottom = headingY - look.headingHeight / 2;
    if (this.#list.top > headingBottom) this.#list.object.position.y = (headingBottom - kit.height / 2) / 2;
    this.object.add(this.#list.object);
  }

  update(seconds: number): void {
    this.#list.update(seconds);
  }

  onAction(action: Action): void {
    if (action === 'back' || this.#list.onAction(action) === 'back') this.back.emit();
  }

  /** The heading's bottom, and the list's top and middle, for tests. */
  get gap(): { headingBottom: number; listTop: number; listMiddle: number } {
    const listMiddle = this.#list.object.position.y;
    return { headingBottom: this.#heading.object.position.y - this.#heading.object.scale.y / 2, listTop: listMiddle + this.#list.top, listMiddle };
  }

  onPointerMove(point: PlayAreaPoint): void {
    this.#list.onPointerMove(this.#inList(point));
  }

  onPointerPress(point: PlayAreaPoint): void {
    if (this.#list.onPointerPress(this.#inList(point)) === 'back') this.back.emit();
  }

  /** A point measured from the list's middle, which may sit below the screen's. */
  #inList(point: PlayAreaPoint): PlayAreaPoint {
    return { ...point, y: point.y - this.#list.object.position.y };
  }

  dispose(): void {
    this.#list.dispose();
    this.#heading.dispose();
    this.back.clear();
  }
}
