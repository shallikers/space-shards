import type { Object3D } from 'three';
import type { Action, Input } from '../core/input';
import type { Signal } from '../core/signal';
import type { FrameCorner, GateFlight } from './frame/frameArt';

export type { GateFlight };
import { HighScoreTable, type ScoreStore } from './scores/highScores';
import { AttractScreen, type AttractLook } from './screens/attractScreen';
import { ControlsScreen, type ControlLine } from './screens/controlsScreen';
import { CreditsScreen, type CreditLine, type CreditsLook } from './screens/creditsScreen';
import { HighScoresScreen, type HighScoresLook } from './screens/highScoresScreen';
import { InitialsScreen } from './screens/initialsScreen';
import { OptionsScreen } from './screens/optionsScreen';
import type { Settings } from './settings';
import { MenuScreen, type MenuChoice } from './screens/menuScreen';
import { ReadyScreen } from './screens/readyScreen';
import { SettingsList } from './screens/settingsList';
import type { PlayAreaPoint, Screen, ScreenKit } from './screens/screen';
import type { ListLook } from './screens/selectableList';

/** The pause menu sits in front of the game, the saucer included, so nothing in the game shows through it. */
export const PAUSE_MENU_IN_FRONT = 9;

/**
 * The game scene that each game in the series supplies. The shell starts it
 * after READY PLAYER ONE, shows its score, and takes back control when it ends.
 */
export interface GameScene extends Screen {
  /** The score changed. */
  readonly scoreChanged: Signal<number>;
  /** The player reached a new level. */
  readonly levelChanged: Signal<number>;
  /** How many ships wait in the lives counter changed. */
  readonly livesChanged: Signal<number>;
  /** The player's ship was destroyed. */
  readonly shipLost: Signal;
  /** A ship leaves the lives counter for the play area. */
  readonly shipLaunched: Signal<GateFlight>;
  /** A level was cleared. The payload is the new level's number. */
  readonly levelCleared: Signal<number>;
  /** The game is over, with its final score. */
  readonly ended: Signal<number>;
  /** Whether the game can be paused now. A game may refuse for a moment, such as while a ship flies in from the frame. */
  readonly canPause: boolean;
  /** Hold everything still, or carry on. The shell shows the pause menu meanwhile. */
  setPaused(on: boolean): void;
  /** End the game now, as the player asked. It still ends through its ended signal. */
  quit(): void;
}

/** Something drawn behind the menu screens, such as drifting rocks. Hidden during play. */
export interface Backdrop {
  readonly object: Object3D;
  update(seconds: number): void;
  dispose(): void;
}

/** The parts of the arcade frame the shell uses. */
export interface ShellFrame {
  flyIn(): void;
  setPulsing(on: boolean): void;
  setCornerText(corner: FrameCorner, text: string): void;
  setScore(score: number): void;
  resetScore(score?: number): void;
  setHighScore(score: number): void;
  resetHighScore(score: number): void;
  setLevel(level: number): void;
  setPaused(on: boolean): void;
  resetLevel(level?: number): void;
  setLives(count: number): void;
  launchLife(flight: GateFlight): void;
  shake(): void;
  recede(): void;
}

/** The shell's look and timing. Set from the tuning file. */
export interface ShellLook {
  readonly menu: ListLook;
  readonly headingHeight: number;
  readonly tableHeight: number;
  readonly noteHeight: number;
  readonly credits: Omit<CreditsLook, 'menu'>;
  readonly attract: Omit<AttractLook, 'noteHeight'>;
  readonly readySeconds: number;
  /** The controls screen's lines: their height and spacing, and the gap between the keys and what they do. */
  readonly controls: { readonly lineHeight: number; readonly lineSpacing: number; readonly gap: number; readonly tipHeight: number };
  /** How long the menu waits untouched before attract mode starts, in seconds. */
  readonly idleSeconds: number;
  readonly inputPause: number;
  readonly highScores: { readonly places: number; readonly starting: readonly { initials: string; score: number }[] };
}

export interface ShellOptions {
  readonly kit: ScreenKit;
  readonly look: ShellLook;
  readonly input: Input;
  readonly frame: ShellFrame;
  /** Where the screens are added: the play area's scene. */
  readonly scene: Object3D;
  /** Turns a point from the input layer into play-area units. */
  readonly toPlayArea: (point: { x: number; y: number }) => PlayAreaPoint;
  readonly store: ScoreStore;
  readonly credits: readonly CreditLine[];
  /** The game's controls, for the controls screen, and any tips shown below them. Worked out afresh each time it is shown, as they can depend on the settings. */
  readonly controls: () => readonly ControlLine[];
  /** Whether OPTIONS and the pause menu offer how the phone thrusts. */
  readonly stickSetting?: boolean;
  readonly tips: readonly string[];
  readonly version: string;
  /** The company shown at the bottom left of the frame. */
  readonly company: string;
  /** How many lives a game starts with, shown in the frame between games. */
  readonly startingLives: number;
  /** The player's settings, such as sound on or off. */
  readonly settings: Settings;
  /** A short line shown after the company, with a small gap. Optional. */
  readonly tagline?: string;
  readonly makeGame: () => GameScene;
  readonly backdrop?: Backdrop;
}

/**
 * The shell: the home screens around the game, reusable by every game in the
 * series. It shows one screen at a time in the play area and moves between
 * them, much like changing the current scene in Godot:
 *
 * menu → START → READY PLAYER ONE → game → initials, if the score earns a
 * place → high scores → menu. Left untouched for a while, the menu goes to
 * attract mode, and any key returns to the menu.
 */
export class Shell {
  readonly #options: ShellOptions;
  readonly #table: HighScoreTable;
  #screen: Screen;
  #screenName = 'menu';
  /** The game being played, and the pause menu while it is paused. */
  #game: GameScene | undefined;
  #pauseMenu: SettingsList<'carry on' | 'quit'> | undefined;
  #inAttract = false;
  #pause = 0;
  /** How long the menu has been left untouched, in seconds. */
  #idle = 0;
  readonly #disconnect: (() => void)[] = [];

  constructor(options: ShellOptions) {
    this.#options = options;
    const { places, starting } = options.look.highScores;
    this.#table = HighScoreTable.fromStore(options.store, starting, places);
    options.frame.setCornerText('bottomLeft', options.tagline ? `${options.company}   ${options.tagline}` : options.company);
    options.frame.setCornerText('bottomRight', options.version);
    options.frame.resetScore(0);
    options.frame.resetHighScore(this.#best());
    options.frame.resetLevel(1);
    options.frame.setLives(options.startingLives);
    if (options.backdrop) options.scene.add(options.backdrop.object);

    const { input } = options;
    this.#disconnect.push(
      input.action.connect((action) => this.#onAction(action)),
      input.pointerMoved.connect((point) => {
        this.#idle = 0;
        if (!this.#ready()) return;
        if (this.#pauseMenu) this.#pauseMenu.onPointerMove(options.toPlayArea(point));
        else this.#screen.onPointerMove(options.toPlayArea(point));
      }),
      input.pointerPressed.connect((point) => {
        if (!this.#ready()) return;
        if (this.#pauseMenu) this.#pauseChoice(this.#pauseMenu.onPointerPress(options.toPlayArea(point)));
        else this.#screen.onPointerPress(options.toPlayArea(point));
      }),
      input.anything.connect(() => {
        this.#idle = 0;
        if (this.#ready() && this.#inAttract) this.#showMenu();
      }),
    );
    this.#screen = this.#makeMenu();
    options.scene.add(this.#screen.object);
    options.frame.flyIn();
  }

  /** The name of the screen showing, for tests and play-testers. */
  get screenName(): string {
    return this.#screenName;
  }

  /** The screen showing, for tests and play-testers. */
  get screen(): Screen {
    return this.#screen;
  }

  update(seconds: number): void {
    this.#pause = Math.max(0, this.#pause - seconds);
    this.#options.backdrop?.update(seconds);
    this.#screen.update(seconds);
    this.#pauseMenu?.update(seconds);
    // Left untouched, the menu shows the attract mode, as an arcade cabinet does.
    this.#idle = this.#screenName === 'menu' ? this.#idle + seconds : 0;
    if (this.#idle >= this.#options.look.idleSeconds) this.#attract();
  }

  /** Whether the game is paused, with the pause menu showing. For tests and play-testers. */
  get isPaused(): boolean {
    return this.#pauseMenu !== undefined;
  }

  /**
   * Escape, or a tap on a phone's top band, pauses the game, and shows the
   * pause menu: CARRY ON, the sound settings, on a phone how it thrusts, and
   * QUIT. While paused, every action goes to the menu, and Escape or another
   * tap on the band carries on. Returns true if the action was used here.
   */
  #pauseAction(action: Action): boolean {
    const toggle = action === 'back' || action === 'pause';
    if (this.#pauseMenu) {
      if (toggle) this.#setPaused(false);
      else this.#pauseChoice(this.#pauseMenu.onAction(action));
      return true;
    }
    if (toggle && this.#game?.canPause) {
      this.#setPaused(true);
      return true;
    }
    return toggle;
  }

  /**
   * Pause the game, if one is being played and can be paused, as when the
   * phone's player switches to another app. Does nothing otherwise.
   */
  pause(): void {
    if (this.#game && this.#screenName === 'game' && this.#game.canPause) this.#setPaused(true);
  }

  #pauseChoice(choice: 'carry on' | 'quit' | null): void {
    if (choice === 'carry on') this.#setPaused(false);
    else if (choice === 'quit') {
      this.#setPaused(false);
      this.#game?.quit();
    }
  }

  #setPaused(on: boolean): void {
    if (on === this.isPaused || !this.#game) return;
    const { kit, look, settings, scene, frame } = this.#options;
    if (on) {
      // CARRY ON comes first, so a stray press carries on rather than quits.
      // On a phone, how it thrusts can be changed here too, without quitting the game.
      this.#pauseMenu = new SettingsList(kit, look.menu, settings, {
        before: [{ id: 'carry on', label: 'CARRY ON' }],
        after: [{ id: 'quit', label: 'QUIT' }],
        stick: this.#options.stickSetting ?? false,
      });
      this.#pauseMenu.object.position.z = PAUSE_MENU_IN_FRONT;
      scene.add(this.#pauseMenu.object);
    } else if (this.#pauseMenu) {
      scene.remove(this.#pauseMenu.object);
      this.#pauseMenu.dispose();
      this.#pauseMenu = undefined;
    }
    this.#game.setPaused(on);
    frame.setPaused(on);
    // As with a change of screen, ignore input for a moment, so one press does not also act on what comes next.
    this.#pause = look.inputPause;
  }

  dispose(): void {
    this.#setPaused(false);
    for (const disconnect of this.#disconnect) disconnect();
    this.#screen.dispose();
    const { scene, backdrop } = this.#options;
    if (backdrop) {
      scene.remove(backdrop.object);
      backdrop.dispose();
    }
  }

  #ready(): boolean {
    return this.#pause <= 0;
  }

  #onAction(action: Action): void {
    if (!this.#ready()) return;
    if (this.#game && this.#screenName === 'game' && this.#pauseAction(action)) return;
    // Return chooses on every screen, as Space does. Only the game tells them apart.
    this.#screen.onAction(action === 'confirm' && this.#screenName !== 'game' ? 'select' : action);
  }

  /** Swap the screen showing for another. */
  #show(next: Screen, name: string, inAttract = false): void {
    this.#screenName = name;
    const { scene, backdrop } = this.#options;
    scene.remove(this.#screen.object);
    this.#screen.dispose();
    this.#screen = next;
    this.#inAttract = inAttract;
    scene.add(next.object);
    if (backdrop) backdrop.object.visible = !(next instanceof ReadyScreen) && !('ended' in next);
    // Ignore input for a moment, so the key or click that changed the screen does not also act on the new one.
    this.#pause = this.#options.look.inputPause;
  }

  #showMenu(): void {
    this.#show(this.#makeMenu(), 'menu');
  }

  #makeMenu(): MenuScreen {
    const menu = new MenuScreen(this.#options.kit, this.#options.look.menu);
    menu.chosen.connect((choice) => queueMicrotask(() => this.#choose(choice)));
    return menu;
  }

  #choose(choice: MenuChoice): void {
    if (choice === 'start') this.#startGame();
    else if (choice === 'scores') this.#showScores(null);
    else if (choice === 'options') this.#showOptions();
    else if (choice === 'controls') this.#showControls();
    else this.#showCredits();
  }

  #showScores(highlight: number | null): void {
    const screen = new HighScoresScreen(this.#options.kit, this.#scoresLook(), this.#table.entries, highlight, true);
    screen.back.connect(() => queueMicrotask(() => this.#showMenu()));
    this.#show(screen, 'high scores');
  }

  #showOptions(): void {
    const { kit, look, settings } = this.#options;
    const screen = new OptionsScreen(kit, { ...look.menu, headingHeight: look.headingHeight }, settings, this.#options.stickSetting);
    screen.back.connect(() => queueMicrotask(() => this.#showMenu()));
    this.#show(screen, 'options');
  }

  #showCredits(): void {
    const { kit, look, credits } = this.#options;
    const screen = new CreditsScreen(kit, { ...look.credits, menu: look.menu }, credits, true);
    screen.back.connect(() => queueMicrotask(() => this.#showMenu()));
    this.#show(screen, 'credits');
  }

  #showControls(): void {
    const { kit, look, controls, tips } = this.#options;
    const screen = new ControlsScreen(kit, { ...look.controls, headingHeight: look.headingHeight, menu: look.menu }, controls(), tips);
    screen.back.connect(() => queueMicrotask(() => this.#showMenu()));
    this.#show(screen, 'controls');
  }

  /** Attract mode: clear the score, and show the high scores and credits in turn until a key is pressed. */
  #attract(): void {
    const { kit, look, credits } = this.#options;
    this.#options.frame.resetScore(0);
    this.#options.frame.resetLevel(1);
    const attract = new AttractScreen(
      kit,
      { ...look.attract, noteHeight: look.noteHeight },
      this.#scoresLook(),
      { ...look.credits, menu: look.menu },
      this.#table.entries,
      credits,
    );
    this.#show(attract, 'attract', true);
  }

  #startGame(): void {
    const { kit, look, frame } = this.#options;
    frame.resetScore(0);
    frame.resetLevel(1);
    frame.flyIn();
    const ready = new ReadyScreen(kit, look.headingHeight, look.readySeconds);
    ready.done.connect(() => queueMicrotask(() => this.#play()));
    this.#show(ready, 'ready');
  }

  #play(): void {
    const game = this.#options.makeGame();
    game.scoreChanged.connect((score) => {
      this.#options.frame.setScore(score);
      // The high score rolls up with the player's score once they beat it.
      if (score > this.#best()) this.#options.frame.setHighScore(score);
    });
    game.levelChanged.connect((level) => this.#options.frame.setLevel(level));
    game.livesChanged.connect((lives) => this.#options.frame.setLives(lives));
    // The frame's letters shake when the ship is destroyed.
    game.shipLost.connect(() => this.#options.frame.shake());
    game.shipLaunched.connect((flight) => this.#options.frame.launchLife(flight));
    // The frame's letters recede into the distance and come back to celebrate a cleared level.
    game.levelCleared.connect(() => this.#options.frame.recede());
    game.ended.connect((score) => queueMicrotask(() => this.#gameOver(score)));
    this.#options.frame.setPulsing(true);
    this.#game = game;
    this.#show(game, 'game');
  }

  #gameOver(score: number): void {
    this.#setPaused(false);
    this.#game = undefined;
    this.#options.frame.setPulsing(false);
    this.#options.frame.setLives(this.#options.startingLives);
    if (!this.#table.qualifies(score)) {
      this.#showMenu();
      return;
    }
    const { kit, look } = this.#options;
    const entry = new InitialsScreen(kit, { headingHeight: look.headingHeight, noteHeight: look.noteHeight, menu: look.menu }, score);
    entry.entered.connect((initials) =>
      queueMicrotask(() => {
        const place = this.#table.add({ initials, score });
        this.#options.store.save(this.#table.toText());
        this.#showScores(place);
      }),
    );
    this.#show(entry, 'initials');
  }

  /** The best score in the table. */
  #best(): number {
    return this.#table.entries[0]?.score ?? 0;
  }

  #scoresLook(): HighScoresLook {
    const { look } = this.#options;
    return { headingHeight: look.headingHeight, tableHeight: look.tableHeight, menu: look.menu };
  }
}
