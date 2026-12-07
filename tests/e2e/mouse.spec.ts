import { expect, test, type Page } from '@playwright/test';

/** The shell's testing aid, available with ?debug in the address. */
interface Ship {
  angle: number;
  vx: number;
  vy: number;
}
type DebugWindow = Window & {
  spaceShards?: { shell: { screenName: string; screen: { round?: { state: string; ship: Ship; bullets: { activeCount: number } } } } };
};

/** Start a game on a desktop with the keyboard, and wait until the ship is in play. */
async function startGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=7&debug');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screen.round?.state === 'playing', undefined, { timeout: 20000 });
  return errors;
}

function state(page: Page): Promise<{ ship: Ship; shots: number }> {
  return page.evaluate(() => {
    const round = (window as DebugWindow).spaceShards!.shell.screen.round!;
    return { ship: { angle: round.ship.angle, vx: round.ship.vx, vy: round.ship.vy }, shots: round.bullets.activeCount };
  });
}

async function playMiddle(page: Page): Promise<{ x: number; y: number }> {
  const box = await page.locator('#arcade-play-area').boundingBox();
  if (!box) throw new Error('No play area');
  return { x: box.x + box.width / 2, y: box.y + box.height / 3 };
}

test('on a desktop, the right mouse button thrusts while held, without firing or opening the browser\'s menu', async ({ page }) => {
  const errors = await startGame(page);
  const middle = await playMiddle(page);
  const menus = await page.evaluateHandle(() => {
    const seen = { opened: 0 };
    window.addEventListener('contextmenu', (event) => {
      if (!event.defaultPrevented) seen.opened++;
    });
    return seen;
  });
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(400);
  const moving = await state(page);
  expect(Math.hypot(moving.ship.vx, moving.ship.vy)).toBeGreaterThan(2);
  expect(moving.shots).toBe(0);
  await page.mouse.up({ button: 'right' });
  expect(await menus.evaluate((seen) => seen.opened)).toBe(0);
  // Let go, it coasts: no more thrust.
  const after = await state(page);
  await page.waitForTimeout(300);
  expect(Math.hypot((await state(page)).ship.vx, (await state(page)).ship.vy)).toBeLessThanOrEqual(Math.hypot(after.ship.vx, after.ship.vy));
  expect(errors).toEqual([]);
});

test('on a desktop, a left click fires', async ({ page }) => {
  const errors = await startGame(page);
  const middle = await playMiddle(page);
  await page.mouse.click(middle.x, middle.y);
  expect((await state(page)).shots).toBe(1);
  expect(errors).toEqual([]);
});

test('on a desktop, holding the left button goes on firing, and stops on letting go', async ({ page }) => {
  const errors = await startGame(page);
  const middle = await playMiddle(page);
  await page.evaluate(`(() => {
    window.shots = 0;
    window.spaceShards.shell.screen.round.invulnerableLeft = 100;
    window.spaceShards.shell.screen.round.shipFired.connect(() => window.shots++);
  })()`);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  const held = (await page.evaluate('window.shots')) as number;
  expect(held).toBeGreaterThanOrEqual(4);
  expect(held).toBeLessThanOrEqual(6);
  await page.waitForTimeout(600);
  expect(await page.evaluate('window.shots')).toBe(held);
  expect(errors).toEqual([]);
});

test('on a desktop, a left click while the right button thrusts still fires', async ({ page }) => {
  const errors = await startGame(page);
  const middle = await playMiddle(page);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(100);
  await page.mouse.down({ button: 'left' });
  await page.mouse.up({ button: 'left' });
  expect((await state(page)).shots).toBe(1);
  await page.mouse.up({ button: 'right' });
  expect(errors).toEqual([]);
});

test('on a desktop, Ctrl with the wheel is left to the browser, to zoom, and does not turn the ship', async ({ page }) => {
  const errors = await startGame(page);
  const start = (await state(page)).ship.angle;
  const blocked = await page.evaluate(() => {
    const event = new WheelEvent('wheel', { deltaY: 100, ctrlKey: true, cancelable: true, bubbles: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(blocked).toBe(false);
  await page.waitForTimeout(200);
  expect((await state(page)).ship.angle).toBeCloseTo(start, 9);
  expect(errors).toEqual([]);
});

test('on a desktop, the wheel turns the ship a small step for each click, down clockwise, and the page never scrolls', async ({ page }) => {
  const errors = await startGame(page);
  const middle = await playMiddle(page);
  await page.mouse.move(middle.x, middle.y);
  const start = (await state(page)).ship.angle;
  // Two clicks down: two 5-degree steps clockwise, which lowers the angle.
  await page.mouse.wheel(0, 100);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(300);
  const turned = ((start - (await state(page)).ship.angle) * 180) / Math.PI;
  expect(turned).toBeCloseTo(10, 0);
  // A burst of 20 clicks up, all at once, turns at most 30 degrees back: no more can wait to be done.
  const before = (await state(page)).ship.angle;
  await page.evaluate(() => {
    for (let i = 0; i < 20; i++) window.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, deltaMode: 0, cancelable: true }));
  });
  await page.waitForTimeout(500);
  const back = (((await state(page)).ship.angle - before) * 180) / Math.PI;
  expect(back).toBeCloseTo(30, 0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(errors).toEqual([]);
});
