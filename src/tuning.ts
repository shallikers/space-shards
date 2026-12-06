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
