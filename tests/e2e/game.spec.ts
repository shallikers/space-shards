import { expect, test, type Page } from '@playwright/test';

/** The parts of the round the tests read and move, through the ?debug testing aid. */
interface DebugRock { x: number; y: number; vx: number; vy: number; entering: boolean }
interface DebugRound {
  state: string;
  score: number;
  lives: number;
  level: number;
  invulnerableLeft: number;
  rocks: DebugRock[];
  ship: { x: number; y: number; angle: number };
  bullets: { activeCount: number };
}
type DebugWindow = Window & { spaceShards?: { shell: { screenName: string; screen: { round?: DebugRound } } } };

/** Open the game and play until the player has the ship. */
async function startGame(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=11&debug');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await page.waitForTimeout(800);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screen.round?.state === 'playing', null, { timeout: 20000 });
  return errors;
}

/** Run a function on the round in the page. */
async function onRound<T>(page: Page, run: (round: DebugRound) => T): Promise<T> {
  return page.evaluate(`(${run.toString()})(window.spaceShards.shell.screen.round)`) as Promise<T>;
}

test('a game starts with the ship flying in, and rocks drifting onto the screen', async ({ page }) => {
  const errors = await startGame(page);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'screenshots/game-playing.png' });
  const round = await onRound(page, (r) => ({ rocks: r.rocks.length, x: r.ship.x, y: r.ship.y, lives: r.lives }));
  expect(round.rocks).toBeGreaterThan(0);
  // The ship comes to rest in the middle.
  expect(Math.hypot(round.x, round.y)).toBeLessThan(0.5);
  expect(errors).toEqual([]);
});

test('Space fires, and shooting a rock scores', async ({ page }) => {
  const errors = await startGame(page);
  // One rock, straight ahead of the ship, standing still.
  await onRound(page, (r) => {
    r.rocks.splice(1);
    const rock = r.rocks[0];
    if (rock) Object.assign(rock, { x: r.ship.x, y: r.ship.y + 5, vx: 0, vy: 0, entering: false });
    r.ship.angle = 0;
  });
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(250);
  }
  expect(await onRound(page, (r) => r.score)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('a rock hitting the ship destroys it, and a life is lost', async ({ page }) => {
  const errors = await startGame(page);
  const livesBefore = await onRound(page, (r) => r.lives);
  await onRound(page, (r) => {
    r.invulnerableLeft = 0;
    const rock = r.rocks[0];
    if (rock) Object.assign(rock, { x: r.ship.x, y: r.ship.y, vx: 0, vy: 0, entering: false });
  });
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screen.round?.state === 'exploding', null, { timeout: 5000 });
  await page.screenshot({ path: 'screenshots/game-explosion.png' });
  expect(await onRound(page, (r) => r.lives)).toBe(livesBefore - 1);
  expect(errors).toEqual([]);
});

test('clearing the last rock starts the next level with a celebration lap', async ({ page }) => {
  const errors = await startGame(page);
  await onRound(page, (r) => {
    r.rocks.splice(0);
  });
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screen.round?.state === 'lapping', null, { timeout: 5000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'screenshots/game-lap.png' });
  expect(await onRound(page, (r) => r.level)).toBe(2);
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screen.round?.state === 'playing', null, { timeout: 8000 });
  expect(errors).toEqual([]);
});

test('a large rock breaks apart into smaller pieces of its own shape', async ({ page }) => {
  const errors = await startGame(page);
  // One large grey rock, straight ahead of the ship, standing still.
  await onRound(page, (r) => {
    const rock = r.rocks.find((k) => (k as unknown as { size: number; material: string }).size === 0);
    r.rocks.splice(0, r.rocks.length, ...(rock ? [rock] : []));
    if (rock) Object.assign(rock, { x: r.ship.x, y: r.ship.y + 6, vx: 0, vy: 0, entering: false });
    r.ship.angle = 0;
  });
  for (let i = 0; i < 6 && (await onRound(page, (r) => r.rocks.length)) <= 1; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(350);
  }
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'screenshots/game-break-up.png' });
  const sizes = await onRound(page, (r) => r.rocks.map((k) => (k as unknown as { size: number }).size));
  expect(sizes.length).toBeGreaterThan(1);
  expect(sizes.every((size) => size > 0)).toBe(true);
  expect(errors).toEqual([]);
});

/** Count the shots the ship fires from now on, in window.shots. */
async function countShots(page: Page): Promise<void> {
  await page.evaluate(`(() => {
    window.shots = 0;
    window.spaceShards.shell.screen.round.shipFired.connect(() => window.shots++);
  })()`);
}

function shots(page: Page): Promise<number> {
  return page.evaluate('window.shots') as Promise<number>;
}

test('holding Space goes on firing, about four a second, and stops on letting go', async ({ page }) => {
  const errors = await startGame(page);
  await onRound(page, (r) => {
    r.invulnerableLeft = 100;
  });
  await countShots(page);
  await page.keyboard.down(' ');
  await page.waitForTimeout(1000);
  await page.keyboard.up(' ');
  const held = await shots(page);
  // A press, then a shot every quarter of a second.
  expect(held).toBeGreaterThanOrEqual(4);
  expect(held).toBeLessThanOrEqual(6);
  expect(await onRound(page, (r) => r.bullets.activeCount)).toBeLessThanOrEqual(4);
  await page.waitForTimeout(600);
  expect(await shots(page)).toBe(held);
  // A tap still fires just one.
  await page.keyboard.press(' ');
  expect(await shots(page)).toBe(held + 1);
  expect(errors).toEqual([]);
});

/** Pause with Escape, then choose CARRY ON, the top item, by holding a key down. Returns once play has carried on. */
async function carryOnHolding(page: Page, key: string): Promise<void> {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  await page.keyboard.down(key);
  await page.waitForFunction(() => !(window as unknown as { spaceShards: { shell: { isPaused: boolean } } }).spaceShards.shell.isPaused);
}

for (const [name, key] of [['Space', ' '], ['Return', 'Enter']] as const) {
  test(`choosing CARRY ON with ${name}, held down, fires nothing until it is let go and pressed again`, async ({ page }) => {
    const errors = await startGame(page);
    await onRound(page, (r) => {
      r.invulnerableLeft = 100;
    });
    await countShots(page);
    await carryOnHolding(page, key);
    await page.waitForTimeout(800);
    expect(await shots(page)).toBe(0);
    await page.keyboard.up(key);
    // Held again, it fires once more, and goes on firing.
    await page.keyboard.down(key);
    await page.waitForTimeout(600);
    await page.keyboard.up(key);
    expect(await shots(page)).toBeGreaterThanOrEqual(2);
    expect(errors).toEqual([]);
  });
}
