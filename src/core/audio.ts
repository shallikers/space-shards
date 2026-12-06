/**
 * The game's way out to the speakers, through the browser's Web Audio API.
 *
 * Browsers only allow sound once the player has pressed a key or clicked, so
 * the audio context is made, or woken, on the first press. Until then, and
 * while sound is off, anything asking for the context gets none, and plays
 * nothing.
 *
 * Every sound goes through one master volume, so turning sound off silences
 * everything at once. This holds no game rules, so any game in the series can
 * use it.
 */
export class AudioOut {
  #context: AudioContext | undefined;
  #master: GainNode | undefined;
  #enabled: boolean;
  readonly #volume: number;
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
    this.#master.gain.setTargetAtTime(on ? this.#volume : 0, context.currentTime, 0.02);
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

function browserContext(): AudioContext | undefined {
  return typeof AudioContext === 'undefined' ? undefined : new AudioContext();
}
