import { expect, test, type Page } from '@playwright/test';

/** The shell's testing aid, available with ?debug in the address. */
type DebugWindow = Window & { spaceShards?: { shell: { screenName: string; isPaused: boolean; screen: { round?: { score: number; state: string } } } } };

async function screenName(page: Page): Promise<string | undefined> {
  return page.evaluate(() => (window as DebugWindow).spaceShards?.shell.screenName);
}

/** Wait until the shell shows a screen. */
async function waitFor(page: Page, name: string, timeout = 5000): Promise<void> {
  await page.waitForFunction((wanted) => (window as DebugWindow).spaceShards?.shell.screenName === wanted, name, { timeout });
}

/** Open the game on the menu, and collect any errors. The shell ignores input for a moment after each screen opens. */
async function openMenu(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=11&debug');
  await waitFor(page, 'menu');
  await page.waitForTimeout(800);
  return errors;
}

/** Press a key, after the shell's short pause on a new screen. */
async function press(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key);
  await page.waitForTimeout(450);
}

/** A point in the play area, as shares of its width and height from the top left. */
async function playAreaPoint(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const area = await page.locator('#game').boundingBox();
  if (!area) throw new Error('No play area');
  return { x: area.x + area.width * x, y: area.y + area.height * y };
}

test('START on the menu leads through READY PLAYER ONE into the game; Escape pauses, the sound can be set, and QUIT goes back', async ({ page }) => {
  const errors = await openMenu(page);
  await page.keyboard.press('Enter');
  expect(await screenName(page)).toBe('ready');
  await waitFor(page, 'game', 15000);
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screen.round?.state === 'playing', null, { timeout: 15000 });
  await page.screenshot({ path: 'screenshots/game-start.png' });
  const isPaused = (): Promise<boolean | undefined> => page.evaluate(() => (window as DebugWindow).spaceShards?.shell.isPaused);
  await press(page, 'Escape');
  // Escape pauses: the game stays, with the pause menu in front.
  expect(await screenName(page)).toBe('game');
  expect(await isPaused()).toBe(true);
  await page.screenshot({ path: 'screenshots/game-paused.png' });
  // Escape again carries on.
  await press(page, 'Escape');
  expect(await isPaused()).toBe(false);
  // Pause again. Return on the first item, CARRY ON, carries on.
  await press(page, 'Escape');
  await press(page, 'Enter');
  expect(await isPaused()).toBe(false);
  // Pause again, and click CARRY ON, the top item of the pause menu.
  await press(page, 'Escape');
  const carryOn = await playAreaPoint(page, 0.5, 0.33);
  await page.mouse.move(carryOn.x, carryOn.y);
  await page.mouse.click(carryOn.x, carryOn.y);
  await page.waitForTimeout(450);
  expect(await isPaused()).toBe(false);
  // Pause, and turn the volume down a step on the menu: CARRY ON, SOUND, MUSIC, VOLUME, QUIT.
  await press(page, 'Escape');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await press(page, 'ArrowLeft');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('space-shards.settings') ?? '{}') as { volume?: number });
  expect(saved.volume).toBe(6);
  // Then QUIT. No score was made, so the game goes straight back to the menu.
  await page.keyboard.press('ArrowDown');
  await press(page, 'Enter');
  await waitFor(page, 'menu');
  expect(errors).toEqual([]);
});

test('the arrows and Return reach every screen, and Escape comes back from each', async ({ page }) => {
  const errors = await openMenu(page);
  for (const [downs, name] of [[1, 'high scores'], [2, 'options'], [3, 'controls'], [4, 'credits']] as const) {
    // The menu remembers the last item chosen, so go to the top first.
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp');
    for (let i = 0; i < downs; i++) await page.keyboard.press('ArrowDown');
    await press(page, 'Enter');
    expect(await screenName(page)).toBe(name);
    await press(page, 'Escape');
    expect(await screenName(page)).toBe('menu');
  }
  expect(errors).toEqual([]);
});

test('clicking a menu item opens it, and clicking BACK returns', async ({ page }) => {
  const errors = await openMenu(page);
  // HIGH SCORES is the second item, about two fifths of the way down the play area.
  const item = await playAreaPoint(page, 0.5, 0.405);
  await page.mouse.move(item.x, item.y);
  await page.mouse.click(item.x, item.y);
  await page.waitForTimeout(450);
  expect(await screenName(page)).toBe('high scores');
  // BACK sits near the bottom of the play area.
  const back = await playAreaPoint(page, 0.5, 0.9);
  await page.mouse.move(back.x, back.y);
  await page.mouse.click(back.x, back.y);
  await page.waitForTimeout(450);
  expect(await screenName(page)).toBe('menu');
  expect(errors).toEqual([]);
});

test('the sound setting is remembered after the page is reloaded', async ({ page }) => {
  await openMenu(page);
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowDown');
  await press(page, 'Enter');
  await press(page, 'Enter');
  expect(await page.evaluate(() => localStorage.getItem('space-shards.settings'))).toContain('false');
  await page.reload();
  await waitFor(page, 'menu');
  expect(await page.evaluate(() => localStorage.getItem('space-shards.settings'))).toContain('false');
});

test('a high score is entered with three letters, and survives a reload', async ({ page }) => {
  const errors = await openMenu(page);
  await page.keyboard.press('Enter');
  await waitFor(page, 'game', 15000);
  // Wait until the player has the ship: a ship still on its way from the lives counter cannot be paused.
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screen.round?.state === 'playing', null, { timeout: 15000 });
  // Give the player a score that makes the table, as if they had played well.
  await page.evaluate(() => {
    const round = (window as DebugWindow).spaceShards?.shell.screen.round;
    if (round) round.score = 60000;
  });
  // Quit from the pause menu: QUIT is its last item.
  await press(page, 'Escape');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  await press(page, 'Enter');
  expect(await screenName(page)).toBe('initials');
  // Up once makes B, then move on; up twice makes C; then A.
  for (const key of ['ArrowUp', 'Enter', 'ArrowUp', 'ArrowUp', 'Enter', 'Enter']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(800);
  const saved = await page.evaluate(() => localStorage.getItem('space-shards.high-scores') ?? '');
  expect(saved).toContain('BCA');
  expect(saved).toContain('60000');
  await page.reload();
  await waitFor(page, 'menu');
  expect(await page.evaluate(() => localStorage.getItem('space-shards.high-scores') ?? '')).toContain('BCA');
  expect(errors).toEqual([]);
});

test('the menu left untouched goes to attract mode, and any key returns to the menu', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  // A short wait, given in the address, rather than the tuning file's.
  await page.goto('/?seed=42&debug&idle=2');
  await waitFor(page, 'menu');
  await waitFor(page, 'attract', 6000);
  await page.screenshot({ path: 'screenshots/attract.png' });
  await press(page, 'KeyQ');
  expect(await screenName(page)).toBe('menu');
  expect(errors).toEqual([]);
});
