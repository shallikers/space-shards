import { describe, expect, it } from 'vitest';
import { AmbientMusic, noteHz } from '../../src/core/ambientMusic';
import { AudioOut } from '../../src/core/audio';
import { ShardsSounds, type GameSounds } from '../../src/game/sound/shardsSounds';
import { cueSounds } from '../../src/game/sound/soundCues';
import { Signal } from '../../src/core/signal';
import type { RockSize } from '../../src/game/play/rock';
import { tuning } from '../../src/tuning';

/** A stand-in for the browser's audio context that records the pitches and volumes set on it. */
function fakeContext(): { context: AudioContext; pitches: number[]; volumes: number[]; started: number; time: number } {
  const record = { pitches: [] as number[], volumes: [] as number[], started: 0 };
  const param = (into: number[]) => ({
    value: 0,
    setValueAtTime: (v: number) => into.push(v),
    exponentialRampToValueAtTime: () => undefined,
    setTargetAtTime: (v: number) => into.push(v),
    linearRampToValueAtTime: (v: number) => into.push(v),
  });
  const node = () => ({ connect: (next: unknown) => next });
  const source = () => ({ ...node(), start: () => record.started++, stop: () => undefined });
  const fake = {
    state: 'running',
    currentTime: 0,
    sampleRate: 100,
    destination: node(),
    resume: () => Promise.resolve(),
    createGain: () => ({ ...node(), gain: param(record.volumes) }),
    createOscillator: () => ({ ...source(), type: '', frequency: param(record.pitches), detune: param([]) }),
    createBufferSource: () => ({ ...source(), buffer: null, loop: false }),
    createConvolver: () => ({ ...node(), buffer: null }),
    createStereoPanner: () => ({ ...node(), pan: { value: 0 } }),
    createBiquadFilter: () => ({ ...node(), type: '', Q: { value: 0 }, frequency: param([]) }),
    createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  };
  // A partial stand-in: only the parts the sounds use are here.
  return {
    context: fake as unknown as AudioContext,
    ...record,
    get started() { return record.started; },
    /** Move the audio clock on. */
    get time() { return fake.currentTime; },
    set time(seconds: number) { fake.currentTime = seconds; },
  };
}

describe('AudioOut', () => {
  it('gives no output until the player has pressed something', () => {
    const fake = fakeContext();
    const audio = new AudioOut(true, 0.5, () => fake.context);
    expect(audio.output).toBeUndefined();
    audio.wake();
    expect(audio.output?.context).toBe(fake.context);
  });

  it('gives no output while sound is off, and turns the master volume down and up', () => {
    const fake = fakeContext();
    const audio = new AudioOut(true, 0.5, () => fake.context);
    audio.wake();
    audio.enabled = false;
    expect(audio.output).toBeUndefined();
    expect(fake.volumes.at(-1)).toBe(0);
    audio.enabled = true;
    expect(audio.output).toBeDefined();
    expect(fake.volumes.at(-1)).toBe(0.5);
  });

  it('gives each channel its own on and off, through the master', () => {
    const fake = fakeContext();
    const audio = new AudioOut(true, 0.5, () => fake.context);
    const effects = audio.channel(true);
    const music = audio.channel(false);
    expect(effects.output).toBeUndefined();
    audio.wake();
    expect(effects.output?.context).toBe(fake.context);
    expect(music.output).toBeUndefined();
    music.enabled = true;
    expect(music.output).toBeDefined();
    effects.enabled = false;
    expect(effects.output).toBeUndefined();
    expect(fake.volumes.at(-1)).toBe(0);
    // The master off silences every channel.
    audio.enabled = false;
    expect(music.output).toBeUndefined();
  });

  it('keeps the master volume between silent and full', () => {
    const fake = fakeContext();
    const audio = new AudioOut(true, 0.5, () => fake.context);
    audio.wake();
    audio.volume = 2;
    expect(audio.volume).toBe(1);
    audio.volume = -1;
    expect(audio.volume).toBe(0);
    audio.volume = 0.3;
    expect(fake.volumes.at(-1)).toBe(0.3);
  });

  it('plays nothing, and does not fail, where the browser has no audio', () => {
    const audio = new AudioOut(true, 0.5, () => undefined);
    audio.wake();
    expect(audio.output).toBeUndefined();
    expect(() => new ShardsSounds(audio, tuning.sound).shot()).not.toThrow();
  });
});

describe('ShardsSounds', () => {
  function makeSounds() {
    const fake = fakeContext();
    const audio = new AudioOut(true, 1, () => fake.context);
    audio.wake();
    return { fake, sounds: new ShardsSounds(audio, tuning.sound) };
  }

  it('plays the shot as a pitch that falls', () => {
    const { fake, sounds } = makeSounds();
    sounds.shot();
    expect(fake.pitches).toEqual([tuning.sound.shot.startHz]);
    expect(tuning.sound.shot.endHz).toBeLessThan(tuning.sound.shot.startHz);
  });

  it('thumps lower for a bigger rock', () => {
    const thumpOf = (size: 0 | 1 | 2 | 3): number => {
      const { fake, sounds } = makeSounds();
      sounds.rockHit(size, false);
      return fake.pitches[0] ?? 0;
    };
    expect(thumpOf(0)).toBeLessThan(thumpOf(1));
    expect(thumpOf(1)).toBeLessThan(thumpOf(2));
    expect(thumpOf(2)).toBeLessThan(thumpOf(3));
  });

  it('rumbles louder when the hit breaks the rock', () => {
    const loudest = (broken: boolean): number => {
      const { fake, sounds } = makeSounds();
      sounds.rockHit(2, broken);
      return Math.max(...fake.volumes);
    };
    expect(loudest(true)).toBeGreaterThan(loudest(false));
  });

  it('knocks louder when rocks meet harder, and not at all when they barely touch', () => {
    const loudest = (strength: number): number => {
      const { fake, sounds } = makeSounds();
      sounds.rockBump(1, strength);
      return fake.volumes.length > 0 ? Math.max(...fake.volumes) : 0;
    };
    expect(loudest(4)).toBeGreaterThan(loudest(1));
    expect(loudest(0)).toBe(0);
  });

  it('beeps the saucer\'s morse at its pitch', () => {
    const { fake, sounds } = makeSounds();
    sounds.saucerBeep(0.07, -0.5);
    expect(fake.pitches).toEqual([tuning.sound.saucerBeep.hz]);
    expect(Math.max(...fake.volumes)).toBe(tuning.sound.saucerBeep.volume);
  });

  it('makes the ship\'s explosion the biggest sound: a crack, a deep boom, a falling tone and crackles', () => {
    const { fake, sounds } = makeSounds();
    sounds.shipExploded();
    const { crack, boom, fall, crackles } = tuning.sound.shipExplosion;
    const rise = tuning.sound.rumble.thumpRise;
    expect(fake.pitches).toContain(crack.thumpHz * rise);
    expect(fake.pitches).toContain(boom.thumpHz * rise);
    expect(fake.pitches).toContain(fall.startHz);
    // Each rumble starts a noise and a thump; the falling tone is one more.
    expect(fake.started).toBe(2 * (2 + crackles.count) + 1);
    // The boom is the lowest and longest rumble in the game.
    expect(boom.thumpHz).toBeLessThan(Math.min(...tuning.sound.rockHit.thumpHz));
    expect(boom.seconds).toBeGreaterThan(Math.max(...tuning.sound.rockHit.seconds) * tuning.sound.rockHit.breakLonger);
  });

  it('plays nothing while sound is off', () => {
    const fake = fakeContext();
    const audio = new AudioOut(false, 1, () => fake.context);
    audio.wake();
    const sounds = new ShardsSounds(audio, tuning.sound);
    sounds.shot();
    sounds.rockHit(0, true);
    sounds.shipExploded();
    sounds.saucerBeep(0.1, 0);
    sounds.saucerExploded();
    expect(fake.started).toBe(0);
  });
});

describe('AmbientMusic', () => {
  const settings = tuning.sound.music;

  function makeMusic(enabled = true) {
    const fake = fakeContext();
    const audio = new AudioOut(enabled, 1, () => fake.context);
    audio.wake();
    return { fake, music: new AmbientMusic(audio, settings, () => 0.5) };
  }

  it('turns MIDI note numbers into pitches', () => {
    expect(noteHz(69)).toBe(440);
    expect(noteHz(81)).toBeCloseTo(880);
  });

  it('plays the first chord once sound is ready, and books each chord only once', () => {
    const { fake, music } = makeMusic();
    music.update();
    music.update();
    expect(music.chordsPlayed).toBe(1);
    const first = settings.chords[0] ?? [];
    for (const note of first) expect(fake.pitches).toContain(noteHz(note));
  });

  it('moves on through the chords as time passes, round the loop', () => {
    const { fake, music } = makeMusic();
    const loop = settings.chords.length;
    for (let t = 0; t <= settings.chordSeconds * (loop + 1); t += 0.5) {
      fake.time = t;
      music.update();
    }
    expect(music.chordsPlayed).toBe(loop + 2);
  });

  it('does not get stuck if a chord is tuned to last no time at all', () => {
    const fake = fakeContext();
    const audio = new AudioOut(true, 1, () => fake.context);
    audio.wake();
    const music = new AmbientMusic(audio, { ...settings, chordSeconds: 0 }, () => 0.5);
    music.update();
    expect(music.chordsPlayed).toBeGreaterThan(0);
  });

  it('plays nothing while sound is off', () => {
    const { fake, music } = makeMusic(false);
    music.update();
    expect(fake.started).toBe(0);
    expect(music.chordsPlayed).toBe(0);
  });
});

describe('cueSounds', () => {
  function recorder(): { sounds: GameSounds; heard: string[] } {
    const heard: string[] = [];
    return {
      heard,
      sounds: {
        shot: () => heard.push('shot'),
        rockHit: (size, broken) => heard.push(`rock ${size} ${broken ? 'broken' : 'hit'}`),
        shipExploded: () => heard.push('explosion'),
        rockBump: (size, strength) => heard.push(`bump ${size} ${strength}`),
        saucerBeep: () => heard.push('beep'),
        saucerExploded: () => heard.push('saucer'),
      },
    };
  }

  function events() {
    return {
      shipFired: new Signal(),
      rockHit: new Signal<{ rock: { size: RockSize }; broken: boolean }>(),
      shipDestroyed: new Signal<unknown>(),
      saucerDestroyed: new Signal<unknown>(),
      rocksBumped: new Signal<{ a: { size: RockSize }; b: { size: RockSize }; strength: number }>(),
    };
  }

  it('asks for the right sound, with the right size, for each event', () => {
    const { sounds, heard } = recorder();
    const round = events();
    cueSounds(round, sounds);
    round.shipFired.emit();
    round.rockHit.emit({ rock: { size: 0 }, broken: false });
    round.rockHit.emit({ rock: { size: 2 }, broken: true });
    round.shipDestroyed.emit({});
    round.rocksBumped.emit({ a: { size: 2 }, b: { size: 1 }, strength: 3 });
    round.saucerDestroyed.emit({});
    expect(heard).toEqual(['shot', 'rock 0 hit', 'rock 2 broken', 'explosion', 'bump 1 3', 'saucer']);
  });

  it('stops asking once disconnected', () => {
    const { sounds, heard } = recorder();
    const round = events();
    cueSounds(round, sounds)();
    round.shipFired.emit();
    expect(heard).toEqual([]);
  });
});
