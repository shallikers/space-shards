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

  /** @param stick Whether to offer the phone's stick style. */
  constructor(kit: ScreenKit, look: ListLook & { readonly headingHeight: number }, settings: Settings, stick = false) {
    this.#heading = addText(kit, this.object, 'OPTIONS', look.headingHeight, kit.height / 2 - look.headingHeight * 2, kit.bright);
    this.#list = new SettingsList(kit, look, settings, { after: [{ id: 'back', label: 'BACK' }], stick });
    this.object.add(this.#list.object);
  }

  update(seconds: number): void {
    this.#list.update(seconds);
  }

  onAction(action: Action): void {
    if (action === 'back' || this.#list.onAction(action) === 'back') this.back.emit();
  }

  onPointerMove(point: PlayAreaPoint): void {
    this.#list.onPointerMove(point);
  }

  onPointerPress(point: PlayAreaPoint): void {
    if (this.#list.onPointerPress(point) === 'back') this.back.emit();
  }

  dispose(): void {
    this.#list.dispose();
    this.#heading.dispose();
    this.back.clear();
  }
}
