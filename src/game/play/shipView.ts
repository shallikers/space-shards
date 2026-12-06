import { Group } from 'three';
import type { ShipModel } from '../ship/shipModel';
import type { Ship } from './ship';

export interface ShipViewSettings {
  /** The ship's length, in play-area units. The model is one unit long. */
  readonly length: number;
  /** How far it leans into a turn, in degrees. */
  readonly bank: number;
  /** How quickly it rolls into and out of a lean. */
  readonly bankRate: number;
}

/**
 * Draws the ship. It copies the ship's place and heading each frame, leans
 * the model into turns, rolling about its long axis, and lights the engines
 * while it thrusts.
 */
export class ShipView {
  readonly object = new Group();
  readonly #ship: Ship;
  readonly #model: ShipModel;
  readonly #settings: ShipViewSettings;
  #lean = 0;
  #thrust = 0;
  #time = 0;

  constructor(ship: Ship, model: ShipModel, settings: ShipViewSettings) {
    this.#ship = ship;
    this.#model = model;
    this.#settings = settings;
    model.object.scale.setScalar(settings.length);
    this.object.add(model.object);
  }

  update(seconds: number): void {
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
  }

  dispose(): void {
    this.#model.dispose();
  }
}
