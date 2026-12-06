import type { Group } from 'three';
import { TextView, type LetterPaint, type TextAlign } from '../text/textView';
import type { ScreenKit } from './screen';

/** Add a line of text to a group, at a height and position, and return it so it can be disposed. */
export function addText(
  kit: ScreenKit,
  group: Group,
  text: string,
  height: number,
  y: number,
  paint: LetterPaint,
  align: TextAlign = 'centre',
  x = 0,
): TextView {
  const view = new TextView(kit.font, text, paint, align);
  view.object.position.set(x, y, 0);
  view.object.scale.setScalar(height);
  group.add(view.object);
  return view;
}
