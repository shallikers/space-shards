import { describe, expect, it } from 'vitest';
import { layoutScreen } from '../../src/shell/frame/screenLayout';
import { phoneAspect } from '../../src/shell/phone';
import { PLAYFIELD_HEIGHT } from '../../src/core/stage';
import { SelectableList } from '../../src/shell/screens/selectableList';
import { LetterFont } from '../../src/shell/text/letterFont';
import { textWidth } from '../../src/shell/text/textView';
import { tuning } from '../../src/tuning';

const { phone } = tuning;

describe('the phone layout', () => {
  it('takes the phone held sideways, whichever way up it is now, within limits', () => {
    expect(phoneAspect(844, 390, phone.narrowest, phone.widest)).toBeCloseTo(844 / 390);
    expect(phoneAspect(390, 844, phone.narrowest, phone.widest)).toBeCloseTo(844 / 390);
    // A tablet is squarer than the desktop screen: it keeps the desktop shape.
    expect(phoneAspect(1024, 768, phone.narrowest, phone.widest)).toBe(phone.narrowest);
    expect(phoneAspect(3000, 1000, phone.narrowest, phone.widest)).toBe(phone.widest);
    expect(phoneAspect(0, 0, phone.narrowest, phone.widest)).toBe(phone.narrowest);
  });

  it('keeps the 4:3 play area, as tall as the slim bands allow, with wider side panels', () => {
    const aspect = phoneAspect(844, 390, phone.narrowest, phone.widest);
    const layout = layoutScreen(844, 390, { ...tuning.screen, aspect, bandHeight: phone.bandHeight });
    expect(layout.playArea.width / layout.playArea.height).toBeCloseTo(4 / 3);
    expect(layout.playArea.height / 390).toBeCloseTo(1 - 2 * phone.bandHeight);
    const desktop = layoutScreen(844, 390 * (844 / 390) / (16 / 9), tuning.screen);
    expect(layout.leftWord.width / layout.screen.width).toBeGreaterThan(desktop.leftWord.width / desktop.screen.width);
  });

  it('leaves the outer part of each side panel clear for the thumbs', () => {
    const aspect = phoneAspect(844, 390, phone.narrowest, phone.widest);
    const frameHeight = 9;
    const layout = layoutScreen(frameHeight * aspect, frameHeight, { ...tuning.screen, aspect, bandHeight: phone.bandHeight });
    // A letter is about two thirds as wide as it is tall.
    const letterHalf = tuning.frame.letters.height * 0.4;
    const clear = layout.leftWord.width - phone.wordInset - letterHalf;
    // At least a thumb's worth: a third of the screen's height.
    expect(clear).toBeGreaterThan(frameHeight / 3);
  });
});

describe('menu buttons', () => {
  const kit = {
    font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
    bright: tuning.shell.bright,
    dim: tuning.shell.dim,
    width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
    height: PLAYFIELD_HEIGHT,
  };
  const look = { ...tuning.shell.menu, ...phone.menu, buttons: phone.buttons };
  const items = [{ id: 'start', label: 'START' }, { id: 'scores', label: 'HIGH SCORES' }] as const;

  it('can be pressed anywhere on the button, even beside a short label', () => {
    const list = new SelectableList(kit, look, items);
    const widest = textWidth('HIGH SCORES'.length, look.itemHeight);
    // Beside START's letters but still on its button, which is as wide as HIGH SCORES's.
    const x = widest / 2 + look.itemHeight * look.buttons.padding * 0.5;
    expect(list.itemAt({ x, y: look.itemSpacing / 2 })).toBe(0);
    expect(list.itemAt({ x: kit.width / 2, y: look.itemSpacing / 2 })).toBeNull();
    list.dispose();
  });

  it('are big enough for a finger, and every menu still fits the play area', () => {
    // A press anywhere in an item's row counts. On a typical phone held sideways, 390 points tall,
    // each row must be at least 44 points tall: Apple's guidance for a touch target.
    const playAreaPoints = 390 * (1 - 2 * phone.bandHeight);
    expect((look.itemSpacing / PLAYFIELD_HEIGHT) * playAreaPoints).toBeGreaterThanOrEqual(44);
    // The longest menus: five items on the main menu and the pause menu.
    expect(look.itemSpacing * 5).toBeLessThan(PLAYFIELD_HEIGHT * 0.8);
  });
});

describe('the BACK button on a phone', () => {
  it('sits wholly inside the play area, and says where its top is', async () => {
    const { Group } = await import('three');
    const { BackButton } = await import('../../src/shell/screens/backButton');
    const { buttonReach } = await import('../../src/shell/screens/buttonPlate');
    const kit = {
      font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
      bright: tuning.shell.bright,
      dim: tuning.shell.dim,
      width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
      height: PLAYFIELD_HEIGHT,
    };
    const look = { ...tuning.shell.menu, ...phone.menu, buttons: phone.buttons };
    const parent = new Group();
    const back = new BackButton(kit, look, parent);
    const reach = buttonReach(look.itemSpacing * phone.buttons.height, phone.buttons);
    const middle = back.top - reach;
    expect(middle - reach).toBeGreaterThan(-PLAYFIELD_HEIGHT / 2);
    back.dispose();
  });
});
