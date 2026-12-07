import { describe, expect, it } from 'vitest';
import { PLAYFIELD_HEIGHT } from '../../src/core/stage';
import { Box3 } from 'three';
import { ControlsScreen } from '../../src/shell/screens/controlsScreen';
import { OptionsScreen } from '../../src/shell/screens/optionsScreen';
import { SettingsList } from '../../src/shell/screens/settingsList';
import { LOUDEST, Settings } from '../../src/shell/settings';
import { LetterFont } from '../../src/shell/text/letterFont';
import { textWidth } from '../../src/shell/text/textView';
import { tuning } from '../../src/tuning';

const kit = {
  font: new LetterFont({ ...tuning.frame.letters, height: 1 }),
  bright: tuning.shell.bright,
  dim: tuning.shell.dim,
  width: PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect,
  height: PLAYFIELD_HEIGHT,
};

function memoryStore() {
  return { text: null as string | null, load() { return this.text; }, save(next: string) { this.text = next; } };
}

/** The pause menu's list: CARRY ON, the three sound settings, then QUIT. */
function pauseList(volume = 7): { list: SettingsList<'carry' | 'quit'>; settings: Settings } {
  const settings = new Settings(memoryStore(), volume);
  const list = new SettingsList<'carry' | 'quit'>(kit, tuning.shell.menu, settings, {
    before: [{ id: 'carry', label: 'CARRY ON' }],
    after: [{ id: 'quit', label: 'QUIT' }],
  });
  return { list, settings };
}

describe('SettingsList', () => {
  it('starts on the first item, and hands back the items that are not settings', () => {
    const { list } = pauseList();
    expect(list.selected).toBe('carry');
    expect(list.onAction('confirm')).toBe('carry');
    for (let i = 0; i < 4; i++) list.onAction('down');
    expect(list.selected).toBe('quit');
    expect(list.onAction('select')).toBe('quit');
  });

  it('switches sound and music, and keeps the same item chosen', () => {
    const { list, settings } = pauseList();
    list.onAction('down');
    expect(list.onAction('select')).toBeNull();
    expect(settings.soundOn).toBe(false);
    expect(list.selected).toBe('sound');
    list.onAction('down');
    list.onAction('select');
    expect(settings.musicOn).toBe(false);
    expect(list.selected).toBe('music');
  });

  it('turns the volume down and up with left and right, only on VOLUME', () => {
    const { list, settings } = pauseList();
    list.onAction('left');
    expect(settings.volume).toBe(7);
    for (let i = 0; i < 3; i++) list.onAction('down');
    expect(list.selected).toBe('volume');
    list.onAction('left');
    expect(settings.volume).toBe(6);
    list.onAction('right');
    list.onAction('right');
    expect(settings.volume).toBe(8);
  });

  it('steps the volume up when VOLUME is chosen, round to silent after the loudest', () => {
    const { list, settings } = pauseList(LOUDEST - 1);
    for (let i = 0; i < 3; i++) list.onAction('down');
    list.onAction('select');
    expect(settings.volume).toBe(LOUDEST);
    list.onAction('select');
    expect(settings.volume).toBe(0);
    list.dispose();
  });
});

describe('SettingsList on a phone', () => {
  it('offers how the phone thrusts after the sound settings, and switches it', () => {
    const settings = new Settings(memoryStore());
    const list = new SettingsList<'back'>(kit, tuning.shell.menu, settings, { after: [{ id: 'back', label: 'BACK' }], stick: true });
    for (let i = 0; i < 3; i++) list.onAction('down');
    expect(list.selected).toBe('thrust');
    expect(list.onAction('select')).toBeNull();
    expect(settings.thrust).toBe('stick');
    expect(list.selected).toBe('thrust');
    list.onAction('select');
    expect(settings.thrust).toBe('button');
    list.onAction('down');
    expect(list.onAction('select')).toBe('back');
    list.dispose();
  });

  it('keeps OPTIONS clear of its heading, with the phone\'s larger buttons, and still answers a press', () => {
    const settings = new Settings(memoryStore());
    const look = { ...tuning.shell.menu, ...tuning.phone.menu, buttons: tuning.phone.buttons, headingHeight: tuning.shell.headingHeight };
    const screen = new OptionsScreen(kit, look, settings, true);
    const { headingBottom, listTop } = screen.gap;
    expect(listTop).toBeLessThan(headingBottom);
    // The list's lowest button stays inside the play area.
    expect(listTop - 4 * look.itemSpacing - look.itemSpacing * look.buttons.height).toBeGreaterThan(-kit.height / 2);
    // A press on BACK, where it is drawn, still goes back.
    let back = 0;
    screen.back.connect(() => back++);
    const middle = listTop - (look.itemSpacing * look.buttons.height) / 2 - 4 * look.itemSpacing;
    screen.onPointerPress({ x: 0, y: middle });
    expect(back).toBe(1);
    screen.dispose();
  });

  it('fits the phone pause menu, with how the phone thrusts, inside the play area at full size', () => {
    const settings = new Settings(memoryStore());
    const look = { ...tuning.shell.menu, ...tuning.phone.menu, buttons: tuning.phone.buttons };
    const list = new SettingsList<'carry on' | 'quit'>(kit, look, settings, {
      before: [{ id: 'carry on', label: 'CARRY ON' }],
      after: [{ id: 'quit', label: 'QUIT' }],
      stick: true,
    });
    // Six buttons, centred: the top one's edge and the bottom one's stay inside the play area.
    expect(list.top).toBeLessThan(kit.height / 2);
    for (let i = 0; i < 4; i++) list.onAction('down');
    expect(list.selected).toBe('thrust');
    expect(list.onAction('select')).toBeNull();
    expect(settings.thrust).toBe('stick');
    list.onAction('down');
    expect(list.onAction('select')).toBe('quit');
    list.dispose();
  });

  it('leaves the desktop OPTIONS where it was', () => {
    const settings = new Settings(memoryStore());
    const screen = new OptionsScreen(kit, { ...tuning.shell.menu, headingHeight: tuning.shell.headingHeight }, settings);
    expect(screen.gap.listTop).toBeCloseTo(1.5 * tuning.shell.menu.itemSpacing + tuning.shell.menu.itemHeight / 2);
    screen.dispose();
  });

  it('leaves it out on a desktop', () => {
    const settings = new Settings(memoryStore());
    const list = new SettingsList<'back'>(kit, tuning.shell.menu, settings, { after: [{ id: 'back', label: 'BACK' }] });
    for (let i = 0; i < 3; i++) list.onAction('down');
    expect(list.selected).toBe('back');
    list.dispose();
  });
});

describe('ControlsScreen', () => {
  const look = { ...tuning.shell.controls, headingHeight: tuning.shell.headingHeight, menu: tuning.shell.menu };
  const lines = [{ keys: 'LEFT RIGHT', does: 'TURN' }, { keys: 'SPACE', does: 'FIRE' }];

  it('goes back with Escape', () => {
    const screen = new ControlsScreen(kit, look, lines, ['A TIP']);
    let back = 0;
    screen.back.connect(() => back++);
    screen.onAction('back');
    expect(back).toBe(1);
    screen.dispose();
  });

  it('shrinks the lines when there are many, so the last tip clears BACK', () => {
    for (const lines of [4, 5, 8]) {
      const screen = new ControlsScreen(kit, look, Array.from({ length: lines }, () => ({ keys: 'UP', does: 'THRUST' })), ['A TIP', 'ANOTHER']);
      // Measure the letters as placed: everything but BACK sits wholly above it.
      const back = screen.backTop;
      const boxes = screen.object.children.map((child) => new Box3().setFromObject(child));
      const above = boxes.filter((box) => box.min.y > back);
      const straddling = boxes.filter((box) => box.max.y > back && box.min.y <= back);
      expect(straddling).toHaveLength(0);
      // The heading, two words a line, and the two tips.
      expect(above).toHaveLength(1 + lines * 2 + 2);
      screen.dispose();
    }
  });

  it('fits the longest key, action and tip inside the play area', () => {
    const half = kit.width / 2;
    // The keys sit right of the middle's gap, what they do left of it.
    // The longest keys on a desktop, with the mouse, and on a phone.
    for (const keys of ['LEFT  RIGHT', 'RIGHT CLICK', 'STICK TO EDGE', 'GOLD BUTTON']) {
      expect(look.gap / 2 + textWidth(keys.length, look.lineHeight)).toBeLessThan(half * 0.95);
    }
    expect(look.gap / 2 + textWidth('THRUST'.length, look.lineHeight)).toBeLessThan(half * 0.95);
    expect(textWidth('SHOOT EVERY ROCK TO CLEAR THE LEVEL'.length, look.tipHeight)).toBeLessThan(kit.width * 0.9);
  });
});
