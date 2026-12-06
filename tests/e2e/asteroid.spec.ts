import { expect, test, type Page } from '@playwright/test';

/** The share of pixels in a region that are not black, from 0 to 1. */
interface Brightness {
  centre: number;
  corners: number;
}

/**
 * Measure a screenshot inside the browser, so the test needs no image library.
 * The centre and the corners are squares a fifth and a tenth as wide as the screen's short side.
 */
async function measure(page: Page, png: Uint8Array): Promise<Brightness> {
  return page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No 2D context');
    context.drawImage(image, 0, 0);

    const lit = (x: number, y: number, w: number, h: number): number => {
      const { data } = context.getImageData(x, y, w, h);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if ((data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0) > 30) count++;
      }
      return count / (w * h);
    };

    const { width, height } = canvas;
    const s = Math.floor(Math.min(width, height) / 10);
    const c = s * 2;
    return {
      centre: lit(Math.floor((width - c) / 2), Math.floor((height - c) / 2), c, c),
      corners:
        (lit(0, 0, s, s) + lit(width - s, 0, s, s) + lit(0, height - s, s, s) + lit(width - s, height - s, s, s)) / 4,
    };
  }, Array.from(png));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

async function openRock(page: Page, seed: number): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`/?seed=${seed}`);
  // Wait until the game has drawn a few frames.
  await page.waitForFunction(() => Number(document.querySelector<HTMLCanvasElement>('#game')?.dataset['frames']) > 10);
  return errors;
}

test('draws one rock in the middle of a black screen', async ({ page }) => {
  const errors = await openRock(page, 42);
  await expect(page.locator('#game')).toHaveAttribute('data-seed', '42');

  const png = await page.screenshot({ path: 'screenshots/rock-seed-42.png' });
  const brightness = await measure(page, png);

  expect(errors).toEqual([]);
  expect(brightness.centre, 'the rock should fill most of the centre').toBeGreaterThan(0.5);
  expect(brightness.corners, 'the corners should be black').toBe(0);
});

/** How many frames the game has drawn so far. */
async function framesDrawn(page: Page): Promise<number> {
  return page.evaluate(() => Number(document.querySelector<HTMLCanvasElement>('#game')?.dataset['frames']));
}

/** Wait until the game has drawn a few more frames, so a change has reached the screen. */
async function waitForFreshFrames(page: Page): Promise<void> {
  const now = await framesDrawn(page);
  await page.waitForFunction(
    (since) => Number(document.querySelector<HTMLCanvasElement>('#game')?.dataset['frames']) > since + 3,
    now,
  );
}

test('the rock spins', async ({ page }) => {
  const errors = await openRock(page, 42);
  const framesBefore = await framesDrawn(page);
  const first = await page.screenshot();
  await page.waitForTimeout(1000);
  const second = await page.screenshot();

  expect(errors).toEqual([]);
  expect(await framesDrawn(page), 'the game should keep drawing frames').toBeGreaterThan(framesBefore + 10);
  // The rock stays in the middle while it turns.
  expect((await measure(page, first)).centre).toBeGreaterThan(0.5);
  expect((await measure(page, second)).centre).toBeGreaterThan(0.5);
  expect((await measure(page, second)).corners).toBe(0);
  // And the picture has changed, because it has turned.
  expect(sameBytes(first, second)).toBe(false);
});

test('fits a tall, narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 900 });
  const errors = await openRock(page, 42);
  const png = await page.screenshot({ path: 'screenshots/rock-seed-42-narrow.png' });
  const brightness = await measure(page, png);
  expect(errors).toEqual([]);
  expect(brightness.centre).toBeGreaterThan(0.5);
  expect(brightness.corners).toBe(0);
});

test('refits when the window is resized after loading', async ({ page }) => {
  const errors = await openRock(page, 42);
  const canvas = page.locator('#game');
  const wide = await canvas.evaluate((element: HTMLCanvasElement) => element.width / element.height);

  await page.setViewportSize({ width: 500, height: 900 });
  await waitForFreshFrames(page);
  const narrow = await canvas.evaluate((element: HTMLCanvasElement) => element.width / element.height);
  const brightness = await measure(page, await page.screenshot());

  expect(errors).toEqual([]);
  // The drawing surface has taken the new shape of the window.
  expect(wide).toBeCloseTo(1280 / 720, 1);
  expect(narrow).toBeCloseTo(500 / 900, 1);
  // The rock is still in the middle, and not squashed off the edges.
  expect(brightness.centre).toBeGreaterThan(0.5);
  expect(brightness.corners).toBe(0);
});
