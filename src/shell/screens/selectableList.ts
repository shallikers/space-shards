import { Group } from 'three';
import { MenuModel } from '../menu/menuModel';
import { TextView } from '../text/textView';
import type { PlayAreaPoint, ScreenKit } from './screen';

/** How a selectable list looks and moves. Set from the tuning file. */
export interface ListLook {
  readonly itemHeight: number;
  readonly itemSpacing: number;
  readonly pulseAmount: number;
  readonly pulseSeconds: number;
  readonly tip: number;
  readonly tipSeconds: number;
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
    this.#tips = items.map(() => 0);
    this.update(0);
  }

  update(seconds: number): void {
    this.#clock += seconds;
    const chosen = this.model.selectedIndex;
    const { itemHeight, pulseAmount, pulseSeconds, tip, tipSeconds } = this.#look;
    this.#views.forEach((view, i) => {
      if (this.#shown !== chosen) view.setPaint(i === chosen ? this.#kit.bright : this.#kit.dim);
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

  /** The item under a point, or null. Points are in the list's parent's units. */
  itemAt(point: PlayAreaPoint): number | null {
    const y = point.y - this.object.position.y;
    const x = point.x - this.object.position.x;
    const index = this.#views.findIndex((view) => {
      const halfWidth = (view.width * this.#look.itemHeight) / 2 + this.#look.itemHeight * 0.3;
      return Math.abs(x) <= halfWidth && Math.abs(y - view.object.position.y) <= this.#look.itemSpacing / 2;
    });
    return index === -1 ? null : index;
  }

  dispose(): void {
    for (const view of this.#views) view.dispose();
  }
}
