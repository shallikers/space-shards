/** A rectangle on the page, in CSS pixels, measured from the top left of the window. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The numbers that set the screen's shape. The game passes in the values from the tuning file. */
export interface ScreenSettings {
  /** Shape of the whole screen, frame included: width divided by height. */
  readonly aspect: number;
  /** Shape of the play area: width divided by height. */
  readonly playAreaAspect: number;
  /** Height of each band above and below the play area, as a share of the screen's height. */
  readonly bandHeight: number;
}

/** Where each part of the arcade-machine screen goes, for one window size. */
export interface ScreenLayout {
  /** The whole screen, frame included. It keeps its shape and is centred in the window. */
  readonly screen: Rect;
  /** The play area, where the game is drawn. */
  readonly playArea: Rect;
  /** The band above the play area, limited to the play area's width. Lives and level go here. */
  readonly topInfo: Rect;
  /** The left side band, at the height of the play area. The left word goes here. */
  readonly leftWord: Rect;
  /** The right side band, at the height of the play area. The right word goes here. */
  readonly rightWord: Rect;
}

/**
 * Work out the screen layout for a window of the given size.
 *
 * This is plain arithmetic, with no drawing, so it can be tested on its own.
 * The screen is as large as fits in the window while keeping its shape. The
 * play area sits between the top and bottom bands, centred across the screen.
 */
export function layoutScreen(windowWidth: number, windowHeight: number, settings: ScreenSettings): ScreenLayout {
  const { aspect, playAreaAspect, bandHeight } = settings;
  if (!(aspect > 0 && playAreaAspect > 0 && Number.isFinite(aspect) && Number.isFinite(playAreaAspect))) {
    throw new Error(`aspect and playAreaAspect must be positive numbers, but are ${aspect} and ${playAreaAspect}`);
  }
  if (!(bandHeight >= 0 && bandHeight < 0.5)) {
    throw new Error(`bandHeight must be at least 0 and below 0.5, but is ${bandHeight}`);
  }
  if (playAreaAspect * (1 - 2 * bandHeight) > aspect) {
    throw new Error('The play area is too wide to fit inside the screen with these settings');
  }

  // As large as fits, keeping the screen's shape.
  const width = Math.min(windowWidth, windowHeight * aspect);
  const height = width / aspect;
  const screen: Rect = {
    x: (windowWidth - width) / 2,
    y: (windowHeight - height) / 2,
    width,
    height,
  };

  const band = height * bandHeight;
  const playHeight = height - 2 * band;
  const playWidth = playHeight * playAreaAspect;
  const playArea: Rect = {
    x: screen.x + (width - playWidth) / 2,
    y: screen.y + band,
    width: playWidth,
    height: playHeight,
  };

  const sideWidth = playArea.x - screen.x;
  return {
    screen,
    playArea,
    topInfo: { x: playArea.x, y: screen.y, width: playWidth, height: band },
    leftWord: { x: screen.x, y: playArea.y, width: sideWidth, height: playHeight },
    rightWord: { x: playArea.x + playWidth, y: playArea.y, width: sideWidth, height: playHeight },
  };
}
