/**
 * Space Shards tuning file.
 *
 * Every number that sets the feel of the game lives here, so a play-test
 * result can be applied as a one-line change. The design document,
 * docs/design.md section 2.7, lists what belongs in this file.
 *
 * Distances are in world units. The playfield is 20 world units tall.
 * Times are in seconds.
 */
export const tuning = {
  /** The arcade-machine screen. See docs/design.md section 3. */
  screen: {
    /** Shape of the whole screen, frame included: width divided by height. */
    aspect: 16 / 9,

    /** Shape of the play area inside the frame: width divided by height. */
    playAreaAspect: 4 / 3,

    /**
     * Height of each band above and below the play area, as a share of the
     * screen's height. The side bands take whatever width is left.
     */
    bandHeight: 0.08,
  },

  rock: {
    /** Radius of a large rock, in world units. */
    largeRadius: 2.2,

    /**
     * How lumpy a rock is. Each corner of the starting shape is pushed in or
     * out by up to this fraction of the radius. 0 gives a smooth ball.
     */
    roughness: 0.28,

    /** How many broad bumps and dents shape a rock. The seed picks a number in this range. */
    bumpCount: {
      fewest: 5,
      most: 9,
    },

    /**
     * How far each bump or dent reaches, as the angle from its middle to its
     * edge, seen from the rock's centre, in degrees. A bump is twice this
     * angle across: 70 gives a bump 140 degrees wide. Wider bumps give
     * smoother, broader lumps.
     */
    bumpWidth: {
      narrowest: 35,
      widest: 70,
    },

    /**
     * Extra unevenness at each corner, on top of the bumps, as a share of the
     * largest bump. This keeps the facets from looking too regular.
     */
    cornerWobble: 0.25,

    /**
     * Rocks are stretched into ellipse shapes. The seed picks how much longer
     * the long side is than the short side, from this range. 1 means a ball.
     */
    stretch: {
      least: 1.25,
      most: 1.7,
    },

    /**
     * Rocks are egg-shaped. The seed picks a value from this range. The rock is
     * this much wider at its fat end than at its thin end, as a share of its
     * width: 0.3 makes the fat end 15% wider than the middle and the thin end
     * 15% narrower. 0 means no egg shape.
     */
    eggTaper: {
      least: 0,
      most: 0.3,
    },

    /**
     * Every rock always has a gentle rest spin. Its seed picks the speed from
     * this range, in turns per second.
     */
    restSpinSpeed: {
      slowest: 0.03,
      fastest: 0.1,
    },

    /**
     * How tilted the rest spin must be. Each of the three axes gets at least
     * this share of the spin, so every rock turns both flat and end over end.
     * Must be between 0 and 0.57. Higher values give a more even tumble.
     */
    minSpinAxisShare: 0.2,
  },
} as const;

export type Tuning = typeof tuning;
