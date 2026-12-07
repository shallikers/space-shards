import { Quaternion, Vector3 } from 'three';
import { SeededRandom } from '../../core/random';
import { generateRockShape, type RockShape, type RockShapeOptions } from './rockShape';

/** The numbers an asteroid needs. The game passes in the values from the tuning file. */
export interface AsteroidSettings extends RockShapeOptions {
  /** The range the rest spin speed is picked from, in turns per second. */
  readonly restSpinSpeed: { readonly slowest: number; readonly fastest: number };
  /** The smallest share of the spin each axis must have, so every rock turns on all three. */
  readonly minSpinAxisShare: number;
}

/** Reused on every update, so spinning a rock creates no new objects each frame. */
const turn = new Quaternion();
const axis = new Vector3();

/**
 * The largest possible value for minSpinAxisShare. A direction cannot have
 * more than this share on all three axes at once (it is 1 divided by the
 * square root of 3), so a higher value could never be met.
 */
export const MAX_SPIN_AXIS_SHARE = 0.57;

/**
 * A rock's rules: its shape, which way it faces and how it spins.
 *
 * A rock starts at its rest spin. A hit can change its spin with kickSpin, and
 * settleSpin then eases the speed back to the rest spin, about the new axis.
 *
 * This class holds no drawing code. It uses three.js only for its rotation
 * maths. AsteroidView draws it, and this class does not know the view exists.
 */
export class Asteroid {
  readonly seed: number;
  /** The rock's shape. It can change, for example when a face is struck: see reshape. */
  shape: RockShape;
  /** Goes up by one each time the shape changes, so a view knows to rebuild. */
  shapeVersion = 0;
  /** How long the rock has existed, in seconds. Broken faces record their time on this clock. */
  age = 0;
  /**
   * Where the rock's colour sits in the range of rock colours, from 0 to 1.
   * Pieces of a rock share its tone.
   */
  tone: number;
  /** The direction the rock spins about at first, of length 1. */
  readonly spinAxis: Vector3;
  /** How the rock is spinning now: its axis, with a length of its speed in radians per second. */
  readonly spin: Vector3;
  /** How fast the rock spins when nothing has hit it, in turns per second. */
  readonly restSpinSpeed: number;
  /** Which way the rock currently faces. */
  readonly orientation: Quaternion;

  /**
   * @param shape The rock's shape, if it already has one, for example as a
   * piece of a larger rock. Otherwise the seed makes one.
   */
  constructor(seed: number, settings: AsteroidSettings, shape?: RockShape) {
    this.seed = seed;
    this.shape = shape ?? generateRockShape(seed, settings);
    this.tone = new SeededRandom(seed ^ 0x6a09e667).next();

    // The spin has its own random stream, so a change to the shape generator
    // does not change how existing seeds spin, and the reverse.
    const random = new SeededRandom(seed ^ 0x5bd1e995);
    this.spinAxis = pickTiltedAxis(random, settings.minSpinAxisShare);
    this.restSpinSpeed = random.range(settings.restSpinSpeed.slowest, settings.restSpinSpeed.fastest);
    this.spin = this.spinAxis.clone().multiplyScalar(this.restSpinSpeed * Math.PI * 2);
    // Start each rock facing a different way, so the same face is not always to the front.
    this.orientation = new Quaternion().setFromAxisAngle(
      new Vector3(...random.direction()),
      random.range(0, Math.PI * 2),
    );
  }

  /** Move the rock on by the time passed since the last update, in seconds. */
  update(seconds: number): void {
    this.age += seconds;
    const speed = this.spin.length();
    if (speed === 0) return;
    turn.setFromAxisAngle(axis.copy(this.spin).divideScalar(speed), speed * seconds);
    // Turn about a fixed axis in the world, not one that turns with the rock.
    this.orientation.premultiply(turn).normalize();
  }

  /** Give the rock a new shape, for example when a struck face starts to glow. */
  reshape(shape: RockShape): void {
    this.shape = shape;
    this.shapeVersion += 1;
  }

  /** Carry on from another rock, as a piece of it: the same facing, spin, age and colour. */
  continueFrom(parent: Asteroid): void {
    this.orientation.copy(parent.orientation);
    this.spin.copy(parent.spin);
    this.age = parent.age;
    this.tone = parent.tone;
  }

  /** Add to the spin, in radians per second about each axis, for example when the rock is hit. */
  kickSpin(change: Vector3): void {
    this.spin.add(change);
  }

  /**
   * Ease the spin speed back towards the rest spin, keeping its current axis.
   * @param rate How quickly it settles: the share of the gap closed is about this much per second, for small steps.
   */
  settleSpin(seconds: number, rate: number): void {
    const speed = this.spin.length();
    const rest = this.restSpinSpeed * Math.PI * 2;
    if (speed === 0) {
      this.spin.copy(this.spinAxis).multiplyScalar(rest);
      return;
    }
    const next = rest + (speed - rest) * Math.exp(-rate * seconds);
    this.spin.multiplyScalar(next / speed);
  }
}

/** A random spin axis that has a fair share on each of the three axes. */
function pickTiltedAxis(random: SeededRandom, minShare: number): Vector3 {
  if (!(minShare >= 0 && minShare <= MAX_SPIN_AXIS_SHARE)) {
    throw new Error(`minSpinAxisShare must be between 0 and ${MAX_SPIN_AXIS_SHARE}, but is ${minShare}`);
  }
  for (;;) {
    const axis = new Vector3(...random.direction());
    if (Math.min(Math.abs(axis.x), Math.abs(axis.y), Math.abs(axis.z)) >= minShare) {
      return axis;
    }
  }
}
