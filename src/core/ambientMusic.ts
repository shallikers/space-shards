import type { AudioPort } from './audio';

/** The numbers for the background music, from the tuning file. Times are in seconds. */
export interface AmbientMusicSettings {
  /** The music's volume, under the sound effects. */
  readonly volume: number;
  /** The chords it drifts through, in order, round and round. Each is a list of MIDI note numbers: 60 is middle C. */
  readonly chords: readonly (readonly number[])[];
  /** How long each chord lasts. */
  readonly chordSeconds: number;
  /** How long each chord takes to swell in, and to fade once the next begins. */
  readonly swellSeconds: number;
  /** The notes the chimes pick from, as MIDI note numbers. */
  readonly chimeNotes: readonly number[];
  /** How many chimes ring during each chord, picked between these. */
  readonly chimesPerChord: { readonly fewest: number; readonly most: number };
  /** How bright the pads are at the middle of a chord: the highest pitch let through, in hertz. */
  readonly padBrightness: number;
  /** The pads start and end a chord darker: this share of their brightness. */
  readonly padDarkest: number;
  /** All of a chord's pads together reach this volume. */
  readonly padVolume: number;
  /** Each pad note is two tones, this many cents above and below the note, so they shimmer. 100 cents is a semitone. */
  readonly padDetune: number;
  /** The chimes: how long each rings, how fast it strikes, and the volume of its note and of its quieter overtone. */
  readonly chime: { readonly ringSeconds: number; readonly strikeSeconds: number; readonly volume: number; readonly overtoneVolume: number };
  /** How long the echo of the space round the music lasts. */
  readonly reverbSeconds: number;
}

/** A note's pitch in hertz, from its MIDI number. */
export function noteHz(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/** The shortest a chord may last, in seconds, however it is tuned, so the planning loop always ends. */
const SHORTEST_CHORD = 0.5;

/** How far ahead the music is planned, in seconds. Notes are booked with the audio clock, so they stay in time even if a frame is late. */
const LOOKAHEAD = 1.5;

/**
 * Slow, mellow background music, made as it plays. Nothing is recorded, so
 * the music is original and needs no licence.
 *
 * Soft pads drift through a loop of chords, each swelling in as the last
 * fades. Now and then a chime rings out, like a distant star. Everything goes
 * through a long echo, so it sounds like open space.
 *
 * Call update every frame. The music follows the sound setting through the
 * AudioOut, and starts once the player has pressed something.
 */
export class AmbientMusic {
  readonly #audio: AudioPort;
  readonly #settings: AmbientMusicSettings;
  readonly #random: () => number;
  /** The music's own volume and echo, made the first time sound is ready. */
  #bus: { context: AudioContext; input: GainNode } | undefined;
  /** When the next chord starts, on the audio clock. */
  #nextChordAt = 0;
  #chord = 0;

  constructor(audio: AudioPort, settings: AmbientMusicSettings, random: () => number = Math.random) {
    this.#audio = audio;
    this.#settings = settings;
    this.#random = random;
  }

  /** Which chord is next, counting round the loop. For tests. */
  get chordsPlayed(): number {
    return this.#chord;
  }

  /** Book the next chord, and its chimes, once it is near. */
  update(): void {
    const out = this.#audio.output;
    if (!out) return;
    const bus = this.#busFor(out.context, out.destination);
    const now = bus.context.currentTime;
    // After a pause, such as sound being off, start again from now rather than catching up.
    if (this.#nextChordAt < now) this.#nextChordAt = now + 0.1;
    while (this.#nextChordAt - now < LOOKAHEAD) {
      this.#playChord(bus, this.#nextChordAt);
      this.#nextChordAt += Math.max(SHORTEST_CHORD, this.#settings.chordSeconds);
    }
  }

  #busFor(context: AudioContext, destination: AudioNode): { context: AudioContext; input: GainNode } {
    if (this.#bus?.context === context) return this.#bus;
    const input = context.createGain();
    input.gain.value = this.#settings.volume;
    // The sound goes straight out, and also through the echo of open space.
    input.connect(destination);
    const reverb = context.createConvolver();
    reverb.buffer = this.#echo(context);
    input.connect(reverb).connect(destination);
    this.#bus = { context, input };
    return this.#bus;
  }

  /** A chord: a soft pad for each note, swelling in and fading out, with chimes over it. */
  #playChord(bus: { context: AudioContext; input: GainNode }, at: number): void {
    const { chords, chordSeconds, swellSeconds, chimeNotes, chimesPerChord } = this.#settings;
    const notes = chords[this.#chord % chords.length] ?? [];
    this.#chord++;
    const end = at + chordSeconds + swellSeconds;
    for (const note of notes) this.#pad(bus, noteHz(note), at, end, this.#settings.padVolume / Math.max(1, notes.length));
    const count = chimesPerChord.fewest + Math.floor(this.#random() * (chimesPerChord.most - chimesPerChord.fewest + 1));
    for (let i = 0; i < count; i++) {
      const note = chimeNotes[Math.floor(this.#random() * chimeNotes.length)] ?? 72;
      this.#chime(bus, noteHz(note), at + this.#random() * chordSeconds);
    }
  }

  /** One pad note: two triangle waves, a little out of tune with each other so they shimmer, through a soft filter. */
  #pad(bus: { context: AudioContext; input: GainNode }, hz: number, start: number, end: number, volume: number): void {
    const { context, input } = bus;
    const swell = this.#settings.swellSeconds;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + swell);
    gain.gain.setValueAtTime(volume, end - swell);
    gain.gain.linearRampToValueAtTime(0, end);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    const { padBrightness, padDarkest, padDetune } = this.#settings;
    filter.frequency.setValueAtTime(padBrightness * padDarkest, start);
    filter.frequency.linearRampToValueAtTime(padBrightness, start + (end - start) / 2);
    filter.frequency.linearRampToValueAtTime(padBrightness * padDarkest, end);
    filter.connect(gain).connect(input);
    for (const cents of [-padDetune, padDetune]) {
      const tone = context.createOscillator();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(hz, start);
      tone.detune.setValueAtTime(cents, start);
      tone.connect(filter);
      tone.start(start);
      tone.stop(end);
    }
  }

  /** One chime: a pure tone that rings and dies away slowly, with a quieter overtone. */
  #chime(bus: { context: AudioContext; input: GainNode }, hz: number, at: number): void {
    const { context, input } = bus;
    const { ringSeconds: ring, strikeSeconds, volume: noteVolume, overtoneVolume } = this.#settings.chime;
    // The overtone is a shade off a true octave, as a struck bell's is.
    for (const [multiple, volume] of [[1, noteVolume], [2.01, overtoneVolume]] as const) {
      const tone = context.createOscillator();
      tone.type = 'sine';
      tone.frequency.setValueAtTime(hz * multiple, at);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(volume, at + strikeSeconds);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + ring);
      tone.connect(gain).connect(input);
      tone.start(at);
      tone.stop(at + ring);
    }
  }

  /** The echo of open space: two channels of noise that die away, which the convolver turns into a long reverb. */
  #echo(context: AudioContext): AudioBuffer {
    const seconds = this.#settings.reverbSeconds;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) samples[i] = (this.#random() * 2 - 1) * (1 - i / length) ** 3;
    }
    return buffer;
  }
}
