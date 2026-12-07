import { describe, expect, it } from 'vitest';
import { LOUDEST, Settings } from '../../src/shell/settings';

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

  it('remembers music and volume too, apart from the sound effects', () => {
    const store = memoryStore();
    const settings = new Settings(store);
    expect([settings.musicOn, settings.volume]).toEqual([true, 7]);
    settings.setMusic(false);
    settings.setVolume(3);
    const again = new Settings(store);
    expect([again.soundOn, again.musicOn, again.volume]).toEqual([true, false, 3]);
  });

  it('keeps the volume between 0 and the loudest step', () => {
    const settings = new Settings(memoryStore());
    settings.setVolume(99);
    expect(settings.volume).toBe(LOUDEST);
    settings.setVolume(-4);
    expect(settings.volume).toBe(0);
    expect(new Settings(memoryStore('{"volume":"loud"}')).volume).toBe(7);
  });

  it('remembers how the phone thrusts, with the button at first', () => {
    const store = memoryStore();
    const settings = new Settings(store);
    expect(settings.thrust).toBe('button');
    settings.setThrust('stick');
    expect(new Settings(store).thrust).toBe('stick');
    expect(new Settings(memoryStore('{"thrust":"wobble"}')).thrust).toBe('button');
    // Version 0.1.0's stick setting is not carried over: everyone starts on the button.
    expect(new Settings(memoryStore('{"stick":"turn"}')).thrust).toBe('button');
    expect(new Settings(memoryStore('{"stick":"aim"}')).thrust).toBe('button');
  });

  it('reads settings saved before music and volume existed', () => {
    const settings = new Settings(memoryStore('{"soundOn":false}'));
    expect([settings.soundOn, settings.musicOn, settings.volume]).toEqual([false, true, 7]);
  });
});
