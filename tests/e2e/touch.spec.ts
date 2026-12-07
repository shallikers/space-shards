import { expect, test, type Page } from '@playwright/test';

/** The shell's testing aid, available with ?debug in the address. */
interface GameView {
  isPaused: boolean;
  round: { state: string; ship: { angle: number; vx: number; vy: number }; bullets: { activeCount: number } };
}
type DebugWindow = Window & {
  spaceShards?: { shell: { screenName: string; isPaused: boolean; screen: GameView }; input: { aim: { x: number; y: number } | null } };
};

/** Touch a control with a finger, as a phone does: a pointer event of type touch, with its own pointer id. */
async function finger(page: Page, type: 'pointerdown' | 'pointermove' | 'pointerup', id: number, x: number, y: number, selector: string): Promise<void> {
  await page.evaluate(({ type, id, x, y, selector }) => {
    const target = document.querySelector(selector);
    if (!target) throw new Error(`No ${selector}`);
    target.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
  }, { type, id, x, y, selector });
}

function aim(page: Page): Promise<{ x: number; y: number } | null> {
  return page.evaluate(() => (window as DebugWindow).spaceShards!.input.aim);
}

/**
 * Open the phone version, held sideways, thrusting in the style given, and
 * start a game by tapping START. Waits until the ship is in play.
 */
async function startPhoneGame(page: Page, thrust: 'button' | 'stick' = 'button'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript((style) => window.localStorage.setItem('space-shards.settings', JSON.stringify({ thrust: style })), thrust);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?seed=7&debug&phone');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await page.waitForTimeout(800);
  const play = await page.locator('#arcade-play-area').boundingBox();
  if (!play) throw new Error('No play area');
  // START is the first of five buttons.
  await page.mouse.click(play.x + play.width / 2, play.y + play.height * (0.5 - (2 * 2.8) / 20));
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screen.round?.state === 'playing', undefined, { timeout: 20000 });
  return errors;
}

function round(page: Page): Promise<GameView['round']> {
  return page.evaluate(() => {
    const game = (window as DebugWindow).spaceShards!.shell.screen;
    const { state, ship, bullets } = game.round;
    return { state, ship: { angle: ship.angle, vx: ship.vx, vy: ship.vy }, bullets: { activeCount: bullets.activeCount } };
  });
}

async function middle(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`No ${selector}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('on a phone, the controls show only in play, in the side panels clear of the play area', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?seed=7&debug&phone');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await expect(page.locator('#touch-fire')).toBeHidden();
  await expect(page.locator('#touch-stick')).toBeHidden();
  const errors = await startPhoneGame(page);
  await expect(page.locator('#touch-fire')).toBeVisible();
  await expect(page.locator('#touch-thrust')).toBeVisible();
  await expect(page.locator('#touch-stick')).toBeVisible();
  const play = await page.locator('#arcade-play-area').boundingBox();
  const fire = await middle(page, '#touch-fire');
  const stick = await middle(page, '#touch-stick');
  if (!play) throw new Error('No play area');
  expect(fire.x).toBeLessThan(play.x);
  expect(stick.x).toBeGreaterThan(play.x + play.width);
  expect(fire.y).toBeGreaterThan(390 / 2);
  await page.screenshot({ path: 'screenshots/phone-controls.png' });
  expect(errors).toEqual([]);
});

test('on a phone, the fire button fires', async ({ page }) => {
  const errors = await startPhoneGame(page);
  const fire = await middle(page, '#touch-fire');
  await page.mouse.move(fire.x, fire.y);
  await page.mouse.down();
  expect((await round(page)).bullets.activeCount).toBe(1);
  await page.screenshot({ path: 'screenshots/phone-fire-pressed.png' });
  await page.mouse.up();
  expect(errors).toEqual([]);
});

test('on a phone, holding the fire button goes on firing, and stops on letting go', async ({ page }) => {
  const errors = await startPhoneGame(page);
  await page.evaluate(`(() => {
    window.shots = 0;
    window.spaceShards.shell.screen.round.invulnerableLeft = 100;
    window.spaceShards.shell.screen.round.shipFired.connect(() => window.shots++);
  })()`);
  const fire = await middle(page, '#touch-fire');
  await finger(page, 'pointerdown', 51, fire.x, fire.y, '#touch-fire');
  await page.waitForTimeout(1000);
  // Never more than four in flight, as with tapped fire.
  expect((await round(page)).bullets.activeCount).toBeLessThanOrEqual(4);
  await finger(page, 'pointerup', 51, fire.x, fire.y, '#touch-fire');
  const held = (await page.evaluate('window.shots')) as number;
  expect(held).toBeGreaterThanOrEqual(4);
  expect(held).toBeLessThanOrEqual(6);
  await page.waitForTimeout(600);
  expect(await page.evaluate('window.shots')).toBe(held);
  expect(errors).toEqual([]);
});

test('on a phone, a finger held on the play area goes on firing, and stops on letting go', async ({ page }) => {
  const errors = await startPhoneGame(page);
  await page.evaluate(`(() => {
    window.shots = 0;
    window.spaceShards.shell.screen.round.invulnerableLeft = 100;
    window.spaceShards.shell.screen.round.shipFired.connect(() => window.shots++);
  })()`);
  const play = await middle(page, '#game');
  await finger(page, 'pointerdown', 61, play.x, play.y, '#game');
  await page.waitForTimeout(1000);
  await finger(page, 'pointerup', 61, play.x, play.y, '#game');
  const held = (await page.evaluate('window.shots')) as number;
  expect(held).toBeGreaterThanOrEqual(4);
  expect(held).toBeLessThanOrEqual(6);
  await page.waitForTimeout(600);
  expect(await page.evaluate('window.shots')).toBe(held);
  expect(errors).toEqual([]);
});

test('on a phone, with thrust on the button, the stick turns the ship towards it but never thrusts; the blue button thrusts', async ({ page }) => {
  const errors = await startPhoneGame(page, 'button');
  await expect(page.locator('#touch-thrust')).toBeVisible();
  const stick = await middle(page, '#touch-stick');
  const reach = (((await page.locator('#touch-stick').boundingBox())?.width ?? 0) / 1.5) * 0.3;
  // Pushed all the way right: the ship turns to point right, and does not move.
  await page.mouse.move(stick.x, stick.y);
  await page.mouse.down();
  await page.mouse.move(stick.x + reach * 2, stick.y, { steps: 3 });
  await page.waitForTimeout(600);
  let now = await round(page);
  // Pointing right is a quarter turn clockwise from up.
  expect(Math.abs(Math.atan2(Math.sin(now.ship.angle + Math.PI / 2), Math.cos(now.ship.angle + Math.PI / 2)))).toBeLessThan(0.1);
  expect(Math.hypot(now.ship.vx, now.ship.vy)).toBeLessThan(0.01);
  await page.screenshot({ path: 'screenshots/phone-aim.png' });
  await page.mouse.up();
  // The thrust button, held, thrusts the way the ship points.
  const thrust = await middle(page, '#touch-thrust');
  await finger(page, 'pointerdown', 21, thrust.x, thrust.y, '#touch-pad');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'screenshots/phone-thrust-pressed.png' });
  now = await round(page);
  expect(now.ship.vx).toBeGreaterThan(1);
  await finger(page, 'pointerup', 21, thrust.x, thrust.y, '#touch-pad');
  expect(errors).toEqual([]);
});

test('on a phone, with thrust on the stick, a hard push turns the ship first, then thrusts, and the ring glows', async ({ page }) => {
  const errors = await startPhoneGame(page, 'stick');
  await expect(page.locator('#touch-thrust')).toBeHidden();
  const stick = await middle(page, '#touch-stick');
  const reach = (((await page.locator('#touch-stick').boundingBox())?.width ?? 0) / 1.5) * 0.3;
  // Pushed hard right while pointing up: the ring lights at once, the ship turns on the spot first.
  await finger(page, 'pointerdown', 31, stick.x, stick.y, '#touch-stick');
  await finger(page, 'pointermove', 31, stick.x + reach, stick.y, '#touch-stick');
  await expect(page.locator('#touch-stick')).toHaveClass(/thrusting/);
  // A moment later it has turned clockwise, but not yet far enough to face the push: still on the spot.
  const start = (await round(page)).ship.angle;
  await page.waitForTimeout(100);
  let now = await round(page);
  expect(now.ship.angle).toBeLessThan(start - 0.1);
  expect(Math.hypot(now.ship.vx, now.ship.vy)).toBeLessThan(0.01);
  // Once it faces right, it thrusts that way.
  await page.waitForTimeout(700);
  now = await round(page);
  expect(now.ship.vx).toBeGreaterThan(1);
  await page.screenshot({ path: 'screenshots/phone-stick-thrusting.png' });
  // Eased back from the edge: the ring goes out, and the thrust stops.
  await finger(page, 'pointermove', 31, stick.x + reach * 0.5, stick.y, '#touch-stick');
  await expect(page.locator('#touch-stick')).not.toHaveClass(/thrusting/);
  await finger(page, 'pointerup', 31, stick.x + reach * 0.5, stick.y, '#touch-stick');
  expect(errors).toEqual([]);
});

test('on a phone, OPTIONS switches how the phone thrusts', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?seed=7&debug&phone');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await page.waitForTimeout(800);
  const play = await page.locator('#arcade-play-area').boundingBox();
  if (!play) throw new Error('No play area');
  // OPTIONS is the third of five menu buttons, in the middle.
  await page.mouse.click(play.x + play.width / 2, play.y + play.height / 2);
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'options');
  await page.waitForTimeout(600);
  // THRUST is the fourth of five items: SOUND, MUSIC, VOLUME, THRUST, BACK. The list sits below the middle, clear of the heading.
  const listMiddle = await page.evaluate(() => ((window as DebugWindow).spaceShards!.shell.screen as unknown as { gap: { listMiddle: number } }).gap.listMiddle);
  await page.mouse.click(play.x + play.width / 2, play.y + play.height * (0.5 + (2.8 - listMiddle) / 20));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => JSON.parse(window.localStorage.getItem('space-shards.settings') ?? '{}').thrust)).toBe('stick');
  await page.screenshot({ path: 'screenshots/phone-options.png' });
});

test('on a phone, a tap on the top band pauses, and another carries on', async ({ page }) => {
  const errors = await startPhoneGame(page);
  const band = await middle(page, '#arcade-top-info');
  await page.mouse.click(band.x, band.y);
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.isPaused === true);
  await expect(page.locator('#touch-stick')).toBeHidden();
  await page.screenshot({ path: 'screenshots/phone-paused.png' });
  await page.waitForTimeout(400);
  await page.mouse.click(band.x, band.y);
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.isPaused === false);
  expect(errors).toEqual([]);
});

test('on a phone, the pause menu switches how the phone thrusts, for when play carries on', async ({ page }) => {
  const errors = await startPhoneGame(page, 'button');
  await expect(page.locator('#touch-thrust')).not.toHaveClass(/unused/);
  const band = await middle(page, '#arcade-top-info');
  await page.mouse.click(band.x, band.y);
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.isPaused === true);
  await page.waitForTimeout(400);
  const play = await page.locator('#arcade-play-area').boundingBox();
  if (!play) throw new Error('No play area');
  // THRUST is the fifth of six: CARRY ON, SOUND, MUSIC, VOLUME, THRUST, QUIT.
  await page.mouse.click(play.x + play.width / 2, play.y + play.height * (0.5 + (1.5 * 2.8) / 20));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => JSON.parse(window.localStorage.getItem('space-shards.settings') ?? '{}').thrust)).toBe('stick');
  expect(await page.evaluate(() => (window as DebugWindow).spaceShards?.shell.isPaused)).toBe(true);
  await page.screenshot({ path: 'screenshots/phone-pause-thrust.png' });
  await page.mouse.click(band.x, band.y);
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.isPaused === false);
  // Back in play, the blue button has gone, and the stick pushed to its edge thrusts.
  await expect(page.locator('#touch-thrust')).toHaveClass(/unused/);
  await page.waitForTimeout(400);
  const stick = await middle(page, '#touch-stick');
  const reach = (((await page.locator('#touch-stick').boundingBox())?.width ?? 0) / 1.5) * 0.3;
  // Straight up, the way the ship faces, so it thrusts at once.
  await finger(page, 'pointerdown', 41, stick.x, stick.y, '#touch-stick');
  await finger(page, 'pointermove', 41, stick.x, stick.y - reach, '#touch-stick');
  await expect(page.locator('#touch-stick')).toHaveClass(/thrusting/);
  await page.waitForTimeout(500);
  const now = await round(page);
  expect(Math.hypot(now.ship.vx, now.ship.vy)).toBeGreaterThan(1);
  await finger(page, 'pointerup', 41, stick.x, stick.y - reach, '#touch-stick');
  expect(errors).toEqual([]);
});

test('on a phone, the controls screen explains the touch controls', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?seed=7&debug&phone');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await page.waitForTimeout(800);
  const play = await page.locator('#arcade-play-area').boundingBox();
  if (!play) throw new Error('No play area');
  // CONTROLS is the fourth of five buttons.
  await page.mouse.click(play.x + play.width / 2, play.y + play.height * (0.5 + 2.8 / 20));
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as DebugWindow).spaceShards?.shell.screenName)).toBe('controls');
  await page.screenshot({ path: 'screenshots/phone-controls-screen.png' });
});

test('on a phone, both thumbs work at once, a second finger on a control is ignored, and letting go stops the stick', async ({ page }) => {
  const errors = await startPhoneGame(page);
  const stick = await middle(page, '#touch-stick');
  const fire = await middle(page, '#touch-pad');
  const reach = (((await page.locator('#touch-stick').boundingBox())?.width ?? 0) / 1.5) * 0.3;
  // Right thumb pushes the stick left, half way.
  await finger(page, 'pointerdown', 11, stick.x, stick.y, '#touch-stick');
  await finger(page, 'pointermove', 11, stick.x - reach / 2, stick.y, '#touch-stick');
  expect((await aim(page))?.x).toBeCloseTo(-0.5);
  // Left thumb fires while the stick is held.
  await finger(page, 'pointerdown', 12, fire.x, fire.y, '#touch-pad');
  expect((await round(page)).bullets.activeCount).toBe(1);
  expect((await aim(page))?.x).toBeCloseTo(-0.5);
  // A second finger on the buttons, while the first is still down, does not fire again.
  await finger(page, 'pointerdown', 13, fire.x + 5, fire.y, '#touch-pad');
  expect((await round(page)).bullets.activeCount).toBe(1);
  // A second finger on the stick does not move it.
  await finger(page, 'pointerdown', 14, stick.x, stick.y, '#touch-stick');
  await finger(page, 'pointermove', 14, stick.x + reach, stick.y, '#touch-stick');
  expect((await aim(page))?.x).toBeCloseTo(-0.5);
  // The stick's own thumb lets go: no aim, and the ship stops turning.
  await finger(page, 'pointerup', 11, stick.x - reach / 2, stick.y, '#touch-stick');
  expect(await aim(page)).toBeNull();
  const before = (await round(page)).ship.angle;
  await page.waitForTimeout(300);
  expect((await round(page)).ship.angle).toBeCloseTo(before, 5);
  // Lifting the first fire finger frees the button for the next press.
  await finger(page, 'pointerup', 12, fire.x, fire.y, '#touch-pad');
  // The first shot may have flown its course by now, so count from here.
  const shots = (await round(page)).bullets.activeCount;
  await finger(page, 'pointerdown', 15, fire.x, fire.y, '#touch-pad');
  expect((await round(page)).bullets.activeCount).toBe(shots + 1);
  expect(errors).toEqual([]);
});

test('on a phone, the left thumb rocks from fire to thrust, and in the gap presses both', async ({ page }) => {
  const errors = await startPhoneGame(page, 'button');
  const fire = await middle(page, '#touch-fire');
  const thrust = await middle(page, '#touch-thrust');
  const pressed = (): Promise<string[]> =>
    page.evaluate(() => ['#touch-fire', '#touch-thrust'].filter((id) => document.querySelector(id)?.classList.contains('pressed')));
  await finger(page, 'pointerdown', 41, fire.x, fire.y, '#touch-pad');
  expect(await pressed()).toEqual(['#touch-fire']);
  // Rocked into the gap: both.
  await finger(page, 'pointermove', 41, (fire.x + thrust.x) / 2, (fire.y + thrust.y) / 2, '#touch-pad');
  expect(await pressed()).toEqual(['#touch-fire', '#touch-thrust']);
  await page.screenshot({ path: 'screenshots/phone-both-pressed.png' });
  // On to thrust: thrust only, and the ship thrusts.
  await finger(page, 'pointermove', 41, thrust.x, thrust.y, '#touch-pad');
  expect(await pressed()).toEqual(['#touch-thrust']);
  await page.waitForTimeout(300);
  const now = await round(page);
  expect(Math.hypot(now.ship.vx, now.ship.vy)).toBeGreaterThan(1);
  // Pausing lets go: no thrust is left held behind the pause menu.
  const band = await middle(page, '#arcade-top-info');
  await page.mouse.click(band.x, band.y);
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.isPaused === true);
  await page.waitForTimeout(100);
  expect(await pressed()).toEqual([]);
  expect(errors).toEqual([]);
});

/** Tell the page it has been hidden, as when the player switches to another app. */
async function hidePage(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

test('on a phone, leaving for another app pauses the game', async ({ page }) => {
  const errors = await startPhoneGame(page);
  await hidePage(page);
  expect(await page.evaluate(() => (window as DebugWindow).spaceShards?.shell.isPaused)).toBe(true);
  expect(errors).toEqual([]);
});

test('on a phone, leaving for another app from the menu changes nothing', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?seed=7&debug&phone');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await hidePage(page);
  expect(await page.evaluate(() => (window as DebugWindow).spaceShards?.shell.screenName)).toBe('menu');
  expect(await page.evaluate(() => (window as DebugWindow).spaceShards?.shell.isPaused)).toBe(false);
});
