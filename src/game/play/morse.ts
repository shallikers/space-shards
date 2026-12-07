/** One tone of a morse message: when it starts, from the start of the message, and how long it lasts, in seconds. */
export interface MorseTone {
  readonly at: number;
  readonly seconds: number;
}

/**
 * Plays a morse message over and over, as a list of tones. It keeps its own
 * clock, so the drawing can blink lights with it and the sound can beep with
 * it, in step. It holds no drawing and no sound.
 *
 * The message is written in dots, dashes and spaces: ". ..." is E then S. A
 * dot lasts one unit, a dash three. There is one unit between the parts of a
 * letter, three between letters, and seven before the message repeats.
 */
export class Morse {
  readonly tones: readonly MorseTone[];
  /** How long the message takes, with the pause before it repeats. */
  readonly seconds: number;
  #clock = 0;

  constructor(message: string, unitSeconds: number) {
    const tones: MorseTone[] = [];
    let at = 0;
    for (const letter of message.trim().split(/\s+/)) {
      for (const mark of letter) {
        const units = mark === '-' ? 3 : 1;
        tones.push({ at, seconds: units * unitSeconds });
        at += (units + 1) * unitSeconds;
      }
      // Two more units make three between letters.
      at += 2 * unitSeconds;
    }
    // Four more make seven before it repeats.
    this.seconds = at + 4 * unitSeconds;
    this.tones = tones;
  }

  /** Whether a tone is sounding now. */
  get isOn(): boolean {
    const at = this.#clock % this.seconds;
    return this.tones.some((tone) => at >= tone.at && at < tone.at + tone.seconds);
  }

  /** Move the clock on. Returns the tones that start during this step, so each beep is played once. */
  update(seconds: number): MorseTone[] {
    const from = this.#clock;
    this.#clock += seconds;
    const started: MorseTone[] = [];
    const firstLoop = Math.floor(from / this.seconds);
    const lastLoop = Math.floor(this.#clock / this.seconds);
    for (let loop = firstLoop; loop <= lastLoop; loop++) {
      for (const tone of this.tones) {
        const at = loop * this.seconds + tone.at;
        if (at >= from && at < this.#clock) started.push(tone);
      }
    }
    return started;
  }
}
