import { expect, test, type Page } from '@playwright/test';

/** The shell's testing aid, available with ?debug in the address. */
interface GameView {
  isPaused: boolean;
  round: { state: string; ship: { angle: number; vx: number; vy: number }; bullets: { activeCount: number } };
}
type DebugWindow = Window & { spaceShards?: { shell: { screenName: string; isPaused: boolean; screen: GameView } } };

/** Open the phone version, held sideways, and start a game by tapping START. Waits until the ship is in play. */
async function startPhoneGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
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

test('on a phone, the stick turns the ship towards it, and pushed far, thrusts', async ({ page }) => {
  const errors = await startPhoneGame(page);
  const stick = await middle(page, '#touch-stick');
  const reach = ((await page.locator('#touch-stick').boundingBox())?.width ?? 0) / 1.5 * 0.3;
  // A little way right: the ship turns to point right, without thrusting.
  await page.mouse.move(stick.x, stick.y);
  await page.mouse.down();
  await page.mouse.move(stick.x + reach * 0.4, stick.y, { steps: 3 });
  await page.waitForTimeout(600);
  let now = await round(page);
  // Pointing right is a quarter turn clockwise from up.
  expect(Math.abs(Math.atan2(Math.sin(now.ship.angle + Math.PI / 2), Math.cos(now.ship.angle + Math.PI / 2)))).toBeLessThan(0.1);
  expect(Math.hypot(now.ship.vx, now.ship.vy)).toBeLessThan(0.01);
  await page.screenshot({ path: 'screenshots/phone-stick.png' });
  // Pushed all the way right: it thrusts that way.
  await page.mouse.move(stick.x + reach * 2, stick.y, { steps: 3 });
  await page.waitForTimeout(300);
  now = await round(page);
  expect(now.ship.vx).toBeGreaterThan(1);
  await page.mouse.up();
  expect(errors).toEqual([]);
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
  await page.screenshot({ path: 'screenshots/phone-controls-screen.png' });
});
