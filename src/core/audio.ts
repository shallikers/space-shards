/** Somewhere sounds can be played: the context and the node to connect to, or nothing while it is off or not yet woken. */
export interface AudioPort {
  readonly output: { context: AudioContext; destination: AudioNode } | undefined;
}

/** How quickly volume changes take effect, in seconds: quick, but with no click. */
const CHANGE_SECONDS = 0.02;

/**
 * The game's way out to the speakers, through the browser's Web Audio API.
 *
 * Browsers only allow sound once the player has pressed a key or clicked, so
 * the audio context is made, or woken, on the first press. Until then, and
 * while sound is off, anything asking for the context gets none, and plays
 * nothing.
 *
 * Every sound goes through one master volume, which sets how loud everything
 * is. Channels, such as the effects and the music, go through it, each with
 * its own on and off. This holds no game rules, so any game in the series can
 * use it.
 */
export class AudioOut implements AudioPort {
  #context: AudioContext | undefined;
  #master: GainNode | undefined;
  #enabled: boolean;
  #volume: number;
  readonly #makeContext: () => AudioContext | undefined;

  /**
   * @param enabled whether sound starts on.
   * @param volume the master volume, from 0 to 1.
   * @param makeContext makes the browser's audio context. Tests pass one that makes none.
   */
  constructor(enabled: boolean, volume: number, makeContext: () => AudioContext | undefined = browserContext) {
    this.#enabled = enabled;
    this.#volume = volume;
    this.#makeContext = makeContext;
  }

  /** Listen for the player's first press on this page, which lets the browser play sound. */
  listen(target: Pick<Window, 'addEventListener'>): void {
    const wake = (): void => this.wake();
    for (const type of ['keydown', 'pointerdown'] as const) target.addEventListener(type, wake);
  }

  /** Make or resume the audio context. Call from a key press or click. */
  wake(): void {
    if (!this.#context) {
      this.#context = this.#makeContext();
      if (!this.#context) return;
      this.#master = this.#context.createGain();
      this.#master.gain.value = this.#enabled ? this.#volume : 0;
      this.#master.connect(this.#context.destination);
    }
    if (this.#context.state === 'suspended') void this.#context.resume();
  }

  get enabled(): boolean {
    return this.#enabled;
  }

  /** Turn every sound on or off. The change is quick but not a click: the volume fades over a few hundredths of a second. */
  set enabled(on: boolean) {
    this.#enabled = on;
    const context = this.#context;
    if (!context || !this.#master) return;
    this.#master.gain.setTargetAtTime(on ? this.#volume : 0, context.currentTime, CHANGE_SECONDS);
  }

  get volume(): number {
    return this.#volume;
  }

  /** Set the master volume, from 0 to 1. */
  set volume(volume: number) {
    this.#volume = Math.max(0, Math.min(1, volume));
    const context = this.#context;
    if (!context || !this.#master) return;
    this.#master.gain.setTargetAtTime(this.#enabled ? this.#volume : 0, context.currentTime, CHANGE_SECONDS);
  }

  /** A channel through the master volume, such as the sound effects or the music, with its own on and off. */
  channel(enabled: boolean): AudioChannel {
    return new AudioChannel(this, enabled);
  }

  /**
   * The context and the node to connect sounds to, or nothing if sound is
   * off or the player has not pressed anything yet.
   */
  get output(): { context: AudioContext; destination: AudioNode } | undefined {
    if (!this.#enabled || !this.#context || !this.#master || this.#context.state !== 'running') return undefined;
    return { context: this.#context, destination: this.#master };
  }
}

/**
 * One channel of sound, such as the effects or the music. It goes through the
 * master volume, and can be turned on and off on its own.
 */
export class AudioChannel implements AudioPort {
  readonly #out: AudioPort;
  #enabled: boolean;
  #gain: { context: AudioContext; node: GainNode } | undefined;

  constructor(out: AudioPort, enabled: boolean) {
    this.#out = out;
    this.#enabled = enabled;
  }

  get enabled(): boolean {
    return this.#enabled;
  }

  set enabled(on: boolean) {
    this.#enabled = on;
    const gain = this.#gain;
    if (gain) gain.node.gain.setTargetAtTime(on ? 1 : 0, gain.context.currentTime, CHANGE_SECONDS);
  }

  get output(): { context: AudioContext; destination: AudioNode } | undefined {
    const out = this.#out.output;
    if (!out || !this.#enabled) return undefined;
    if (this.#gain?.context !== out.context) {
      const node = out.context.createGain();
      node.connect(out.destination);
      this.#gain = { context: out.context, node };
    }
    return { context: out.context, destination: this.#gain.node };
  }
}

function browserContext(): AudioContext | undefined {
  return typeof AudioContext === 'undefined' ? undefined : new AudioContext();
}
