import { expect, test, type Page } from '@playwright/test';

/** The shell's testing aid, available with ?debug in the address. */
type DebugWindow = Window & { spaceShards?: { shell: { screenName: string } } };

async function screenName(page: Page): Promise<string | undefined> {
  return page.evaluate(() => (window as DebugWindow).spaceShards?.shell.screenName);
}

test('START on the menu leads through READY PLAYER ONE into the game, and Escape quits back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=11&debug');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards !== undefined);
  expect(await screenName(page)).toBe('menu');
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
  expect(await screenName(page)).toBe('ready');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'game', null, { timeout: 15000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'screenshots/game-start.png' });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName !== 'game', null, { timeout: 5000 });
  expect(errors).toEqual([]);
});
