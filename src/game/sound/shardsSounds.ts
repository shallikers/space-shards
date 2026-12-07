import type { AudioPort } from '../../core/audio';
import type { RockSize } from '../play/rock';

/** The sounds the game scene asks for. The game scene does not know how they are made. */
export interface GameSounds {
  /** The ship fired. */
  shot(): void;
  /** A rock of this size was hit. If it broke, the rumble is louder and longer. */
  rockHit(size: RockSize, broken: boolean): void;
  /** Two rocks bumped together. Size is the bigger rock's; strength is how fast they closed, in units per second. */
  rockBump(size: RockSize, strength: number): void;
  /** One beep of the saucer's morse, this long, from this side of the screen: -1 left to 1 right. */
  saucerBeep(seconds: number, pan: number): void;
  /** The saucer was shot down. */
  saucerExploded(): void;
  /** The ship was destroyed. */
  shipExploded(): void;
}

/** Sounds that play nothing, for tests and for scenes with no sound. */
export const SILENT: GameSounds = { shot() {}, rockHit() {}, rockBump() {}, saucerBeep() {}, saucerExploded() {}, shipExploded() {} };

/** A rumble: a low thump with filtered noise over it. */
interface Rumble {
  /** The thump's pitch, in hertz. It starts half as high again and falls to this. */
  readonly thumpHz: number;
  /** How bright the noise is: the highest pitch let through, in hertz. Lower is deeper. */
  readonly cutoffHz: number;
  readonly seconds: number;
  readonly volume: number;
}

/** The numbers for every sound, from the tuning file. */
export interface ShardsSoundSettings {
  readonly shot: { readonly startHz: number; readonly endHz: number; readonly seconds: number; readonly volume: number };
  /** One value per rock size, large to small, for the thump, the noise and the length. */
  readonly rockHit: {
    readonly thumpHz: readonly number[];
    readonly cutoffHz: readonly number[];
    readonly seconds: readonly number[];
    readonly volume: number;
    /** A rock that breaks is this many times louder, and this many times longer. */
    readonly breakLouder: number;
    readonly breakLonger: number;
  };
  /** Rocks bumping together: a short, soft knock at the rock-hit pitches, louder the harder they meet. */
  readonly rockBump: {
    readonly seconds: number;
    readonly volume: number;
    /** Rocks closing this fast, in units per second, or faster, knock at full volume. */
    readonly fullAt: number;
  };
  readonly saucerBeep: { readonly hz: number; readonly volume: number };
  readonly saucerExplosion: Rumble;
  /** The ship's explosion, in layers: a sharp crack, a deep boom, a falling tone like power dying, and crackles after. */
  readonly shipExplosion: {
    readonly crack: Rumble;
    readonly boom: Rumble;
    /** The falling tone; its filter follows its pitch at this many times it, so the buzz darkens as it falls. */
    readonly fall: { readonly startHz: number; readonly endHz: number; readonly seconds: number; readonly volume: number; readonly filterRatio: number };
    /** Small crackles scattered over a moment after the boom, like pieces breaking off. */
    readonly crackles: Rumble & { readonly count: number; readonly afterSeconds: number; readonly withinSeconds: number };
  };
  /** How every rumble is shaped. */
  readonly rumble: RumbleShape;
}

/** The shape shared by every rumble, from the tuning file. */
export interface RumbleShape {
  /** The thump starts this many times its pitch, and falls to its pitch. */
  readonly thumpRise: number;
  /** The share of the rumble the thump's pitch takes to fall. */
  readonly thumpFall: number;
  /** The share of the rumble the thump takes to fade out. */
  readonly thumpFade: number;
  /** The noise's brightness falls to this share of its start, so it darkens as it fades. */
  readonly darken: number;
  /** How sharply the noise filter rings at its cutoff. Higher is more of a whistle. */
  readonly filterQ: number;
}

/** The value for a rock size, from a list of one value per size. A short list repeats its last value. */
function perSize(values: readonly number[], size: number): number {
  return values[Math.min(size, values.length - 1)] ?? 0;
}

/** The quietest a sound fades to before it stops. Fades are exponential, so they cannot reach zero. */
const SILENCE = 0.0001;

/**
 * Space Shards' sound effects, made from oscillators and noise as the sound
 * chips of old machines made them, but in the browser. There are no sound
 * files.
 *
 * - The shot is a square wave whose pitch falls fast: the classic "pew".
 * - A rock hit is a rumble: a low thump with deep noise over it. Bigger rocks
 *   thump and rumble lower.
 * - Rocks bumping together knock softly, at the same pitches.
 * - The saucer beeps its morse in a pure tone, from its side of the screen,
 *   and crashes brighter than a rock when shot down.
 * - The ship's explosion is a longer, deeper rumble.
 */
export class ShardsSounds implements GameSounds {
  readonly #audio: AudioPort;
  readonly #settings: ShardsSoundSettings;
  #noise: AudioBuffer | undefined;

  constructor(audio: AudioPort, settings: ShardsSoundSettings) {
    this.#audio = audio;
    this.#settings = settings;
  }

  shot(): void {
    const out = this.#audio.output;
    if (!out) return;
    const { context, destination } = out;
    const { startHz, endHz, seconds, volume } = this.#settings.shot;
    const now = context.currentTime;
    const tone = context.createOscillator();
    tone.type = 'square';
    tone.frequency.setValueAtTime(startHz, now);
    tone.frequency.exponentialRampToValueAtTime(endHz, now + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(SILENCE, now + seconds);
    tone.connect(gain).connect(destination);
    tone.start(now);
    tone.stop(now + seconds);
  }

  rockHit(size: RockSize, broken: boolean): void {
    const hit = this.#settings.rockHit;
    const louder = broken ? hit.breakLouder : 1;
    const longer = broken ? hit.breakLonger : 1;
    this.#rumble({
      thumpHz: perSize(hit.thumpHz, size),
      cutoffHz: perSize(hit.cutoffHz, size),
      seconds: perSize(hit.seconds, size) * longer,
      volume: Math.min(1, hit.volume * louder),
    });
  }

  rockBump(size: RockSize, strength: number): void {
    const { rockHit, rockBump } = this.#settings;
    this.#rumble({
      thumpHz: perSize(rockHit.thumpHz, size),
      cutoffHz: perSize(rockHit.cutoffHz, size),
      seconds: rockBump.seconds,
      volume: rockBump.volume * Math.min(1, strength / rockBump.fullAt),
    });
  }

  saucerBeep(seconds: number, pan: number): void {
    const out = this.#audio.output;
    if (!out) return;
    const { context, destination } = out;
    const { hz, volume } = this.#settings.saucerBeep;
    const now = context.currentTime;
    // A pure tone with a quick rise and fall at each end, so it beeps without clicking.
    const edge = Math.min(0.008, seconds / 4);
    const tone = context.createOscillator();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(hz, now);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + edge);
    gain.gain.setValueAtTime(volume, now + seconds - edge);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    const panner = context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    tone.connect(gain).connect(panner).connect(destination);
    tone.start(now);
    tone.stop(now + seconds);
  }

  saucerExploded(): void {
    this.#rumble(this.#settings.saucerExplosion);
  }

  shipExploded(): void {
    const out = this.#audio.output;
    if (!out) return;
    const { crack, boom, fall, crackles } = this.#settings.shipExplosion;
    this.#rumble(crack);
    this.#rumble(boom);
    // The falling tone: a buzzing sawtooth, darkened, sliding down as the ship's power dies.
    const { context, destination } = out;
    const now = context.currentTime;
    const tone = context.createOscillator();
    tone.type = 'sawtooth';
    tone.frequency.setValueAtTime(fall.startHz, now);
    tone.frequency.exponentialRampToValueAtTime(fall.endHz, now + fall.seconds);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(fall.startHz * fall.filterRatio, now);
    filter.frequency.exponentialRampToValueAtTime(fall.endHz * fall.filterRatio, now + fall.seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(fall.volume, now);
    gain.gain.exponentialRampToValueAtTime(SILENCE, now + fall.seconds);
    tone.connect(filter).connect(gain).connect(destination);
    tone.start(now);
    tone.stop(now + fall.seconds);
    for (let i = 0; i < crackles.count; i++) this.#rumble(crackles, crackles.afterSeconds + Math.random() * crackles.withinSeconds);
  }

  /** A rumble, starting now or this many seconds from now. */
  #rumble({ thumpHz, cutoffHz, seconds, volume }: Rumble, delay = 0): void {
    const out = this.#audio.output;
    if (!out || volume <= SILENCE) return;
    const { context, destination } = out;
    const now = context.currentTime + delay;
    const end = now + seconds;
    const shape = this.#settings.rumble;

    // The noise: white noise through a low-pass filter whose cutoff falls, so it darkens as it fades.
    const noise = context.createBufferSource();
    noise.buffer = this.#noiseBuffer(context);
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = shape.filterQ;
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.frequency.exponentialRampToValueAtTime(cutoffHz * shape.darken, end);
    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(volume, now);
    noiseGain.gain.exponentialRampToValueAtTime(SILENCE, end);
    noise.connect(filter).connect(noiseGain).connect(destination);

    // The thump: a sine wave that drops in pitch, gone early in the rumble.
    const thump = context.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(thumpHz * shape.thumpRise, now);
    thump.frequency.exponentialRampToValueAtTime(thumpHz, now + seconds * shape.thumpFall);
    const thumpGain = context.createGain();
    thumpGain.gain.setValueAtTime(volume, now);
    thumpGain.gain.exponentialRampToValueAtTime(SILENCE, now + seconds * shape.thumpFade);
    thump.connect(thumpGain).connect(destination);

    noise.start(now, Math.random());
    noise.stop(end);
    thump.start(now);
    thump.stop(end);
  }

  /** One second of white noise, made once and reused. */
  #noiseBuffer(context: AudioContext): AudioBuffer {
    if (this.#noise) return this.#noise;
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.#noise = buffer;
    return buffer;
  }
}
