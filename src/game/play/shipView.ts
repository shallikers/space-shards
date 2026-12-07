import { Group, IcosahedronGeometry, Mesh, MeshStandardMaterial } from 'three';
import type { ShipModel } from '../ship/shipModel';
import type { Ship } from './ship';

/** How the ship shows that it cannot be hurt: blinking, a shield bubble, or a gold glow. */
export type InvulnerableLook = 'flash' | 'shield' | 'glow';

export interface ShipViewSettings {
  /** The ship's length, in play-area units. The model is one unit long. */
  readonly length: number;
  /** How far it leans into a turn, in degrees. */
  readonly bank: number;
  /** How quickly it rolls into and out of a lean. */
  readonly bankRate: number;
  readonly invulnerable: {
    readonly look: InvulnerableLook;
    readonly colour: number;
    /** How the shell and the glow breathe: see the tuning file. */
    readonly breathe: {
      readonly rate: number;
      readonly swell: number;
      readonly opacity: number;
      readonly opacityBreath: number;
      readonly glow: number;
      readonly glowBreath: number;
    };
  };
}

/** In the last second of invulnerability, the shell and the glow fade out, and the classic flash blinks faster, to warn that it is ending. */
const WARNING_SECONDS = 1;

/**
 * Draws the ship. It copies the ship's place and heading each frame, leans
 * the model into turns, rolling about its long axis, and lights the engines
 * while it thrusts. While the ship cannot be hurt, it shows it in one of
 * three ways, chosen in the tuning file.
 */
export class ShipView {
  readonly object = new Group();
  readonly #ship: Ship;
  readonly #model: ShipModel;
  readonly #settings: ShipViewSettings;
  readonly #shield: Mesh<IcosahedronGeometry, MeshStandardMaterial>;
  #lean = 0;
  #thrust = 0;
  #time = 0;

  constructor(ship: Ship, model: ShipModel, settings: ShipViewSettings) {
    this.#ship = ship;
    this.#model = model;
    this.#settings = settings;
    model.object.scale.setScalar(settings.length);
    const colour = settings.invulnerable.colour;
    // A faceted bubble round the ship, in keeping with the low-poly look.
    this.#shield = new Mesh(
      new IcosahedronGeometry(settings.length * 0.72, 1),
      new MeshStandardMaterial({
        color: colour, emissive: colour, emissiveIntensity: 0.5, transparent: true, opacity: 0.22, flatShading: true, depthWrite: false,
      }),
    );
    this.#shield.visible = false;
    this.object.add(model.object, this.#shield);
  }

  /**
   * @param invulnerableLeft Seconds before the ship can be hurt, or 0.
   */
  update(seconds: number, invulnerableLeft: number): void {
    const ship = this.#ship;
    const settings = this.#settings;
    this.#time += seconds;
    this.object.position.set(ship.x, ship.y, this.object.position.z);
    this.object.rotation.z = ship.angle;
    const ease = 1 - Math.exp(-settings.bankRate * seconds);
    this.#lean += (ship.turning * ((settings.bank * Math.PI) / 180) - this.#lean) * ease;
    // Turning right rolls the right wing down, away from the viewer.
    this.#model.object.rotation.y = this.#lean;
    this.#thrust += ((ship.thrusting ? 1 : 0) - this.#thrust) * (1 - Math.exp(-12 * seconds));
    this.#model.setThrust(this.#thrust, 0.85 + 0.15 * Math.sin(this.#time * 47));
    this.#showInvulnerable(invulnerableLeft);
  }

  #showInvulnerable(left: number): void {
    const { look, colour, breathe } = this.#settings.invulnerable;
    const on = left > 0;
    // The classic flash blinks, faster in the last second.
    const rate = left < WARNING_SECONDS ? 16 : 7;
    const blink = Math.sin(this.#time * rate * Math.PI) > 0;
    this.#model.object.visible = !(on && look === 'flash' && !blink);
    // The shell and the glow breathe gently, and fade smoothly away over the last second, with no flicker.
    const pulse = 0.5 + 0.5 * Math.sin(this.#time * breathe.rate);
    const fade = Math.min(1, left / WARNING_SECONDS);
    this.#shield.visible = on && look === 'shield';
    if (this.#shield.visible) {
      this.#shield.scale.setScalar(1 + breathe.swell * pulse);
      this.#shield.rotation.z = this.#time * 0.6;
      this.#shield.material.opacity = (breathe.opacity + breathe.opacityBreath * pulse) * fade;
    }
    const glowing = on && look === 'glow';
    this.#model.setHighlight(glowing ? (breathe.glow + breathe.glowBreath * pulse) * fade : 0, colour);
  }

  dispose(): void {
    this.#model.dispose();
    this.#shield.geometry.dispose();
    this.#shield.material.dispose();
  }
}
