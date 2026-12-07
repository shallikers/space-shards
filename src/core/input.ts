import { Signal } from './signal';

/**
 * What the player asks for. Game code asks about these, never about keys.
 * 'confirm' is Return. The menus treat it as 'select'. In the game, Space
 * and Return both fire, but the game sees which key it was, should a later
 * game want them apart.
 * 'fire' and 'pause' come from a phone's touch controls: its fire button,
 * and a tap on the top band. Only the game acts on them; menus ignore them.
 */
export type Action = 'up' | 'down' | 'left' | 'right' | 'select' | 'confirm' | 'back' | 'fire' | 'pause';

/** Which keys ask for which action. */
const KEYS: Readonly<Record<string, Action>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ' ': 'select',
  Enter: 'confirm',
  Escape: 'back',
};

/** Tells whether an action is being held down, for controls that act for as long as a key is held, such as thrust. */
export interface HeldActions {
  isHeld(action: Action): boolean;
}

/**
 * Where a phone's stick is pushed: a direction, with y up, whose length is
 * how far it is pushed, from 0 (resting) to 1 (as far as it goes).
 */
export interface Aim {
  readonly x: number;
  readonly y: number;
}

/** A source of aim, such as a phone's on-screen stick. */
export interface AimSource {
  /** Where the stick is pushed now, or null if no thumb is on it. */
  readonly aim: Aim | null;
}

/**
 * How a phone thrusts. The stick always aims the ship. 'button': a thrust
 * button. 'stick': pushing the stick to its edge, once the ship faces that way.
 */
export type ThrustStyle = 'button' | 'stick';

/** What a game reads each frame: the actions held, and on a phone, where the stick is pushed and how the phone thrusts. */
export interface GameControls extends HeldActions {
  /** Where the stick is pushed, or null if there is no stick or no thumb on it. */
  readonly aim?: Aim | null;
  readonly thrustStyle?: ThrustStyle;
}

/** A point on the play area, from -1 to 1 across and from -1 (bottom) to 1 (top). */
export interface PlayPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * The one input layer. It turns keys, mouse clicks and touches into actions
 * and points, and emits them as signals. A phone's touch controls report
 * through it too: the fire button with press, the stick with useStick.
 */
export class Input implements GameControls {
  /** The player asked for an action. */
  readonly action = new Signal<Action>();
  /** The pointer moved over the play area. */
  readonly pointerMoved = new Signal<PlayPoint>();
  /** The player clicked or touched the play area. */
  readonly pointerPressed = new Signal<PlayPoint>();
  /** The player pressed any key or clicked anywhere, for "press any key" screens. */
  readonly anything = new Signal();

  readonly #area: HTMLElement;
  readonly #held = new Set<Action>();
  readonly #stop = new AbortController();
  #stick: AimSource | undefined;
  #style: () => ThrustStyle = () => 'button';
  /** Actions held by touch controls, such as a phone's thrust button. */
  readonly #touchHeld = new Set<Action>();

  /** @param area The element that shows the play area. Points are measured across it. */
  constructor(area: HTMLElement) {
    this.#area = area;
    const options = { signal: this.#stop.signal };
    window.addEventListener('keydown', (event) => this.#key(event), options);
    window.addEventListener('keyup', (event) => {
      const action = KEYS[event.key];
      if (action) this.#held.delete(action);
    }, options);
    // A key let go while the window was in the background never reports it, so forget every held key.
    window.addEventListener('blur', () => this.#held.clear(), options);
    window.addEventListener('pointerdown', () => this.anything.emit(), options);
    area.addEventListener('pointermove', (event) => this.pointerMoved.emit(this.#point(event)), options);
    area.addEventListener('pointerdown', (event) => this.pointerPressed.emit(this.#point(event)), options);
  }

  /** Where the phone's stick is pushed, or null if there is no stick or no thumb on it. */
  get aim(): Aim | null {
    return this.#stick?.aim ?? null;
  }

  /** How the phone thrusts. */
  get thrustStyle(): ThrustStyle {
    return this.#style();
  }

  /** Take aim from a phone's stick, thrusting in the style asked for now. */
  useStick(stick: AimSource, style: () => ThrustStyle): void {
    this.#stick = stick;
    this.#style = style;
  }

  /** Hold or let go of an action from a touch control, such as a phone's thrust button. */
  hold(action: Action, on: boolean): void {
    if (on) this.#touchHeld.add(action);
    else this.#touchHeld.delete(action);
  }

  /** Report an action asked for by something other than a key, such as a phone's fire button. */
  press(action: Action): void {
    this.action.emit(action);
    this.anything.emit();
  }

  /** Whether an action's key is being held down now. */
  isHeld(action: Action): boolean {
    return this.#held.has(action) || this.#touchHeld.has(action);
  }

  /** Stop listening. */
  dispose(): void {
    this.#stop.abort();
  }

  #key(event: KeyboardEvent): void {
    const action = KEYS[event.key];
    if (action) this.#held.add(action);
    if (event.repeat) {
      // Stop a held key scrolling the page, but report a press only once.
      if (action) event.preventDefault();
      return;
    }
    if (action) {
      // Stop Space scrolling the page and arrows moving it.
      event.preventDefault();
      this.action.emit(action);
    }
    this.anything.emit();
  }

  #point(event: PointerEvent): PlayPoint {
    const box = this.#area.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * 2 - 1,
      y: 1 - ((event.clientY - box.top) / box.height) * 2,
    };
  }
}
