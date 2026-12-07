import { Signal } from './signal';

/**
 * What the player asks for. Game code asks about these, never about keys.
 * 'confirm' is Return. The menus treat it as 'select'. In the game, Space
 * and Return both fire, but the game sees which key it was, should a later
 * game want them apart.
 */
export type Action = 'up' | 'down' | 'left' | 'right' | 'select' | 'confirm' | 'back';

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

/** A point on the play area, from -1 to 1 across and from -1 (bottom) to 1 (top). */
export interface PlayPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * The one input layer. It turns keys, mouse clicks and touches into actions
 * and points, and emits them as signals. Later, a phone's touch controls can
 * emit the same actions.
 */
export class Input implements HeldActions {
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

  /** Whether an action's key is being held down now. */
  isHeld(action: Action): boolean {
    return this.#held.has(action);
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
