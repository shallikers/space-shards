import { Group } from 'three';
import type { Action } from '../../core/input';
import { LOUDEST, type Settings } from '../settings';
import { SelectableList, type ListLook } from './selectableList';
import type { PlayAreaPoint, ScreenKit } from './screen';

/** The sound settings' own items. */
type SettingId = 'sound' | 'music' | 'volume' | 'thrust';

/**
 * The sound settings as a list, used by the options screen and the pause
 * menu: SOUND ON or OFF, MUSIC ON or OFF, and VOLUME, from 0 to 10, with
 * other items, such as BACK, before or after them.
 *
 * Choosing SOUND or MUSIC switches it. The left and right arrows turn the
 * volume down and up; choosing VOLUME, or clicking it, turns it up a step,
 * round to 0 after the loudest. On a phone, THRUST BUTTON or THRUST STICK
 * switches how the phone thrusts. Choosing any other item hands it back.
 */
export class SettingsList<Extra extends string> {
  readonly object = new Group();
  readonly #kit: ScreenKit;
  readonly #look: ListLook;
  readonly #settings: Settings;
  readonly #before: readonly { id: Extra; label: string }[];
  readonly #after: readonly { id: Extra; label: string }[];
  readonly #withStick: boolean;
  #list: SelectableList<Extra | SettingId>;

  constructor(
    kit: ScreenKit,
    look: ListLook,
    settings: Settings,
    items: {
      readonly before?: readonly { id: Extra; label: string }[];
      readonly after?: readonly { id: Extra; label: string }[];
      /** Whether to offer how the phone thrusts. */
      readonly stick?: boolean;
    },
  ) {
    this.#withStick = items.stick ?? false;
    this.#kit = kit;
    this.#look = look;
    this.#settings = settings;
    this.#before = items.before ?? [];
    this.#after = items.after ?? [];
    this.#list = this.#makeList(0);
  }

  /** The item chosen now. For tests. */
  get selected(): Extra | SettingId {
    return this.#list.model.selected;
  }

  /** How far above its middle the list's top item reaches. */
  get top(): number {
    return this.#list.top;
  }

  /** The list, rebuilt when a setting's words change, keeping the same item chosen. */
  #makeList(chosen: number): SelectableList<Extra | SettingId> {
    const settings = this.#settings;
    const list = new SelectableList<Extra | SettingId>(this.#kit, this.#look, [
      ...this.#before,
      { id: 'sound', label: settings.soundOn ? 'SOUND ON' : 'SOUND OFF' },
      { id: 'music', label: settings.musicOn ? 'MUSIC ON' : 'MUSIC OFF' },
      { id: 'volume', label: `VOLUME ${settings.volume}` },
      ...(this.#withStick ? [{ id: 'thrust' as const, label: settings.thrust === 'button' ? 'THRUST BUTTON' : 'THRUST STICK' }] : []),
      ...this.#after,
    ]);
    list.model.select(chosen);
    list.update(0);
    this.object.add(list.object);
    return list;
  }

  #refresh(): void {
    const chosen = this.#list.model.selectedIndex;
    this.object.remove(this.#list.object);
    this.#list.dispose();
    this.#list = this.#makeList(chosen);
  }

  /** Act on the chosen item. Returns the item if it is not a sound setting, for the owner to act on. */
  #choose(): Extra | null {
    const settings = this.#settings;
    const chosen = this.#list.model.selected;
    if (chosen === 'sound') settings.setSound(!settings.soundOn);
    else if (chosen === 'music') settings.setMusic(!settings.musicOn);
    else if (chosen === 'volume') settings.setVolume(settings.volume >= LOUDEST ? 0 : settings.volume + 1);
    else if (chosen === 'thrust') settings.setThrust(settings.thrust === 'button' ? 'stick' : 'button');
    else return chosen;
    this.#refresh();
    return null;
  }

  update(seconds: number): void {
    this.#list.update(seconds);
  }

  /** Up and down move, left and right set the volume, and select chooses. Returns an item the owner should act on, or null. */
  onAction(action: Action): Extra | null {
    if (action === 'up') this.#list.model.move(-1);
    else if (action === 'down') this.#list.model.move(1);
    else if ((action === 'left' || action === 'right') && this.#list.model.selected === 'volume') {
      this.#settings.setVolume(this.#settings.volume + (action === 'right' ? 1 : -1));
      this.#refresh();
    } else if (action === 'select' || action === 'confirm') return this.#choose();
    return null;
  }

  onPointerMove(point: PlayAreaPoint): void {
    const index = this.#list.itemAt(point);
    if (index !== null) this.#list.model.select(index);
  }

  /** Choose the item clicked. Returns an item the owner should act on, or null. */
  onPointerPress(point: PlayAreaPoint): Extra | null {
    const index = this.#list.itemAt(point);
    if (index === null) return null;
    this.#list.model.select(index);
    return this.#choose();
  }

  dispose(): void {
    this.#list.dispose();
  }
}
