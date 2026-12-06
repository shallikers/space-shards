import { expect, test, type Page } from '@playwright/test';

/** The shell's testing aid, available with ?debug in the address. */
type DebugWindow = Window & { spaceShards?: { shell: { screenName: string } } };

/** Open the phone version on a phone-shaped window held sideways: an iPhone 14's size. */
async function openPhone(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?seed=7&debug&phone');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await page.waitForTimeout(800);
  return errors;
}

test('on a phone, the 4:3 play area fills the height between slim bands, and the side panels widen', async ({ page }) => {
  const errors = await openPhone(page);
  const play = await page.locator('#arcade-play-area').boundingBox();
  const screen = await page.locator('#arcade-screen').boundingBox();
  if (!play || !screen) throw new Error('No layout');
  expect(play.width / play.height).toBeCloseTo(4 / 3, 1);
  expect(play.height / 390).toBeGreaterThan(0.84);
  // The frame fills the phone's width: no black bars at the sides.
  expect(screen.width).toBeGreaterThan(840);
  await page.screenshot({ path: 'screenshots/phone-menu.png' });
  expect(errors).toEqual([]);
});

test('on a phone, the menu items are buttons that can be tapped', async ({ page }) => {
  const errors = await openPhone(page);
  const play = await page.locator('#arcade-play-area').boundingBox();
  if (!play) throw new Error('No play area');
  // HIGH SCORES is the second of five buttons. Tap near the button's end, beside its words.
  const x = play.x + play.width * 0.68;
  const y = play.y + play.height * (0.5 - 2.8 / 20);
  await page.mouse.click(x, y);
  await page.waitForTimeout(450);
  expect(await page.evaluate(() => (window as DebugWindow).spaceShards?.shell.screenName)).toBe('high scores');
  expect(errors).toEqual([]);
});

test('on a phone held upright, the game asks to be turned sideways', async ({ page }) => {
  await openPhone(page);
  await expect(page.locator('#turn-sideways')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#turn-sideways')).toBeVisible();
  await page.screenshot({ path: 'screenshots/phone-portrait.png' });
});

test('on a desktop, the screen keeps its shape and never asks to be turned', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await page.goto('/?seed=7&debug');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await expect(page.locator('#turn-sideways')).toBeHidden();
  const screen = await page.locator('#arcade-screen').boundingBox();
  if (!screen) throw new Error('No screen');
  expect(screen.width / screen.height).toBeCloseTo(16 / 9, 1);
});
