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
  /** Fire and thrust as a pair of smaller buttons, for the aiming stick: their size as a share of the single button's, and how far each moves from it, in shares of its size. */
  readonly pair: {
    readonly share: number;
    readonly fire: { readonly across: number; readonly up: number };
    readonly thrust: { readonly across: number; readonly up: number };
  };
}

/** Where every touch control goes: the single fire button, the pair of fire and thrust buttons, and the stick. */
export interface ControlSpots {
  /** The fire button on its own, with the stick that works like the arrow keys. */
  readonly fire: ControlSpot;
  /** Fire and thrust together under the left thumb, with the aiming stick. */
  readonly pair: { readonly fire: ControlSpot; readonly thrust: ControlSpot };
  readonly stick: ControlSpot;
}

/**
 * Which of the pair of buttons a thumb at this point presses. A button
 * catches a thumb on it, or within the slack round it, a share of its size.
 * The slack of the two meets in the gap between them, so a thumb there, or
 * lying across both, presses both.
 */
export function pairPressed(
  x: number,
  y: number,
  pair: { readonly fire: ControlSpot; readonly thrust: ControlSpot },
  slack: number,
): { fire: boolean; thrust: boolean } {
  const on = (spot: ControlSpot): boolean => Math.hypot(x - spot.x, y - spot.y) <= spot.size * (0.5 + slack);
  return { fire: on(pair.fire), thrust: on(pair.thrust) };
}

/**
 * Where the fire button and the stick go: the fire button in the left side
 * panel and the stick in the right, each in the panel's outer bottom corner,
 * clear of the side words' letters. On a squarer phone there is less room
 * beside the letters, so the controls shrink to fit. With the aiming stick,
 * fire and thrust share the left thumb as a pair of smaller buttons, set
 * diagonally in the same corner.
 *
 * Plain arithmetic, with no drawing, so it can be tested on its own.
 */
export function controlSpots(layout: ScreenLayout, placing: ControlPlacing): ControlSpots {
  const { screen, leftWord } = layout;
  const unit = screen.height / placing.unitsTall;
  // The outer strip of each side panel that the letters leave clear.
  const clear = Math.max(0, leftWord.width - (placing.wordInset + placing.letterHalf) * unit);
  const size = Math.min(placing.size * unit, clear * placing.fill);
  const across = clear / 2;
  const y = screen.y + screen.height - Math.max(placing.fromBottom * unit, size / 2 + unit * placing.bottomGap);
  const fire = { x: screen.x + across, y, size };
  const { pair } = placing;
  const moved = (by: { readonly across: number; readonly up: number }): ControlSpot => ({
    x: fire.x + by.across * size,
    y: fire.y - by.up * size,
    size: size * pair.share,
  });
  return {
    fire,
    pair: { fire: moved(pair.fire), thrust: moved(pair.thrust) },
    stick: { x: screen.x + screen.width - across, y, size },
  };
}
