import { describe, expect, it } from 'vitest';
import { Settings } from '../../src/shell/settings';

function memoryStore(text: string | null = null) {
  return {
    text,
    load() {
      return this.text;
    },
    save(next: string) {
      this.text = next;
    },
  };
}

describe('Settings', () => {
  it('starts with the sound on', () => {
    expect(new Settings(memoryStore()).soundOn).toBe(true);
  });

  it('remembers the sound being switched off, between visits', () => {
    const store = memoryStore();
    const settings = new Settings(store);
    let told = 0;
    settings.changed.connect(() => told++);
    settings.setSound(false);
    expect(told).toBe(1);
    expect(new Settings(store).soundOn).toBe(false);
  });

  it('falls back to the defaults when the saved settings are damaged', () => {
    expect(new Settings(memoryStore('not json')).soundOn).toBe(true);
    expect(new Settings(memoryStore('{"soundOn":"yes"}')).soundOn).toBe(true);
  });
});
