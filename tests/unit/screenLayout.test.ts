import { describe, expect, it } from 'vitest';
import { layoutScreen, type Rect } from '../../src/shell/frame/screenLayout';
import { tuning } from '../../src/tuning';

const settings = tuning.screen;
const windows: ReadonlyArray<readonly [string, number, number]> = [
  ['16:9', 1600, 900],
  ['wide', 2560, 900],
  ['4:3', 1024, 768],
  ['tall', 600, 1000],
  ['tiny', 160, 90],
];

const right = (r: Rect): number => r.x + r.width;
const bottom = (r: Rect): number => r.y + r.height;
const close = (a: number, b: number): void => expect(a).toBeCloseTo(b, 6);

describe('layoutScreen', () => {
  for (const [name, w, h] of windows) {
    describe(`in a ${name} window (${w} by ${h})`, () => {
      const layout = layoutScreen(w, h, settings);

      it('keeps the screen at 16:9, as large as fits, centred', () => {
        close(layout.screen.width / layout.screen.height, 16 / 9);
        expect(layout.screen.width <= w + 1e-9 && layout.screen.height <= h + 1e-9).toBe(true);
        // It touches the window on at least one pair of sides.
        expect(Math.abs(layout.screen.width - w) < 1e-6 || Math.abs(layout.screen.height - h) < 1e-6).toBe(true);
        close(layout.screen.x, w - right(layout.screen));
        close(layout.screen.y, h - bottom(layout.screen));
      });

      it('keeps the play area at 4:3, between bands of 8% of the screen height', () => {
        close(layout.playArea.width / layout.playArea.height, 4 / 3);
        close(layout.playArea.y - layout.screen.y, layout.screen.height * 0.08);
        close(bottom(layout.screen) - bottom(layout.playArea), layout.screen.height * 0.08);
      });

      it('centres the play area across the screen, with equal side bands', () => {
        close(layout.leftWord.width, layout.rightWord.width);
        close(layout.leftWord.x, layout.screen.x);
        close(right(layout.leftWord), layout.playArea.x);
        close(layout.rightWord.x, right(layout.playArea));
        close(right(layout.rightWord), right(layout.screen));
        expect(layout.leftWord.width).toBeGreaterThan(0);
      });

      it('lines the words up with the top and bottom of the play area', () => {
        for (const word of [layout.leftWord, layout.rightWord]) {
          close(word.y, layout.playArea.y);
          close(word.height, layout.playArea.height);
        }
      });

      it('puts the top information band above the play area, at its width', () => {
        close(layout.topInfo.x, layout.playArea.x);
        close(layout.topInfo.width, layout.playArea.width);
        close(layout.topInfo.y, layout.screen.y);
        close(bottom(layout.topInfo), layout.playArea.y);
      });
    });
  }

  it('makes each side band about a third as wide as the screen is tall', () => {
    const { screen, leftWord } = layoutScreen(1600, 900, settings);
    expect(leftWord.width / screen.height).toBeCloseTo((16 / 9 - (4 / 3) * 0.84) / 2, 6);
  });

  it('refuses settings where the play area could not fit across the screen', () => {
    expect(() => layoutScreen(1600, 900, { ...settings, playAreaAspect: 3 })).toThrow(/too wide/);
  });

  it('refuses shapes that are zero, negative or not numbers', () => {
    for (const bad of [0, -16 / 9, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => layoutScreen(1600, 900, { ...settings, aspect: bad })).toThrow(/positive/);
      expect(() => layoutScreen(1600, 900, { ...settings, playAreaAspect: bad })).toThrow(/positive/);
    }
  });

  it('refuses bands that would leave no play area', () => {
    expect(() => layoutScreen(1600, 900, { ...settings, bandHeight: 0.5 })).toThrow(/bandHeight/);
  });
});
