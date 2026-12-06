import type { Aim, AimSource } from '../../core/input';
import { Signal } from '../../core/signal';
import { stickAim } from '../../core/stick';
import type { ControlSpot } from './controlSpots';

/** How the controls respond to a thumb. Set from the tuning file. */
export interface TouchFeel {
  /** How far a thumb moves the stick to push it all the way, as a share of the stick's width. */
  readonly reach: number;
  /** A margin round each control, as a share of its width, that still catches a thumb, as thumbs are not precise. */
  readonly slack: number;
}
/** The stick is seen from a little in front, so its ball stands this share of the stick's width above the hole it comes out of. */
const LIFT = 0.3;

/**
 * A phone's on-screen controls: a fire button for the left thumb, drawn as a
 * console button, and a stick for the right thumb, drawn as an arcade
 * joystick seen from above.
 *
 * They are page elements laid over the frame's side panels, drawn with CSS,
 * so they stay sharp at any size. Each follows its own finger, so both
 * thumbs can work at once. A push is measured from where the thumb first
 * lands, so the thumb need not find the stick's exact middle. The fire button emits a signal each time it is
 * pressed; the game reads the stick's aim each frame.
 */
export class TouchControls implements AimSource {
  /** The fire button was pressed. */
  readonly fire = new Signal();

  readonly #fireButton: HTMLElement;
  readonly #stickBase: HTMLElement;
  readonly #shaft: HTMLElement;
  readonly #ball: HTMLElement;
  readonly #stop = new AbortController();
  #aim: Aim | null = null;
  #stickFinger: number | null = null;
  #fireFinger: number | null = null;
  #stickSpot: ControlSpot = { x: 0, y: 0, size: 0 };
  /** Where the thumb first landed on the stick. Pushes are measured from there, so a thumb can land anywhere on it. */
  #grabbedAt = { x: 0, y: 0 };
  readonly #feel: TouchFeel;

  constructor(host: HTMLElement, feel: TouchFeel) {
    this.#feel = feel;
    this.#fireButton = part('touch-fire', 'fire-button');
    this.#fireButton.setAttribute('aria-label', 'Fire');
    this.#fireButton.append(part('', 'fire-cap'));
    this.#stickBase = part('touch-stick', 'stick');
    this.#stickBase.setAttribute('aria-label', 'Steer');
    this.#shaft = part('', 'stick-shaft');
    this.#ball = part('', 'stick-ball');
    this.#stickBase.append(part('', 'stick-gate'), this.#shaft, this.#ball);
    host.append(this.#fireButton, this.#stickBase);

    const options = { signal: this.#stop.signal };
    this.#fireButton.addEventListener('pointerdown', (event) => this.#pressFire(event), options);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.#fireButton.addEventListener(type, (event) => this.#releaseFire(event), options);
      this.#stickBase.addEventListener(type, (event) => this.#releaseStick(event), options);
    }
    this.#stickBase.addEventListener('pointerdown', (event) => this.#grabStick(event), options);
    this.#stickBase.addEventListener('pointermove', (event) => this.#moveStick(event), options);
  }

  /** Where the stick is pushed, or null if no thumb is on it. */
  get aim(): Aim | null {
    return this.#aim;
  }

  /** Move the controls to where the frame now has room for them. */
  place(fire: ControlSpot, stick: ControlSpot): void {
    put(this.#fireButton, fire, this.#feel.slack);
    put(this.#stickBase, stick, this.#feel.slack);
    this.#stickSpot = stick;
    this.#drawStick(0, 0);
  }

  /** Remove the controls from the page. */
  dispose(): void {
    this.#stop.abort();
    this.fire.clear();
    this.#fireButton.remove();
    this.#stickBase.remove();
  }

  #pressFire(event: PointerEvent): void {
    event.preventDefault();
    if (this.#fireFinger !== null) return;
    this.#fireFinger = event.pointerId;
    capture(this.#fireButton, event.pointerId);
    this.#fireButton.classList.add('pressed');
    this.fire.emit();
  }

  #releaseFire(event: PointerEvent): void {
    if (event.pointerId !== this.#fireFinger) return;
    this.#fireFinger = null;
    this.#fireButton.classList.remove('pressed');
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
    const spot = this.#stickSpot;
    const reach = spot.size * this.#feel.reach;
    const aim = stickAim(event.clientX - this.#grabbedAt.x, event.clientY - this.#grabbedAt.y, reach);
    this.#aim = aim;
    this.#drawStick(aim.x * reach, -aim.y * reach);
  }

  /** Draw the stick leaning so its ball is this far, in pixels, from where it rests: the shaft runs from the hole to the ball. */
  #drawStick(dx: number, dy: number): void {
    const lift = this.#stickSpot.size * LIFT;
    const x = dx;
    const y = dy - lift;
    const length = Math.hypot(x, y);
    // The shaft hangs from the hole and turns to reach the ball.
    const turn = Math.atan2(-x, y);
    this.#shaft.style.height = `${length}px`;
    this.#shaft.style.transform = `translateX(-50%) rotate(${turn}rad)`;
    this.#ball.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
  }

  #releaseStick(event: PointerEvent): void {
    if (event.pointerId !== this.#stickFinger) return;
    this.#stickFinger = null;
    this.#aim = null;
    this.#stickBase.classList.remove('held');
    this.#drawStick(0, 0);
  }
}

/** A control's element, its look set by the page's style sheet. */
function part(id: string, role: string): HTMLElement {
  const element = document.createElement('div');
  if (id) element.id = id;
  element.className = role;
  element.dataset['role'] = role;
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
