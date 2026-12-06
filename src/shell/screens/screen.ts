import type { Group } from 'three';
import type { Action } from '../../core/input';
import type { LetterFont } from '../text/letterFont';
import type { LetterPaint } from '../text/textView';

/** A point in the play area, in play-area units, measured from its centre, y up. */
export interface PlayAreaPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * One screen shown in the play area, such as the menu or the high scores.
 * Like a Godot scene, it owns a tree of objects, and the shell swaps one
 * screen for another. A screen tells the shell it has finished through its
 * own typed signals.
 */
export interface Screen {
  readonly object: Group;
  update(seconds: number): void;
  onAction(action: Action): void;
  onPointerMove(point: PlayAreaPoint): void;
  onPointerPress(point: PlayAreaPoint): void;
  dispose(): void;
}

/** What every screen draws with. */
export interface ScreenKit {
  /** The letters, one unit tall. Each text is scaled to its size. */
  readonly font: LetterFont;
  readonly bright: LetterPaint;
  readonly dim: LetterPaint;
  /** The play area's size, in play-area units. */
  readonly width: number;
  readonly height: number;
}
