import { FrameArt, type FrameArtSettings, type FrameCorner, type GateFlight } from './frameArt';
import { Signal } from '../../core/signal';
import { layoutScreen, type Rect, type ScreenLayout, type ScreenSettings } from './screenLayout';

/** What the frame shows. A later game in the series passes its own words, colours and riders. */
export type ArcadeFrameOptions = FrameArtSettings;

/**
 * The arcade-machine frame around the play area.
 *
 * It places the game's canvas in the play area and the frame's artwork around
 * it. When the window changes size, it works out the layout again and moves
 * everything to match.
 *
 * The frame is part of the shell, so later games in the series can reuse it.
 */
export class ArcadeFrame {
  /** The whole screen, frame included. */
  readonly element: HTMLElement;
  /** The band above the play area, for the lives and level. Empty for now. */
  readonly topInfo: HTMLElement;
  /** The frame has worked out where everything goes, for a new window size. */
  readonly fitted = new Signal<ScreenLayout>();
  #layout: ScreenLayout | undefined;
  readonly #host: HTMLElement;
  readonly #art: FrameArt;
  readonly #playArea: HTMLElement;
  readonly #leftWord: HTMLElement;
  readonly #rightWord: HTMLElement;
  readonly #screen: ScreenSettings;
  readonly #observer: ResizeObserver;

  constructor(host: HTMLElement, canvas: HTMLCanvasElement, options: ArcadeFrameOptions) {
    this.#host = host;
    this.#screen = options.screen;

    this.element = makeBox('arcade-screen', 'screen');
    this.#playArea = makeBox('arcade-play-area', 'play-area');
    this.topInfo = makeBox('arcade-top-info', 'top-info');
    // The words are drawn in 3D by the artwork. These boxes hold them as text for screen readers.
    this.#leftWord = makeWord(options.leftWord, 'left-word');
    this.#rightWord = makeWord(options.rightWord, 'right-word');

    this.#art = new FrameArt(options);
    fill(this.#art.canvas);
    this.element.append(this.#art.canvas);

    fill(canvas);
    this.#playArea.append(canvas);

    host.append(this.element, this.#playArea, this.topInfo, this.#leftWord, this.#rightWord);

    this.#observer = new ResizeObserver(() => this.#fit());
    this.#observer.observe(host);
    this.#fit();
    this.#art.start();
  }

  /** Where everything is now, in CSS pixels. */
  get layout(): ScreenLayout {
    return this.#layout ?? layoutScreen(this.#host.clientWidth, this.#host.clientHeight, this.#screen);
  }

  /** Fly the letters in from the edges of the screen, as when the player is told to get ready. */
  flyIn(): void {
    this.#art.flyIn();
  }

  /** Shake the letters, as when the player's ship is destroyed. */
  shake(): void {
    this.#art.shake();
  }

  /** Shrink the letters into the distance and bring them back. */
  recede(): void {
    this.#art.recede();
  }

  /** Start or stop the letters' slow pulse, for example while the player is playing. */
  setPulsing(on: boolean): void {
    this.#art.setPulsing(on);
  }

  /** Show a line of small text in a bottom corner of the frame: the company at the left, the version at the right. */
  setCornerText(corner: FrameCorner, text: string): void {
    this.#art.setCornerText(corner, text);
  }

  /** Roll the score on to a new number. */
  setScore(score: number): void {
    this.#art.setScore(score);
  }

  /** Show a score straight away, with no rolling. */
  resetScore(score = 0): void {
    this.#art.resetScore(score);
  }

  /** Show how many lives the player has, as a row of icons above the right-hand word. */
  setLives(count: number): void {
    this.#art.setLives(count);
  }

  /** Send a ship from the lives counter flying into the play area's top right corner. */
  launchLife(flight: GateFlight): void {
    this.#art.launchLife(flight);
  }

  /** Show PAUSED in place of the level, or the level again. */
  setPaused(on: boolean): void {
    this.#art.setPaused(on);
  }

  /** Roll the level on to a new number. */
  setLevel(level: number): void {
    this.#art.setLevel(level);
  }

  /** Show a level straight away, with no rolling. */
  resetLevel(level = 1): void {
    this.#art.resetLevel(level);
  }

  /** Roll the high score on to a new number. */
  setHighScore(score: number): void {
    this.#art.setHighScore(score);
  }

  /** Show a high score straight away, with no rolling. */
  resetHighScore(score: number): void {
    this.#art.resetHighScore(score);
  }

  /** True while the letters are still flying in. */
  get isFlying(): boolean {
    return this.#art.isFlying;
  }

  /** Remove the frame from the page, stop following the window's size, and free the artwork's graphics memory. */
  dispose(): void {
    this.#observer.disconnect();
    this.#art.dispose();
    for (const part of [this.element, this.#playArea, this.topInfo, this.#leftWord, this.#rightWord]) part.remove();
  }

  #fit(): void {
    const layout = layoutScreen(this.#host.clientWidth, this.#host.clientHeight, this.#screen);
    const screen = place(this.element, layout.screen);
    place(this.#playArea, layout.playArea);
    place(this.topInfo, layout.topInfo);
    place(this.#leftWord, layout.leftWord);
    place(this.#rightWord, layout.rightWord);
    this.#art.resize(screen.width, screen.height);
    this.#layout = layout;
    this.fitted.emit(layout);
  }
}

function makeBox(id: string, role: string): HTMLElement {
  const box = document.createElement('div');
  box.id = id;
  box.dataset['role'] = role;
  box.style.position = 'absolute';
  box.style.boxSizing = 'border-box';
  return box;
}

/** An invisible box holding a word as text, so screen readers can read the frame's lettering. */
function makeWord(word: string, role: string): HTMLElement {
  const box = makeBox(`arcade-${role}`, role);
  box.setAttribute('aria-label', word);
  box.setAttribute('role', 'img');
  box.style.pointerEvents = 'none';
  return box;
}

function fill(canvas: HTMLCanvasElement): void {
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
}

/**
 * Put an element at a rectangle, snapped to whole pixels. Snapping each edge,
 * not each size, keeps neighbouring parts meeting exactly, with no soft seam.
 * Returns the size used, in whole pixels.
 */
function place(element: HTMLElement, rect: Rect): { width: number; height: number } {
  const left = Math.round(rect.x);
  const top = Math.round(rect.y);
  const width = Math.round(rect.x + rect.width) - left;
  const height = Math.round(rect.y + rect.height) - top;
  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
  element.style.width = `${width}px`;
  element.style.height = `${height}px`;
  return { width, height };
}
