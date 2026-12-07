/**
 * Space Shards tuning file.
 *
 * Every number that sets the feel of the game lives here, so a play-test
 * result can be applied as a one-line change. The design document,
 * docs/design.md section 2.8, lists what belongs in this file.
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

  /**
   * The phone version, held sideways. See docs/design.md section 10. The play
   * area stays 4:3; the frame takes the phone's shape, so the side panels
   * widen to fill it.
   */
  phone: {
    /** The narrowest and widest the whole screen can be, width over height. Phones are about 2:1. */
    narrowest: 16 / 9,
    widest: 2.4,
    /** Height of each band, as a share of the screen's height: just enough for its text. */
    bandHeight: 0.07,
    /** The band's text, as a share of its desktop size, to fit the slimmer band. */
    bandText: 0.85,
    /** How far each letter of SPACE and SHARDS stands from the play area's edge, in frame units: they hug it, leaving the outer corners for the thumbs. */
    wordInset: 0.85,
    /** Menu items: bigger and further apart, so a finger can press them. */
    menu: { itemHeight: 1.3, itemSpacing: 2.8 },
    /**
     * The raised button behind each menu item: a purple face, a lilac rim that turns gold when chosen.
     * Its bevel and corner radius are shares of its height. Roughness and metalness set its sheen.
     */
    buttons: { face: 0x24164f, rim: 0x8f78dc, chosenRim: 0xffc21f, padding: 0.9, height: 0.74, rimWidth: 0.1, bevel: 0.06, corner: 0.22, roughness: 0.55, metalness: 0.08 },
    /**
     * How the right thumb's stick steers. The ship turns towards where the
     * stick points, at its usual turn speed. Within easeDegrees of the
     * stick's direction it turns more gently, so it lines up without
     * wobbling past. Below deadZone, a resting thumb does nothing.
     * How it thrusts is chosen in OPTIONS or the pause menu, for play-testing:
     * - With a button: a blue thrust button above the fire button.
     * - With the stick: pushed past thrustShare of the way to its edge, with
     *   the ship facing within alignDegrees of the way it is pushed. So a
     *   hard push to a new direction turns the ship first, then moves it. A
     *   ring round the stick's base glows while pushed that far, and the
     *   phone gives a tick of vibration lasting thrustTick milliseconds as
     *   the thumb gets there, where the phone allows it.
     */
    stick: { deadZone: 0.2, easeDegrees: 12, thrustShare: 0.85, alignDegrees: 25, thrustTick: 15 },
    /**
     * A thumb cannot dab thrust as lightly as a finger on a key, so on a
     * phone each thrust starts at this share of full strength and builds to
     * full over this many seconds. A quick dab gives a small push; a long
     * hold flies as the keyboard does.
     */
    thrustRamp: { start: 0.3, seconds: 0.5 },
    /**
     * The fire button and the stick, in frame units unless stated.
     * - size: their width across, where there is room. On a squarer phone they shrink to fit beside the words.
     * - fill: the most of the clear strip beside the words they may fill, as a share.
     * - fromBottom: how far above the screen's bottom edge their middles sit.
     * - bottomGap: the least gap below them, so they never touch the edge.
     * - reach: how far a thumb moves the stick to push it all the way, as a share of its width.
     * - slack: a margin round each control, as a share of its width, that still catches a thumb.
     * - letterHalf: half a side letter's width, as a share of its height, so the controls keep clear of the letters.
     */
    controls: {
      size: 2.3, fill: 0.92, fromBottom: 1.75, bottomGap: 0.2, reach: 0.3, slack: 0.25, letterHalf: 0.45,
      /**
       * When a button thrusts, fire and thrust share the left thumb: two
       * smaller buttons, set diagonally, thrust above. Their size is a share
       * of the single fire button's, and each is moved from where the single
       * button sits by these shares of its size, across and up.
       */
      pair: { share: 0.62, fire: { across: 0.2, up: -0.18 }, thrust: { across: -0.2, up: 0.5 } },
    },
  },

  /** The frame's artwork. See docs/design.md section 3. Distances are in frame units: the screen is 9 tall. */
  frame: {
    letters: {
      /** Height of each letter. */
      height: 0.95,
      /** How far the letters lean forward: sideways shift per unit of height. */
      slant: 0.22,
      /** Depth of each letter, as a share of its height. */
      depth: 0.22,
      /** Colour of the letters' faces: gold. */
      faceColour: 0xffc21f,
      /** Colour of the letters' sides and bevelled edges: dark amber. */
      edgeColour: 0x7a2e0c,
      /** How far each letter turns to face the play area, in radians, so its bevelled side shows. */
      turn: 0.38,
      /** How far each letter tips back, in radians, so its bevelled top edge shows. */
      tip: 0.22,
      /** How far the bevel cuts in from each letter's outline, as a share of its height. */
      bevelSize: 0.038,
      /** How far the bevel cuts back from each letter's face, as a share of its height. */
      bevelDepth: 0.046,

      /** How long a letter takes to fly in, in seconds. */
      flyInSeconds: 0.7,
      /** The pause between one letter starting to fly in and the next, in seconds. */
      flyInStagger: 0.09,
      /** Strength of the bounce as a letter lands. 0 means none. 0.17 overshoots by about a tenth. */
      flyInOvershoot: 0.17,
      /** How long the letters shake, in seconds. */
      shakeSeconds: 0.6,
      /** How far a letter moves at the start of a shake. */
      shakeDistance: 0.12,
      /** How far a letter tilts at the start of a shake, in radians. */
      shakeTilt: 0.15,
      /** How long a letter takes to shrink into the distance and come back, in seconds. */
      recedeSeconds: 1.6,
      /** The pause between one letter starting to recede and the next, in seconds. */
      recedeStagger: 0.12,
      /** How small a letter gets at its furthest, as a share of its size. */
      recedeSmallest: 0.05,
      /** How much a letter swells and shrinks while pulsing, as a share of its size. */
      pulseAmount: 0.06,
      /** How long one slow pulse takes, from large to small and back, in seconds. */
      pulseSeconds: 4,
      /** How far each letter's pulse lags the one before, as a share of a pulse. Makes a slow wave down each word. */
      pulseLag: 0.12,
    },

    /** The cabinet's plastic, and the light falling on it. */
    plastic: {
      /** Where the light comes from, in degrees, anticlockwise from the right: 135 is the upper left. */
      lightAngle: 135,
      /** How much brighter the plastic is towards the light, and darker away from it. 0 means even. */
      sheen: 0.22,
      /** Width of the bevelled edge round the play area. */
      bevelWidth: 0.16,
      /** Colour of the bevel where it faces away from the light. */
      bevelShadow: 0x0d0618,
      /** Colour of the bevel where it faces the light. */
      bevelHighlight: 0x8f78c4,
    },

    background: {
      /** Colour at the top of the starfield: deep purple. */
      topColour: 0x2a0f4a,
      /** Colour at the bottom of the starfield: midnight blue. */
      bottomColour: 0x0a0b2e,
      /** Roughly how many stars across the screen's height. */
      starDensity: 26,
      /** How quickly the stars twinkle. 0 means they stay still. */
      twinkleSpeed: 1.6,
      /** How much a star dims as it twinkles, from 0 (steady) to 1 (fades out completely). */
      twinkleDepth: 0.35,
      /** The share of places in the starfield that hold a star, from 0 to 1. */
      starShare: 0.28,
      /** The smallest and largest star, as a share of the space between stars. */
      starSize: { smallest: 0.04, largest: 0.12 },
    },

    /** The light falling on the letters and the frame's rocks. */
    lights: {
      /** Strength of the main light, from above and in front. */
      key: 3,
      /** Strength of the soft light from every side, so the shadowed faces are not black. */
      ambient: 0.45,
    },

    /**
     * The sweeping rings, like a planet's rings seen at an angle. Frame units
     * are measured from the middle of the screen, with y up.
     */
    rings: {
      /** The rings' shared centre. */
      centre: { x: 0, y: 0 },
      /** Tilt, in degrees, anticlockwise. Negative sweeps from upper left to lower right. */
      tilt: -27,
      /** How flat the rings are: height divided by width. 1 is a circle. */
      flatness: 0.3,
      /** The width of each ring, from its centre to its edge. Up to 8 rings, in any order: rocks refer to rings by their place in this list. */
      radii: [6.9, 7.35, 7.9, 8.6, 6.45, 9.35, 6.1, 10.2],
      /** Thickness of each ring's line. */
      lineWidth: 0.025,
      /** Colour of the rings: pale blue. */
      colour: 0xbfd4ff,
      /** How bright the rings are, from 0 (hidden) to 1. */
      brightness: 0.7,
      /** Width of the soft glow round each ring, as a multiple of its line's thickness. */
      glowWidth: 6,
      /** How bright the glow is, compared with the line. */
      glowStrength: 0.35,
      /** Where round the rings they glow brightest, in degrees. */
      streakAngle: -34,
      /** How bright the rings are away from their brightest stretch, from 0 (hidden) to 1 (even all round). */
      streakFloor: 0.35,
    },

    /**
     * Our own rocks, riding the rings. Each sits on a ring, a given angle round
     * it, in degrees. Each tumbles at its rest spin. The rings that show most
     * carry the most rocks. Rocks on one ring are evenly spaced, so they never
     * bunch, as a ring's rocks all drift at the same speed. Rings 5 and 7 run
     * mostly off the screen, so ring 5 carries one rock and ring 7 none.
     */
    rocks: [
      { seed: 3, radius: 0.4, ring: 0, angle: 0 },
      { seed: 100, radius: 0.36, ring: 0, angle: 120 },
      { seed: 2024, radius: 0.4, ring: 0, angle: 240 },
      { seed: 9, radius: 0.42, ring: 1, angle: 22 },
      { seed: 42, radius: 0.34, ring: 1, angle: 112 },
      { seed: 7, radius: 0.38, ring: 1, angle: 202 },
      { seed: 15, radius: 0.3, ring: 1, angle: 292 },
      { seed: 61, radius: 0.32, ring: 2, angle: 45 },
      { seed: 88, radius: 0.36, ring: 2, angle: 135 },
      { seed: 123, radius: 0.4, ring: 2, angle: 225 },
      { seed: 256, radius: 0.28, ring: 2, angle: 315 },
      { seed: 512, radius: 0.34, ring: 3, angle: 67 },
      { seed: 777, radius: 0.38, ring: 3, angle: 157 },
      { seed: 1984, radius: 0.42, ring: 3, angle: 247 },
      { seed: 31, radius: 0.3, ring: 3, angle: 337 },
      { seed: 57, radius: 0.36, ring: 4, angle: 10 },
      { seed: 404, radius: 0.32, ring: 4, angle: 190 },
      { seed: 999, radius: 0.4, ring: 6, angle: 100 },
      { seed: 1337, radius: 0.34, ring: 6, angle: 280 },
      { seed: 2718, radius: 0.38, ring: 5, angle: 40 },
    ],

    /** How fast the rocks drift round the innermost ring, in degrees per second. Outer rings drift more slowly. */
    rockDriftSpeed: 3,

    /** Colour of the rocks in the frame: dusky violet, so they sit back behind the game. */
    rockColour: 0x55477a,

    /** The numbers in the top band: the level at the left, the high score in the centre and the score at the right. Their digits roll up on number wheels when they change. */
    score: {
      label: 'SCORE',
      /** The high score's label, at the top centre. The score itself is at the top right. */
      highLabel: 'HIGH',
      /** The level's label, at the top left. */
      levelLabel: 'LEVEL',
      /** How many digits the level shows, with a zero in front. */
      levelDigits: 2,
      /** Shown in place of the level while the game is paused. */
      pausedLabel: 'PAUSED',
      /** How many digits the score shows, with zeros in front. */
      digits: 6,
      /** Height of the score's letters. */
      height: 0.3,
      /** How much the numbers and labels light themselves, from 0 to 1. */
      glow: 0.12,
      wheels: {
        /** The fastest a digit's wheel turns, in digits per second. */
        maxSpeed: 7,
        /** How gently a wheel slows as it reaches its digit: higher slows later and more sharply. */
        ease: 3,
      },
    },

    /** The small text in the bottom band's corners: the company at the left and the version number at the right. */
    corners: {
      /** Height of the letters. */
      height: 0.22,
      /** Colours: dim, so they stay in the background. */
      dimFace: 0x8f5d10,
      dimEdge: 0x3a1606,
      /** How much the letters light themselves, from 0 to 1: barely, so they stay dim. */
      glow: 0.03,
    },
  },


  /**
   * The menu and its screens, shown in the play area. See docs/design.md section 4.
   * Sizes are in play-area units: the play area is 20 tall and about 26.7 wide.
   */
  shell: {
    /** Colours of bright text, such as the chosen menu item: gold. Glow is how much the faces light themselves, from 0 to 1. */
    bright: { face: 0xffc21f, edge: 0x7a2e0c, glow: 0.12 },
    /** Colours of dim text, such as menu items not chosen: dark amber. */
    dim: { face: 0x8f5d10, edge: 0x3a1606, glow: 0.03 },

    menu: {
      /** Height of each menu item's letters. */
      itemHeight: 1.15,
      /** Distance from one menu item to the next, top to bottom. */
      itemSpacing: 2.1,
      /** How much the chosen item swells and shrinks, as a share of its size. */
      pulseAmount: 0.06,
      /** How long one swell and shrink of the chosen item takes, in seconds. */
      pulseSeconds: 1.4,
      /** How far the chosen item tips back, in radians, so its face and bevel catch the light. */
      tip: 0.5,
      /** How quickly an item tips forward or back, in seconds. */
      tipSeconds: 0.15,
    },

    /**
     * Height of the largest text: READY PLAYER ONE and headings such as HIGH
     * SCORES. READY PLAYER ONE fits on one line in about 70% of the play
     * area's width, leaving padding either side. Every other size is smaller.
     */
    headingHeight: 1.35,
    /** Height of the lines of the high score table. */
    tableHeight: 0.85,
    /** Height of small notes, such as PRESS ANY KEY. */
    noteHeight: 0.6,

    credits: {
      /** Height of the credits' letters. */
      lineHeight: 0.62,
      /** Distance from one line of the credits to the next. */
      lineSpacing: 1.1,
      /** How fast the credits scroll up, in play-area units per second. */
      scrollSpeed: 1.8,
    },

    /** The controls screen's lines: their height, the distance between them, the gap between each key and what it does, and the tips' height, smaller so the longest fits. */
    controls: { lineHeight: 0.9, lineSpacing: 1.55, gap: 1.8, tipHeight: 0.66 },

    /** How long the menu waits untouched before attract mode starts, in seconds. */
    idleSeconds: 40,

    attract: {
      /** How long the high scores show in attract mode, in seconds, before the credits. */
      highScoresSeconds: 7,
      /** How long PRESS ANY KEY takes to blink on and off, in seconds. */
      blinkSeconds: 1,
      /** The share of each blink that PRESS ANY KEY is showing. */
      blinkOnShare: 0.6,
    },

    /** How long READY PLAYER ONE shows before play starts, in seconds. */
    readySeconds: 2.6,

    /** After the screen changes, input is ignored for this long, in seconds, so one key press does not count twice. */
    inputPause: 0.3,


    highScores: {
      /** How many places the table has. */
      places: 10,
      /** The table before anyone has played: the made-up ShalliGames team. */
      starting: [
        { initials: 'SHG', score: 50000 },
        { initials: 'ACE', score: 45000 },
        { initials: 'ZAP', score: 40000 },
        { initials: 'ROK', score: 35000 },
        { initials: 'PEW', score: 30000 },
        { initials: 'NEO', score: 25000 },
        { initials: 'MAX', score: 20000 },
        { initials: 'JET', score: 15000 },
        { initials: 'SKY', score: 10000 },
        { initials: 'DOT', score: 5000 },
      ],
    },
  },

  /** The player's ship. A mock-up for now, until the ship is designed. */
  ship: {
    /** Length of the ship in the game, in play-area units. A large rock is 4.4 across. */
    length: 1.3,
    /** Mock-up colours: a pale silver hull, gunmetal engine pods, dark skids, a gold canopy and an orange engine glow. */
    hull: 0xd6dbe6,
    engine: 0x7d8799,
    skid: 0x2a2d36,
    cockpit: 0xffc21f,
    glow: 0xff8a2a,
  },

  /** The lives, shown as small ships in the frame above SHARDS. */
  lives: {
    /** How many lives the player starts with. */
    count: 3,
    /** Distance between the ships, as a multiple of a ship's length. */
    spacing: 1.25,
    /** How far each ship leans to the right of upright, in degrees. */
    lean: 30,
    /**
     * Each ship spins slowly about its own long axis, at its own speed within
     * this range, in turns per second. The same range as the rocks' rest spin.
     */
    spinSpeed: { slowest: 0.03, fastest: 0.1 },
  },

  /**
   * The stars behind the play area, in the game and behind the menus. They
   * are kept dim and small, so the rocks, ship and bullets stay the
   * brightest things on screen. Sizes are in play-area units: the play area
   * is 20 tall. Speeds are in play-area units a second.
   */
  stars: {
    /** From the furthest layer to the nearest: the far ones are more, smaller, dimmer and slower. */
    layers: [
      { count: 240, size: { smallest: 0.07, largest: 0.11 }, brightness: { dimmest: 0.3, brightest: 0.5 }, speed: 0.06 },
      { count: 100, size: { smallest: 0.11, largest: 0.16 }, brightness: { dimmest: 0.45, brightest: 0.7 }, speed: 0.14 },
      { count: 30, size: { smallest: 0.16, largest: 0.22 }, brightness: { dimmest: 0.6, brightest: 0.85 }, speed: 0.3 },
    ],
    /** The way the sky drifts: slowly leftwards and a little down. */
    direction: { x: -1, y: -0.25 },
    /** Twinkles a second, slowest and fastest, and how far a star dims as it twinkles. */
    twinkle: { slowest: 0.15, fastest: 0.6, depth: 0.6 },
    /** Pure white, and a few cool and warm whites. */
    tints: [0xffffff, 0xcfe0ff, 0xdde8ff, 0xfff1d6, 0xffe2c4],
    /**
     * The smallest a star is drawn, in pixels. A smaller star is drawn this
     * size but dimmer, giving the same light, so it does not shimmer as it
     * drifts between pixels.
     */
    smallestPixels: 3,
    /** How far out from a star's middle its full brightness reaches before fading to its edge, from 0 (all soft glow) to 1 (a hard dot). */
    core: 0.4,
  },

  /** The rocks drifting slowly behind the menu. */
  menuRocks: {
    /** How many of the game's rocks drift behind the menus. Each is a size its material really passes through in play. */
    count: 11,
    /** How often each material appears, out of the total. */
    materials: { slate: 1, grey: 2, iron: 1 },
    /** They drift at this share of their speed in play, so the menus stay calm. */
    speedShare: 0.5,
    /** The wait between saucers passing behind the menus, in seconds, picked between these. They pass silently. */
    saucerGap: { fewest: 12, most: 20 },
    /** The first saucer comes after this share of the usual wait, so it is seen soon. */
    firstSaucerShare: 0.5,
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

  /**
   * The sound effects, made in the browser. Pitches are in hertz, times in
   * seconds, volumes from 0 to 1. See docs/design.md section 6.
   */
  sound: {
    /** The master volume at the loudest setting, for every sound at once. */
    loudest: 0.85,
    /** The volume setting a new player starts with, from 0 to 10. */
    defaultVolume: 7,
    /** The shot: a square wave falling fast from one pitch to another, the classic "pew". */
    shot: { startHz: 1500, endHz: 220, seconds: 0.13, volume: 0.3 },
    /**
     * A rock being hit: a low thump with deep noise over it. One value per
     * size, large to small: bigger rocks thump lower and rumble deeper and longer.
     */
    rockHit: {
      thumpHz: [48, 62, 78, 115],
      cutoffHz: [240, 330, 440, 750],
      seconds: [0.5, 0.42, 0.34, 0.22],
      volume: 0.55,
      /** A rock that breaks is this many times louder, and this many times longer. */
      breakLouder: 1.6,
      breakLonger: 1.7,
    },
    /** Rocks bumping together: a short, soft knock, louder the harder they meet. */
    rockBump: { seconds: 0.16, volume: 0.3, fullAt: 5 },
    /** The saucer's morse beeps: a pure tone, heard from the side of the screen the saucer is on. */
    saucerBeep: { hz: 1180, volume: 0.12 },
    /** The saucer being shot down: a brighter, shorter crash than a rock's. */
    saucerExplosion: { thumpHz: 90, cutoffHz: 1600, seconds: 0.9, volume: 0.8 },
    /** The ship's explosion: the longest, deepest rumble. */
    shipExplosion: {
      /** A sharp, bright crack at the moment of impact. */
      crack: { thumpHz: 150, cutoffHz: 5000, seconds: 0.3, volume: 0.7 },
      /** The deepest, longest boom in the game. */
      boom: { thumpHz: 30, cutoffHz: 520, seconds: 2.6, volume: 1 },
      /** A buzzing tone sliding down, like the ship's power dying. */
      fall: { startHz: 520, endHz: 38, seconds: 1.4, volume: 0.2, filterRatio: 2 },
      /** Small crackles scattered over a moment after the boom, like pieces breaking off. */
      crackles: { thumpHz: 95, cutoffHz: 2400, seconds: 0.18, volume: 0.35, count: 6, afterSeconds: 0.1, withinSeconds: 1.3 },
    },
    /** The shape of every rumble: how the thump falls and fades, and how the noise darkens. */
    rumble: { thumpRise: 1.5, thumpFall: 0.4, thumpFade: 0.6, darken: 0.4, filterQ: 1.5 },

    /**
     * The background music: slow pads drifting through four chords in D
     * minor, with chimes like distant stars, all in a long echo. Notes are
     * MIDI numbers: 60 is middle C. See docs/design.md section 6.
     */
    music: {
      /** The music's volume, under the sound effects. */
      volume: 0.35,
      /** D minor 9, B flat major 7, F major 9, G minor 9. */
      chords: [
        [38, 50, 57, 60, 64, 65],
        [34, 46, 53, 57, 62],
        [41, 53, 57, 60, 64, 67],
        [43, 50, 53, 57, 58, 62],
      ],
      /** How long each chord lasts, in seconds. */
      chordSeconds: 9,
      /** How long each chord takes to swell in, and to fade, in seconds. */
      swellSeconds: 3.5,
      /** The chimes' notes: D minor pentatonic, high up. */
      chimeNotes: [74, 77, 79, 81, 84, 86, 89],
      /** Chimes during each chord. */
      chimesPerChord: { fewest: 1, most: 3 },
      /** How bright the pads are, in hertz: lower is softer. */
      padBrightness: 1100,
      /** The pads start and end each chord darker: this share of their brightness. */
      padDarkest: 0.6,
      /** All of a chord's pads together reach this volume. */
      padVolume: 0.5,
      /** Each pad note is two tones this many cents apart from the note, so they shimmer. 100 cents is a semitone. */
      padDetune: 6,
      /** The chimes: how long each rings, how fast it strikes, and the volume of its note and its overtone. */
      chime: { ringSeconds: 3, strikeSeconds: 0.02, volume: 0.09, overtoneVolume: 0.025 },
      /** How long the echo lasts, in seconds. */
      reverbSeconds: 4,
    },
  },

  /** How the game plays. See docs/design.md section 2 for the rocks and section 5 for the ship. Speeds are in play-area units per second. */
  play: {
    /**
     * The mouse, on a desktop: a left click fires, the right button thrusts
     * while held, and the wheel turns. Each click of the wheel turns the ship
     * stepDegrees. Clicks stack up, to at most mostDegrees waiting, and the
     * ship works through them at its usual turn speed.
     */
    mouse: { stepDegrees: 5, mostDegrees: 30 },
    ship: {
      /** How fast the ship turns, in degrees per second. */
      turnSpeed: 300,
      /** How quickly thrust speeds the ship up, in units per second, every second. */
      thrust: 16,
      /** The ship's top speed. */
      topSpeed: 14,
      /**
       * The gentle drag of space: with no thrust, the ship loses about this
       * share of its speed each second, so it coasts slowly to a halt.
       */
      drag: 0.25,
      /** The brake's extra drag, on top of space's own, while the brake is held. A slow brake, not a sudden stop. */
      brake: 0.9,
      /**
       * The points round the ship's outline that can hit a rock, in ship
       * lengths, nose up: the nose, along both arms, the wingtips, the notch
       * at the back and the middle.
       */
      hitPoints: [
        [0, 0.55], [0.13, 0.2], [-0.13, 0.2], [0.27, -0.13], [-0.27, -0.13],
        [0.4, -0.45], [-0.4, -0.45], [0.18, -0.31], [-0.18, -0.31], [0, -0.2], [0, 0],
      ] as [number, number][],
      /** How far the ship leans into a turn, in degrees, rolling about its long axis. */
      bank: 35,
      /** How quickly the ship rolls into and out of a lean: the share of the gap closed about this much per second. */
      bankRate: 8,
    },

    bullets: {
      /** How fast a bullet flies, on top of the ship's own speed. */
      speed: 26,
      /** How long a bullet flies before it fades, in seconds. With the speed, this sets its range. */
      lifetime: 0.85,
      /** The most bullets in flight at once, as in the classic game. */
      most: 4,
      /** With fire held down, the time between shots, in seconds: 4 a second. A press always fires at once. */
      heldEvery: 0.25,
      /** The bullet's length, for drawing. */
      length: 0.5,
      /** Colour: the game's gold. */
      colour: 0xffd24a,
    },

    /**
     * The rock sizes, from large to small: large, large-medium, medium and
     * small. Each list holds one value per size. Only iron uses
     * large-medium: see materials.
     */
    rocks: {
      /** Radius of each size. The large radius matches the rock settings above. */
      radius: [2.2, 1.65, 1.25, 0.7],
      /** Hits each size takes to split or burst, before a material's change. See docs/design.md section 2.4. */
      hits: [3, 2, 2, 1],
      /** Points for destroying a rock of each size, as in the classic game, before a material's share. */
      score: [20, 35, 50, 100],
      /** Drift speed of each size. Smaller rocks drift faster. Each hit's knock eases back to this. */
      driftSpeed: [1.6, 2.1, 2.6, 3.8],
      /** How many pieces each size breaks into, unless its material says otherwise. Small rocks burst into debris. */
      pieces: [{ fewest: 2, most: 3 }, { fewest: 2, most: 3 }, { fewest: 2, most: 4 }],
      /** How hard a hit knocks a rock of each size, as a change in its speed. A large rock is knocked less than a medium one. Kept small, so a hit does not push a rock far out of the way. */
      knock: [0.3, 0.45, 0.6, 0],
      /** How hard a hit spins a rock of each size up, in radians per second. Hits off-centre spin it more. */
      spinKick: [1.6, 2.1, 2.6, 0],
      /**
       * What rocks are made of: the harder, the more it is worth. Each piece
       * keeps its rock's material.
       * - hitsChange: hits added at every size (at least one hit always).
       * - scoreShare: the size's score is multiplied by this.
       * - share: how common it is among new rocks, once fully grown.
       * - fromLevel: the first level it appears on. That level always has at
       *   least one, so the player meets it.
       * - growLevels: over how many levels its share grows to full.
       * - sizes: the sizes it passes through as it breaks, ending with the
       *   size that bursts.
       * - pieces: how many pieces each break gives, if not the size's usual.
       */
      materials: {
        /** Brittle: one hit fewer, and shatters from large straight into many small pieces. Half points. Arrives on level 3. */
        slate: { hitsChange: -1, scoreShare: 0.5, share: 1 / 4, fromLevel: 3, growLevels: 3, sizes: [0, 3], pieces: { fewest: 4, most: 6 } },
        /** Ordinary: large, then medium, then small, as in the classic game. Every level has it. */
        grey: { hitsChange: 0, scoreShare: 1, share: 2 / 3, fromLevel: 1, growLevels: 1, sizes: [0, 2, 3] },
        /** Hard: one hit more, and splits into only two big pieces, so it takes an extra break. Double points. Arrives on level 5. */
        iron: { hitsChange: 1, scoreShare: 2, share: 1 / 4, fromLevel: 5, growLevels: 4, sizes: [0, 1, 2, 3], pieces: { fewest: 2, most: 2 } },
      },
      /** How quickly speed and spin settle back after a hit: the share of the gap closed about this much per second. */
      settle: 0.6,
      /** A rock drifting in heads towards the screen at no less than this share of its drift speed, so every rock arrives. */
      enterSpeed: 0.35,
      /** How fast pieces fly apart when a rock splits, on top of the rock's own movement. */
      splitSpeed: 3,
      /** A rock's size for hitting things, as a share of its radius. Rocks are lumpy, so a little less than the radius. */
      hitShare: 0.85,
      /**
       * A ship or bullet hits a rock when it touches the rock's outline as
       * drawn, shrunk to this share, so a graze at a jagged corner is forgiven.
       */
      outlineShare: 0.95,
      /**
       * The broken faces left when a rock breaks: rough surfaces of
       * triangles. spacing is the distance between their corners, as a share
       * of the rock's average edge, so the triangles match the rock's own.
       * roughness is how far each corner stands out from flat, as a share of
       * the spacing.
       */
      breakSurface: { spacing: 1, roughness: 0.3 },
      /** How many faces round the one a shot strikes glow too: 0 for that face alone, up to 1 for every face turned that way. */
      hitGlowSpread: 0.25,
      /** How bouncy rocks are when they bump into each other: 1 keeps all their speed along the bump, 0 none. */
      bounce: 0.9,
      /** How far the struck face's glow tips towards the viewer, so it shows. */
      hitGlowTilt: 0.3,
      /** The most pieces a rock cracks into before the smallest crumble to dust. Slate needs many to reach small. */
      mostCracks: 24,
    },

    /** How the rocks in play are coloured. */
    rockLook: {
      /**
       * Each material's colours. A rock picks its own colour between them,
       * so rocks of one material vary a little but always read as that
       * material.
       */
      colours: {
        slate: [0x55657c, 0x64758e],
        grey: [0x7d807a, 0x8c8c8c, 0x8e8371],
        iron: [0x9a5233, 0xab6741],
      },
      /** How much each face's shade varies, as a share of its brightness. */
      faceShade: 0.09,
      /** How much lighter freshly broken rock is than the weathered surface. */
      freshLighten: 0.28,
      /** The glow of a fresh break: hot orange, cooling over this many seconds. */
      heat: { colour: 0xff6a1a, seconds: 1.4 },
    },

    /** The debris a small rock bursts into, and the chips and sparks a hit throws off. */
    debris: {
      /** How many pieces a small rock bursts into. */
      burstPieces: 10,
      /** How long debris takes to fade out, in seconds. */
      fadeSeconds: 1,
      /** How fast debris flies out. */
      speed: 4,
      /** Size of each piece of debris. */
      size: 0.16,
      /** How many sparks a hit throws off. */
      sparks: 5,
      /** How long a spark lasts, in seconds. */
      sparkSeconds: 0.3,
      /** Colour of the sparks: hot orange. */
      sparkColour: 0xffa640,
      /** How many pieces the ship breaks into when it is hit. */
      shipPieces: 42,
      /** How long the ship's pieces take to fade out, in seconds. Longer than rock debris, for a more dramatic end. */
      shipFadeSeconds: 2.6,
      /** Dust from a crumbled piece: specks to start with, more for each unit of the piece's radius, and their size, in debris sizes. */
      crumbleDust: { count: 3, perRadius: 5, size: 0.6 },
      /** Grit chipped off a struck face, in the rock's colour: how many specks, and their size, in debris sizes. */
      grit: { count: 2, size: 0.6 },
    },

    /** The flash and shock ring when the ship is destroyed. */
    explosion: {
      /** How long the flash lasts, in seconds. */
      flashSeconds: 0.6,
      /** How large the flash grows, as a radius. */
      flashSize: 4.2,
      /** How long the shock ring takes to spread and fade, in seconds. */
      ringSeconds: 1.6,
      /** How far the shock ring spreads, as a radius. */
      ringSize: 9,
      /** Colour of the flash and the ring: white-hot gold. */
      colour: 0xffe08a,
      /** Extra bursts of sparks after the first, and the gap between them, in seconds. */
      afterBursts: 4,
      afterBurstGap: 0.3,
    },

    /** The ship cannot be hurt for a few seconds each time it arrives. */
    invulnerable: {
      /** How long, in seconds. */
      seconds: 3,
      /**
       * How it shows: 'flash' blinks the ship as in the classic game, 'shield'
       * puts a faceted bubble round it, and 'glow' lights the ship gold. Add
       * ?shield=flash (or shield or glow) to the address to try each.
       */
      look: 'shield' as 'flash' | 'shield' | 'glow',
      /** Colour of the shield and the glow. */
      colour: 0xffd24a,
      /** How the shell and the glow breathe: breaths per second (in radians), and how much the shell swells, its opacity and the glow's strength, each a base plus a breathing part. */
      breathe: { rate: 3, swell: 0.04, opacity: 0.2, opacityBreath: 0.08, glow: 0.35, glowBreath: 0.35 },
    },

    /** Flying saucers: rare, worth a lot, and gone if not shot. See docs/design.md section 8. */
    saucers: {
      /** The first level saucers visit. */
      fromLevel: 2,
      /** The wait before each saucer comes, in seconds of play, picked between these. */
      gapSeconds: { fewest: 14, most: 24 },
      /** Points for shooting one down: ten small rocks' worth. */
      score: 1000,
      /** Its size for hitting things, and for drawing: the radius of its disc. */
      radius: 0.8,
      /** The radius of the circles it flies. */
      loopRadius: 3,
      /** How long each circle takes, in seconds. */
      loopSeconds: 2.4,
      /** How fast it drifts across the screen as it circles. It takes about 12 seconds to cross. */
      driftSpeed: 2.8,
      /** How fast it spins about its middle, in turns per second. */
      spinSpeed: 0.8,
      /** How far above or below the middle its path may run, as a share of half the play area's height. */
      pathHeight: 0.55,
      /**
       * It steers clear of the ship if it can, by sliding the line it drifts
       * along up or down. Its circles never change. It looks this many
       * seconds ahead, dodges when it would pass closer than the clearance
       * (middle to middle), slides at up to this speed, eases in and out at
       * this rate, and drifts back to its own line at the return speed.
       */
      dodge: { lookSeconds: 3, clearance: 3, speed: 5, easing: 14, returnSpeed: 1 },
      /** Its morse message, in dots and dashes: SHARDS. Its lights blink and it beeps in time. */
      morse: '... .... .- .-. -.. ...',
      /** How long one morse dot lasts, in seconds. */
      morseUnit: 0.07,
      /** Colours: a silver disc, a dark band round the rim, a cyan dome, and pink lights. */
      look: { hull: 0xb8c2cc, band: 0x3a4a5e, dome: 0x5fe8ff, lights: 0xff4fa8, lightCount: 8, tilt: 62, domeGlow: 0.9, lightsOn: 2.5, lightsOff: 0.15 },
      /** The points shown where one is shot down: how tall (half a heading), and for how many seconds. */
      points: { height: 0.675, seconds: 1.2 },
      /** The pieces it breaks into, for each of its colours: how many, and how much faster, bigger and brighter than rock dust. */
      debris: { count: 10, faster: 1.4, bigger: 1.4, glow: 2 },
    },

    round: {
      /** Rocks at the start of the first level: one fewer than the classic game, for a gentler start. */
      firstLevelRocks: 3,
      /** For play-testing: every level starts with at least one rock of each material. */
      everyMaterial: false,
      /** One extra rock at the start of every this many levels: 3 rocks on levels 1 and 2, 4 on levels 3 and 4, and so on. */
      levelsPerExtraRock: 2,
      /** The most rocks a level starts with. */
      mostRocks: 11,
      /** A gentle start: rocks drift at this share of their full speed on level 1... */
      firstLevelPace: 0.7,
      /** ...growing evenly to full speed on this level: 70%, 80%, 90%, then full from level 4. */
      fullPaceLevel: 4,
      /** The pause after the last rock goes, before the ship flies home, in seconds. */
      levelPauseSeconds: 1,
      /** How long a ship takes to fly from the lives counter to the edge of the play area, in seconds. The frame draws this part. */
      launchSeconds: 0.7,
      /** How long the ship then takes to fly from the edge into the middle, in seconds. */
      arriveSeconds: 1.3,
      /** How long the ship's celebration lap round the screen takes when a level is cleared, in seconds. */
      lapSeconds: 3.2,
      /** How big the lap is: the oval's size as a share of the play area. */
      lapSize: 0.72,
      /** How far round the screen the lap goes, in turns: a full lap, then a quarter more as it spirals into the middle. */
      lapTurns: 1.25,
      /** How fast the ship crosses the play area's corner on its way in, in units per second. The frame and the game match it, so the handover is smooth. */
      gateSpeed: 7,
      /** The pause after the ship is destroyed, while it explodes, before the next ship sets off, in seconds. */
      respawnSeconds: 2.6,
      /** The next ship flies in only once no rock is closer than this to the middle. */
      safeDistance: 4.5,
      /** While the ship is away after a crash, rocks near the middle are pushed away by this much, in units per second, every second. */
      clearPush: 5,
      /** A safety net: a rock wholly out of sight for this many seconds is steered back towards the middle, so a level can always be finished. */
      lostRockSeconds: 4,
      /** An extra life every this many points. */
      extraLifeEvery: 10000,
      /** How long GAME OVER shows before the shell takes over, in seconds. */
      gameOverSeconds: 3,
    },
  },
} as const;

export type Tuning = typeof tuning;
