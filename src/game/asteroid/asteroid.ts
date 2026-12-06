import { Quaternion, Vector3 } from 'three';
import { SeededRandom } from '../../core/random';
import { generateRockShape, type RockShape } from './rockShape';

/** The numbers an asteroid needs. The game passes in the values from the tuning file. */
export interface AsteroidSettings {
  /** Overall size, in world units: the radius of a ball with the same bulk. */
  readonly radius: number;
  /** How far a corner may move in or out, as a fraction of the radius. */
  readonly roughness: number;
  /** The range for how much longer the long side is than the short side. */
  readonly stretch: { readonly least: number; readonly most: number };
  /** The range for how much fatter one end is than the other. */
  readonly eggTaper: { readonly least: number; readonly most: number };
  /** The range the rest spin speed is picked from, in turns per second. */
  readonly restSpinSpeed: { readonly slowest: number; readonly fastest: number };
}

/**
 * The smallest share of the spin that each axis must have, so that every rock
 * visibly turns on all three axes, never only flat or only end over end.
 */
export const MIN_SPIN_AXIS_SHARE = 0.2;

/**
 * A rock's rules: its shape, which way it faces and how it spins.
 *
 * This class holds no drawing code. It uses three.js only for its rotation
 * maths. AsteroidView draws it, and this class does not know the view exists.
 */
export class Asteroid {
  readonly seed: number;
  readonly shape: RockShape;
  /** The direction the rock spins about, of length 1. */
  readonly spinAxis: Vector3;
  /** How fast the rock spins when nothing has hit it, in turns per second. */
  readonly restSpinSpeed: number;
  /** Which way the rock currently faces. */
  readonly orientation: Quaternion;

  constructor(seed: number, settings: AsteroidSettings) {
    this.seed = seed;
    this.shape = generateRockShape(seed, settings);

    // The spin has its own random stream, so a change to the shape generator
    // does not change how existing seeds spin, and the reverse.
    const random = new SeededRandom(seed ^ 0x5bd1e995);
    this.spinAxis = pickTiltedAxis(random);
    this.restSpinSpeed = random.range(settings.restSpinSpeed.slowest, settings.restSpinSpeed.fastest);
    // Start each rock facing a different way, so the same face is not always to the front.
    this.orientation = new Quaternion().setFromAxisAngle(
      new Vector3(...random.direction()),
      random.range(0, Math.PI * 2),
    );
  }

  /** Move the rock on by the time passed since the last update, in seconds. */
  update(seconds: number): void {
    const angle = this.restSpinSpeed * Math.PI * 2 * seconds;
    const turn = new Quaternion().setFromAxisAngle(this.spinAxis, angle);
    // Turn about a fixed axis in the world, not one that turns with the rock.
    this.orientation.premultiply(turn).normalize();
  }
}

/** A random spin axis that has a fair share on each of the three axes. */
function pickTiltedAxis(random: SeededRandom): Vector3 {
  for (;;) {
    const axis = new Vector3(...random.direction());
    if (Math.min(Math.abs(axis.x), Math.abs(axis.y), Math.abs(axis.z)) >= MIN_SPIN_AXIS_SHARE) {
      return axis;
    }
  }
}
