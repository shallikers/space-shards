import { describe, expect, it } from 'vitest';
import { MenuModel } from '../../src/shell/menu/menuModel';
import { HighScoreTable, cleanInitials, type ScoreStore } from '../../src/shell/scores/highScores';
import { InitialsEntry } from '../../src/shell/scores/initialsEntry';

describe('MenuModel', () => {
  it('starts on the first item and wraps round at both ends', () => {
    const menu = new MenuModel(['start', 'scores', 'credits', 'exit'] as const);
    expect(menu.selected).toBe('start');
    menu.move(-1);
    expect(menu.selected).toBe('exit');
    menu.move(1);
    menu.move(1);
    expect(menu.selected).toBe('scores');
  });

  it('chooses an item by its place, and ignores places outside the list', () => {
    const menu = new MenuModel(['a', 'b', 'c'] as const);
    menu.select(2);
    expect(menu.selected).toBe('c');
    menu.select(5);
    menu.select(-1);
    expect(menu.selected).toBe('c');
  });
});

describe('HighScoreTable', () => {
  const starting = [50, 40, 30].map((score, i) => ({ initials: `AB${'CDE'[i]}`, score }));

  it('keeps scores best first, and only as many as it has places', () => {
    const table = new HighScoreTable([...starting].reverse(), 2);
    expect(table.entries.map((e) => e.score)).toEqual([50, 40]);
  });

  it('gives a better score its place, pushing the lowest off the bottom', () => {
    const table = new HighScoreTable(starting, 3);
    expect(table.qualifies(30)).toBe(false);
    expect(table.add({ initials: 'zz', score: 45 })).toBe(1);
    expect(table.entries.map((e) => `${e.initials}${e.score}`)).toEqual(['ABC50', 'ZZA45', 'ABD40']);
    expect(table.add({ initials: 'XYZ', score: 10 })).toBeNull();
  });

  it('puts a new equal score below the older one', () => {
    const table = new HighScoreTable(starting, 4);
    expect(table.add({ initials: 'NEW', score: 40 })).toBe(2);
  });

  it('survives a save and reload, and falls back to the starting scores if the save is damaged', () => {
    let saved: string | null = null;
    const store: ScoreStore = { load: () => saved, save: (text) => (saved = text) };
    const table = HighScoreTable.fromStore(store, starting, 3);
    table.add({ initials: 'TOP', score: 99 });
    store.save(table.toText());
    expect(HighScoreTable.fromStore(store, starting, 3).entries[0]).toEqual({ initials: 'TOP', score: 99 });
    for (const bad of ['not json', '{}', '[{"initials":1,"score":5}]', '[{"initials":"AB","score":-1}]', '[]']) {
      saved = bad;
      expect(HighScoreTable.fromStore(store, starting, 3).entries[0]?.score).toBe(50);
    }
  });

  it('always stores three capital letters', () => {
    expect(cleanInitials('a1')).toBe('AAA');
    expect(cleanInitials('bob smith')).toBe('BOB');
  });
});

describe('InitialsEntry', () => {
  it('changes letters with wrap-round, moves on, and finishes after the third', () => {
    const entry = new InitialsEntry();
    entry.change(-1);
    entry.next();
    entry.change(1);
    entry.change(1);
    entry.next();
    entry.back();
    entry.change(1);
    entry.next();
    expect(entry.done).toBe(false);
    entry.next();
    expect(entry.initials).toBe('ZDA');
    expect(entry.done).toBe(true);
  });
});
