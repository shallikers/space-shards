import { layoutScreen, type Rect, type ScreenSettings } from './screenLayout';

/** What the frame shows. A later game in the series passes its own words. */
export interface ArcadeFrameOptions {
  /** The word down the left side, such as "SPACE". */
  readonly leftWord: string;
  /** The word down the right side, such as "SHARDS". */
  readonly rightWord: string;
  /** The screen's proportions, from the tuning file. */
  readonly screen: ScreenSettings;
}

/**
 * The arcade-machine frame around the play area.
 *
 * It builds the frame on the page and places the game's canvas in the play
 * area. When the window changes size, it works out the layout again and moves
 * everything to match. The colours and lettering are placeholders until the
 * art test settles the frame's look.
 *
 * The frame is part of the shell, so later games in the series can reuse it.
 */
export class ArcadeFrame {
  /** The whole screen, frame included. */
  readonly element: HTMLElement;
  /** The band above the play area, for the lives and level. Empty for now. */
  readonly topInfo: HTMLElement;
  readonly #host: HTMLElement;
  readonly #playArea: HTMLElement;
  readonly #leftWord: HTMLElement;
  readonly #rightWord: HTMLElement;
  readonly #settings: ScreenSettings;
  readonly #observer: ResizeObserver;

  constructor(host: HTMLElement, canvas: HTMLCanvasElement, options: ArcadeFrameOptions) {
    this.#host = host;
    this.#settings = options.screen;

    this.element = makeBox('arcade-screen', 'screen');
    this.#playArea = makeBox('arcade-play-area', 'play-area');
    this.topInfo = makeBox('arcade-top-info', 'top-info');
    this.#leftWord = makeWord(options.leftWord, 'left-word');
    this.#rightWord = makeWord(options.rightWord, 'right-word');

    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.#playArea.append(canvas);

    // The screen's own box is drawn as the frame. The other parts are placed on top of it.
    this.element.style.background = PLACEHOLDER_FRAME_COLOUR;
    host.append(this.element, this.#playArea, this.topInfo, this.#leftWord, this.#rightWord);

    this.#observer = new ResizeObserver(() => this.#fit());
    this.#observer.observe(host);
    this.#fit();
  }

  /** Remove the frame from the page and stop following the window's size. */
  dispose(): void {
    this.#observer.disconnect();
    for (const part of [this.element, this.#playArea, this.topInfo, this.#leftWord, this.#rightWord]) part.remove();
  }

  #fit(): void {
    const layout = layoutScreen(this.#host.clientWidth, this.#host.clientHeight, this.#settings);
    place(this.element, layout.screen);
    place(this.#playArea, layout.playArea);
    place(this.topInfo, layout.topInfo);
    place(this.#leftWord, layout.leftWord);
    place(this.#rightWord, layout.rightWord);

    // One letter size for both sides, so the two words match. Placeholder sizing until the art test:
    // letters up to 60% of the band's width, and up to 80% of each letter's share of its height.
    const longest = Math.max(this.#leftWord.childElementCount, this.#rightWord.childElementCount, 1);
    const size = Math.min(layout.leftWord.width * 0.6, (layout.leftWord.height / longest) * 0.8);
    this.#leftWord.style.fontSize = `${size}px`;
    this.#rightWord.style.fontSize = `${size}px`;
  }
}

/** Placeholder frame colour, a deep purple, until the art test. */
const PLACEHOLDER_FRAME_COLOUR = '#2b1745';
/** Placeholder lettering colour until the art test. */
const PLACEHOLDER_LETTER_COLOUR = '#e8d9ff';

function makeBox(id: string, role: string): HTMLElement {
  const box = document.createElement('div');
  box.id = id;
  box.dataset['role'] = role;
  box.style.position = 'absolute';
  box.style.boxSizing = 'border-box';
  return box;
}

/** A column with one letter per line, spread evenly from the top of the column to the bottom. */
function makeWord(word: string, role: string): HTMLElement {
  const column = makeBox(`arcade-${role}`, role);
  column.setAttribute('aria-label', word);
  Object.assign(column.style, {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    color: PLACEHOLDER_LETTER_COLOUR,
    fontFamily: 'system-ui, sans-serif',
    fontWeight: '800',
    lineHeight: '1',
    userSelect: 'none',
  });
  for (const letter of word) {
    const span = document.createElement('span');
    span.textContent = letter;
    span.setAttribute('aria-hidden', 'true');
    column.append(span);
  }
  return column;
}

/**
 * Put an element at a rectangle, snapped to whole pixels. Snapping each edge,
 * not each size, keeps neighbouring parts meeting exactly, with no soft seam.
 */
function place(element: HTMLElement, rect: Rect): void {
  const left = Math.round(rect.x);
  const top = Math.round(rect.y);
  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
  element.style.width = `${Math.round(rect.x + rect.width) - left}px`;
  element.style.height = `${Math.round(rect.y + rect.height) - top}px`;
}
