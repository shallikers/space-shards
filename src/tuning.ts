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
  rock: {
    /** Radius of a large rock, in world units. */
    largeRadius: 2.2,

    /**
     * How lumpy a rock is. Each corner of the starting shape is pushed in or
     * out by up to this fraction of the radius. 0 gives a smooth ball.
     */
    roughness: 0.28,

    /**
     * Rocks are stretched into ellipse shapes. The seed picks how much longer
     * the long side is than the short side, from this range. 1 means a ball.
     */
    stretch: {
      least: 1.25,
      most: 1.7,
    },

    /**
     * Rocks are egg-shaped. The seed picks how much fatter one end is than
     * the other, from this range. 0.3 means 30% fatter. 0 means no egg shape.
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
  },
} as const;

export type Tuning = typeof tuning;
