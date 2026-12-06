import { describe, expect, it } from 'vitest';
import { CREDITS } from '../../src/credits';
import { PLAYFIELD_HEIGHT } from '../../src/core/stage';
import { READY_WORDS } from '../../src/shell/screens/readyScreen';
import { textWidth } from '../../src/shell/text/textView';
import { tuning } from '../../src/tuning';

const width = PLAYFIELD_HEIGHT * tuning.screen.playAreaAspect;
const look = tuning.shell;

describe('text sizes in the play area', () => {
  it('fits READY PLAYER ONE on one line, with padding of at least 12% of the width either side', () => {
    const used = textWidth(READY_WORDS.length, look.headingHeight);
    expect(used).toBeLessThanOrEqual(width * 0.76);
  });

  it('makes READY PLAYER ONE the largest text', () => {
    for (const size of [look.menu.itemHeight, look.tableHeight, look.noteHeight, look.credits.lineHeight]) {
      expect(size).toBeLessThanOrEqual(look.headingHeight);
    }
  });

  it('fits every menu item, table line and credit line inside the play area with padding', () => {
    const lines: [string, number][] = [
      ['HIGH SCORES', look.menu.itemHeight],
      ['10. AAA  999999', look.tableHeight],
      ['NEW HIGH SCORE', look.headingHeight],
      ...CREDITS.map((line): [string, number] => [line.text, look.credits.lineHeight]),
    ];
    for (const [text, height] of lines) expect(textWidth(text.length, height), text).toBeLessThanOrEqual(width * 0.9);
  });
});
