import type { Aim, AimSource, ThrustStyle } from '../../core/input';
import { Signal } from '../../core/signal';
import { pushedFar, stickAim } from '../../core/stick';
import { pairPressed, type ControlSpot, type ControlSpots } from './controlSpots';

/** How the controls respond to a thumb. Set from the tuning file. */
export interface TouchFeel {
  /** How far a thumb moves the stick to push it all the way, as a share of the stick's width. */
  readonly reach: number;
  /** A margin round each control, as a share of its width, that still catches a thumb, as thumbs are not precise. */
  readonly slack: number;
}

/** When the stick thrusts: pushed this share of the way to its edge. And how long the tick of vibration lasts as the thumb gets there, in milliseconds. */
export interface StickFeel {
  readonly thrustShare: number;
  readonly thrustTick: number;
}

/** The stick is seen from a little in front, so its ball stands this share of the stick's width above the hole it comes out of. */
const LIFT = 0.3;

/** The fire button's mark: a gunsight. */
const FIRE_MARK =
  '<svg viewBox="-10 -10 20 20" class="button-mark" aria-hidden="true"><circle r="6" fill="none" stroke="currentColor" stroke-width="2"/>' +
  '<circle r="1.8" fill="currentColor"/><path d="M0-9.5V-7M0 9.5V7M-9.5 0H-7M9.5 0H7" stroke="currentColor" stroke-width="2"/></svg>';
/** The thrust button's mark: two chevrons pointing forward. */
const THRUST_MARK =
  '<svg viewBox="-10 -10 20 20" class="button-mark" aria-hidden="true"><path d="M-6 0L0-6L6 0M-6 6L0 0L6 6" fill="none" ' +
  'stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';

/**
 * A console button that follows one finger: it reports when it is pressed
 * and let go, and sinks while held. A second finger on it is ignored.
 */
class TouchButton {
  readonly pressed = new Signal<boolean>();
  readonly element: HTMLElement;
  #finger: number | null = null;

  constructor(id: string, label: string, mark: string, capClass: string, signal: AbortSignal) {
    this.element = part(id, 'fire-button');
    this.element.setAttribute('aria-label', label);
    const cap = part('', `fire-cap ${capClass}`);
    cap.innerHTML = mark;
    this.element.append(cap);
    const options = { signal };
    this.element.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (this.#finger !== null) return;
      this.#finger = event.pointerId;
      capture(this.element, event.pointerId);
      this.set(true);
    }, options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.element.addEventListener(type, (event) => {
        if (event.pointerId === this.#finger) this.release();
      }, options);
    }
  }

  /** Whether the button is held down now. */
  get isPressed(): boolean {
    return this.element.classList.contains('pressed');
  }

  /** Press or let go of the button, as the pair's shared pad does. */
  set(on: boolean): void {
    if (on === this.isPressed) return;
    this.element.classList.toggle('pressed', on);
    this.pressed.emit(on);
  }

  /** Let go, whichever finger was holding it. */
  release(): void {
    this.#finger = null;
    this.set(false);
  }
}

/**
 * A phone's on-screen controls: console buttons for the left thumb and an
 * arcade stick, seen from a little in front, for the right.
 *
 * The stick always aims. Thrust comes one of two ways. With a button, the
 * left thumb has a fire button and a blue thrust button, with one pad over
 * both: a thumb on a button presses it, a thumb in the gap or across both
 * presses both, and a thumb rocking from one to the other moves the press
 * with it. With the stick, the left thumb has one larger fire button, and a
 * ring round the stick's base glows while the stick is pushed far enough to
 * thrust. The phone gives a tick of vibration as the thumb gets there, where
 * the phone allows that.
 *
 * They are page elements laid over the frame's side panels, drawn with CSS,
 * so they stay sharp at any size. Each follows its own finger, so both
 * thumbs can work at once. A push is measured from where the thumb first
 * lands, so the thumb need not find the stick's exact middle.
 */
export class TouchControls implements AimSource {
  /** The fire button was pressed. */
  readonly fire = new Signal();
  /** The fire button was pressed or let go: held, it goes on firing. */
  readonly fireHeld = new Signal<boolean>();
  /** The thrust button was pressed or let go. */
  readonly thrust = new Signal<boolean>();

  readonly #fireButton: TouchButton;
  readonly #thrustButton: TouchButton;
  /** The pad over the pair of buttons, when a button thrusts. */
  readonly #pad: HTMLElement;
  #padFinger: number | null = null;
  readonly #stickBase: HTMLElement;
  readonly #shaft: HTMLElement;
  readonly #ball: HTMLElement;
  readonly #stop = new AbortController();
  readonly #feel: TouchFeel;
  readonly #stickFeel: StickFeel;
  #style: ThrustStyle = 'button';
  #spots: ControlSpots | undefined;
  #aim: Aim | null = null;
  /** Whether the stick is pushed far enough to thrust. */
  #far = false;
  #stickFinger: number | null = null;
  #stickSpot: ControlSpot = { x: 0, y: 0, size: 0 };
  /** Where the thumb first landed on the stick. Pushes are measured from there, so a thumb can land anywhere on it. */
  #grabbedAt = { x: 0, y: 0 };

  constructor(host: HTMLElement, feel: TouchFeel, stickFeel: StickFeel) {
    this.#feel = feel;
    this.#stickFeel = stickFeel;
    const signal = this.#stop.signal;
    this.#fireButton = new TouchButton('touch-fire', 'Fire', FIRE_MARK, '', signal);
    this.#thrustButton = new TouchButton('touch-thrust', 'Thrust', THRUST_MARK, 'thrust-cap', signal);
    this.#fireButton.pressed.connect((on) => {
      this.fireHeld.emit(on);
      if (on) this.fire.emit();
    });
    this.#thrustButton.pressed.connect((on) => this.thrust.emit(on));
    this.#pad = part('touch-pad', 'button-pad');

    this.#stickBase = part('touch-stick', 'stick');
    this.#stickBase.setAttribute('aria-label', 'Steer');
    this.#shaft = part('', 'stick-shaft');
    this.#ball = part('', 'stick-ball');
    this.#stickBase.append(part('', 'stick-thrust-ring'), part('', 'stick-gate'), this.#shaft, this.#ball);
    host.append(this.#fireButton.element, this.#thrustButton.element, this.#pad, this.#stickBase);

    const options = { signal };
    this.#pad.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (this.#padFinger !== null) return;
      this.#padFinger = event.pointerId;
      capture(this.#pad, event.pointerId);
      this.#pressPair(event);
    }, options);
    this.#pad.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.#padFinger) this.#pressPair(event);
    }, options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.#pad.addEventListener(type, (event) => {
        if (event.pointerId !== this.#padFinger) return;
        this.#padFinger = null;
        this.#fireButton.set(false);
        this.#thrustButton.set(false);
      }, options);
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.#stickBase.addEventListener(type, (event) => this.#releaseStick(event), options);
    }
    this.#stickBase.addEventListener('pointerdown', (event) => this.#grabStick(event), options);
    this.#stickBase.addEventListener('pointermove', (event) => this.#moveStick(event), options);
  }

  /** Where the stick is pushed, or null if no thumb is on it. */
  get aim(): Aim | null {
    return this.#aim;
  }

  /** Thrust this way: show the thrust button, or the stick's thrust ring. */
  setStyle(style: ThrustStyle): void {
    this.#style = style;
    const byStick = style === 'stick';
    this.#stickBase.classList.toggle('stick-thrusts', byStick);
    this.#thrustButton.element.classList.toggle('unused', byStick);
    this.#pad.classList.toggle('unused', byStick);
    this.releaseAll();
    this.#layOut();
  }

  /**
   * Let go of everything, as when the controls hide for the pause menu or the
   * end of the game, so nothing stays held if the browser misses a finger
   * lifting from a hidden control.
   */
  releaseAll(): void {
    this.#padFinger = null;
    this.#fireButton.release();
    this.#thrustButton.release();
    if (this.#stickFinger !== null) {
      this.#stickFinger = null;
      this.#aim = null;
      this.#setFar(false);
      this.#stickBase.classList.remove('held');
      this.#drawStick(0, 0);
    }
  }

  /** Move the controls to where the frame now has room for them. */
  place(spots: ControlSpots): void {
    this.#spots = spots;
    this.#layOut();
  }

  /** Remove the controls from the page. */
  dispose(): void {
    this.#stop.abort();
    this.fire.clear();
    this.fireHeld.clear();
    this.thrust.clear();
    this.#fireButton.element.remove();
    this.#thrustButton.element.remove();
    this.#pad.remove();
    this.#stickBase.remove();
  }

  #layOut(): void {
    const spots = this.#spots;
    if (!spots) return;
    const slack = this.#feel.slack;
    const withButton = this.#style === 'button';
    put(this.#fireButton.element, withButton ? spots.pair.fire : spots.fire, slack);
    put(this.#thrustButton.element, spots.pair.thrust, slack);
    // The pad covers both buttons and the slack round them.
    const { fire, thrust } = spots.pair;
    const reach = (spot: ControlSpot): number => spot.size * (0.5 + slack);
    const left = Math.min(fire.x - reach(fire), thrust.x - reach(thrust));
    const right = Math.max(fire.x + reach(fire), thrust.x + reach(thrust));
    const top = Math.min(fire.y - reach(fire), thrust.y - reach(thrust));
    const bottom = Math.max(fire.y + reach(fire), thrust.y + reach(thrust));
    Object.assign(this.#pad.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
    put(this.#stickBase, spots.stick, slack);
    this.#stickSpot = spots.stick;
    this.#drawStick(0, 0);
  }

  /** Press whichever of the pair the pad's thumb is on: one, the other, or both. */
  #pressPair(event: PointerEvent): void {
    if (!this.#spots) return;
    const pressed = pairPressed(event.clientX, event.clientY, this.#spots.pair, this.#feel.slack);
    this.#fireButton.set(pressed.fire);
    this.#thrustButton.set(pressed.thrust);
  }

  #grabStick(event: PointerEvent): void {
    event.preventDefault();
    if (this.#stickFinger !== null) return;
    this.#stickFinger = event.pointerId;
    capture(this.#stickBase, event.pointerId);
    this.#stickBase.classList.add('held');
    this.#grabbedAt = { x: event.clientX, y: event.clientY };
    this.#moveStick(event);
  }

  #moveStick(event: PointerEvent): void {
    if (event.pointerId !== this.#stickFinger) return;
    const reach = this.#stickSpot.size * this.#feel.reach;
    const aim = stickAim(event.clientX - this.#grabbedAt.x, event.clientY - this.#grabbedAt.y, reach);
    this.#aim = aim;
    this.#setFar(pushedFar(aim, this.#stickFeel.thrustShare));
    this.#drawStick(aim.x * reach, -aim.y * reach);
  }

  #releaseStick(event: PointerEvent): void {
    if (event.pointerId !== this.#stickFinger) return;
    this.#stickFinger = null;
    this.#aim = null;
    this.#setFar(false);
    this.#stickBase.classList.remove('held');
    this.#drawStick(0, 0);
  }

  /** When the stick thrusts: light its ring while pushed far enough, and tick as the thumb gets there. */
  #setFar(far: boolean): void {
    const arrived = far && !this.#far;
    this.#far = far;
    if (this.#style !== 'stick') return;
    this.#stickBase.classList.toggle('thrusting', far);
    if (arrived) navigator.vibrate?.(this.#stickFeel.thrustTick);
  }

  /** Draw the stick leaning so its ball is this far, in pixels, from where it rests: the shaft runs from the hole to the ball. */
  #drawStick(dx: number, dy: number): void {
    const x = dx;
    const y = dy - this.#stickSpot.size * LIFT;
    // The shaft hangs from the hole and turns to reach the ball.
    this.#shaft.style.height = `${Math.hypot(x, y)}px`;
    this.#shaft.style.transform = `translateX(-50%) rotate(${Math.atan2(-x, y)}rad)`;
    this.#ball.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
  }
}

/** A control's element, its look set by the page's style sheet. */
function part(id: string, classes: string): HTMLElement {
  const element = document.createElement('div');
  if (id) element.id = id;
  element.className = classes;
  element.dataset['role'] = classes.split(' ')[0] ?? classes;
  return element;
}

/** Place a control on the page, with a margin of slack round it that still catches a thumb. */
function put(element: HTMLElement, spot: ControlSpot, slackShare: number): void {
  const slack = spot.size * slackShare;
  const outer = spot.size + slack * 2;
  element.style.left = `${spot.x - outer / 2}px`;
  element.style.top = `${spot.y - outer / 2}px`;
  element.style.width = `${outer}px`;
  element.style.height = `${outer}px`;
  element.style.padding = `${slack}px`;
  element.style.setProperty('--size', `${spot.size}px`);
}

/** Keep following a finger even when it slides off the control. Some test browsers cannot, which does no harm. */
function capture(element: HTMLElement, pointerId: number): void {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // The finger is still followed while it stays over the control.
  }
}
