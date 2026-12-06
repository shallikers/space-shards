import type { ScreenLayout } from '../frame/screenLayout';

/** Where one touch control sits on the page: its middle, and its width across, in CSS pixels. */
export interface ControlSpot {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/** The numbers that place the touch controls, in frame units. The game passes in the values from the tuning file. */
export interface ControlPlacing {
  /** The controls' width across, if there is room. */
  readonly size: number;
  /** The most of the clear strip beside the words the controls may fill, as a share. */
  readonly fill: number;
  /** How far above the screen's bottom edge each control's middle sits. */
  readonly fromBottom: number;
  /** The least gap below each control. */
  readonly bottomGap: number;
  /** How far each side word's letters stand in from the play area's edge, to their middle. */
  readonly wordInset: number;
  /** Half a letter's width, in frame units: the letters reach this far either side of their middle. */
  readonly letterHalf: number;
  /** How many frame units tall the screen is. */
  readonly unitsTall: number;
}

/**
 * Where the fire button and the stick go: the fire button in the left side
 * panel and the stick in the right, each in the panel's outer bottom corner,
 * clear of the side words' letters. On a squarer phone there is less room
 * beside the letters, so the controls shrink to fit.
 *
 * Plain arithmetic, with no drawing, so it can be tested on its own.
 */
export function controlSpots(layout: ScreenLayout, placing: ControlPlacing): { fire: ControlSpot; stick: ControlSpot } {
  const { screen, leftWord } = layout;
  const unit = screen.height / placing.unitsTall;
  // The outer strip of each side panel that the letters leave clear.
  const clear = Math.max(0, leftWord.width - (placing.wordInset + placing.letterHalf) * unit);
  const size = Math.min(placing.size * unit, clear * placing.fill);
  const across = clear / 2;
  const y = screen.y + screen.height - Math.max(placing.fromBottom * unit, size / 2 + unit * placing.bottomGap);
  return {
    fire: { x: screen.x + across, y, size },
    stick: { x: screen.x + screen.width - across, y, size },
  };
}
