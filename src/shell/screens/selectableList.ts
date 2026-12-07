import { Group } from 'three';
import { MenuModel } from '../menu/menuModel';
import { TextView } from '../text/textView';
import { ButtonPlate, buttonReach, type ButtonLook } from './buttonPlate';
import type { PlayAreaPoint, ScreenKit } from './screen';

/** How a selectable list looks and moves. Set from the tuning file. */
export interface ListLook {
  readonly itemHeight: number;
  readonly itemSpacing: number;
  readonly pulseAmount: number;
  readonly pulseSeconds: number;
  readonly tip: number;
  readonly tipSeconds: number;
  /** Given, each item sits on a raised button, so it looks pressable with a finger, as on a phone. */
  readonly buttons?: ButtonLook;
}

/**
 * A column of items, such as the main menu, with one chosen. The chosen
 * item is bright gold, pulses gently and tips towards the player. The
 * others are dim and still. The mouse chooses whichever item it is over.
 */
export class SelectableList<Id extends string> {
  readonly object = new Group();
  readonly model: MenuModel<Id>;
  readonly #kit: ScreenKit;
  readonly #look: ListLook;
  readonly #views: TextView[];
  readonly #tips: number[];
  readonly #plates: ButtonPlate[] = [];
  /** The buttons' width, if there are buttons: the whole button can be pressed. */
  #plateWidth = 0;
  #clock = 0;
  #shown = -1;

  /** @param items Each item's id and the words shown for it. */
  constructor(kit: ScreenKit, look: ListLook, items: readonly { id: Id; label: string }[]) {
    this.#kit = kit;
    this.#look = look;
    this.model = new MenuModel(items.map((item) => item.id));
    const top = ((items.length - 1) * look.itemSpacing) / 2;
    this.#views = items.map((item, i) => {
      const view = new TextView(kit.font, item.label, kit.dim);
      view.object.position.y = top - i * look.itemSpacing;
      view.object.scale.setScalar(look.itemHeight);
      this.object.add(view.object);
      return view;
    });
    const buttons = look.buttons;
    if (buttons) {
      // Every button is as wide as the widest item, so the column lines up.
      const widest = Math.max(...this.#views.map((view) => view.width * look.itemHeight));
      const width = widest + look.itemHeight * buttons.padding * 2;
      this.#plateWidth = width;
      this.#views.forEach((view) => {
        const plate = new ButtonPlate(width, look.itemSpacing * buttons.height, buttons);
        plate.object.position.y = view.object.position.y;
        this.object.add(plate.object);
        this.#plates.push(plate);
      });
    }
    this.#tips = items.map(() => 0);
    this.update(0);
  }

  update(seconds: number): void {
    this.#clock += seconds;
    const chosen = this.model.selectedIndex;
    const { itemHeight, pulseAmount, pulseSeconds, tip, tipSeconds } = this.#look;
    this.#views.forEach((view, i) => {
      if (this.#shown !== chosen) {
        view.setPaint(i === chosen ? this.#kit.bright : this.#kit.dim);
        this.#plates[i]?.setChosen(i === chosen);
      }
      // Tip forward or back smoothly, reaching the new angle in about tipSeconds.
      const target = i === chosen ? tip : 0;
      const ease = tipSeconds > 0 ? Math.min(1, seconds / tipSeconds) : 1;
      const angle = (this.#tips[i] ?? 0) + (target - (this.#tips[i] ?? 0)) * ease;
      this.#tips[i] = angle;
      // Tip the top back, so the face and the top bevel turn up towards the light.
      view.object.rotation.x = -angle;
      const pulse = i === chosen ? 1 + pulseAmount * Math.sin((this.#clock / pulseSeconds) * Math.PI * 2) : 1;
      view.object.scale.setScalar(itemHeight * pulse);
    });
    this.#shown = chosen;
  }

  /** How far above the list's middle its top item reaches: the top of its button, or of its letters. */
  get top(): number {
    const first = ((this.#views.length - 1) * this.#look.itemSpacing) / 2;
    const buttons = this.#look.buttons;
    return first + (buttons ? buttonReach(this.#look.itemSpacing * buttons.height, buttons) : this.#look.itemHeight / 2);
  }

  /** The item under a point, or null. Points are in the list's parent's units. */
  itemAt(point: PlayAreaPoint): number | null {
    const y = point.y - this.object.position.y;
    const x = point.x - this.object.position.x;
    const index = this.#views.findIndex((view) => {
      const halfWidth = this.#plates.length > 0 ? this.#plateWidth / 2 : (view.width * this.#look.itemHeight) / 2 + this.#look.itemHeight * 0.3;
      return Math.abs(x) <= halfWidth && Math.abs(y - view.object.position.y) <= this.#look.itemSpacing / 2;
    });
    return index === -1 ? null : index;
  }

  dispose(): void {
    for (const view of this.#views) view.dispose();
    for (const plate of this.#plates) plate.dispose();
  }
}
