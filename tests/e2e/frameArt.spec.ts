import { expect, test, type Page } from '@playwright/test';

/** The frame's testing aid, available with ?debug in the address. */
interface DebugFrame {
  flyIn(): void;
  shake(): void;
  recede(): void;
  setPulsing(on: boolean): void;
  readonly isFlying: boolean;
}
type DebugWindow = Window & { spaceShards?: { frame: DebugFrame } };

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function box(page: Page, selector: string): Promise<Area> {
  const found = await page.locator(selector).boundingBox();
  if (!found) throw new Error(`${selector} is not on screen`);
  return found;
}

/**
 * Which pixels in an area are gold, as a string of 0s and 1s, one per pixel.
 * Only the letters are gold: the stars, rings and rocks are not.
 */
async function goldMask(page: Page, area: Area): Promise<string> {
  const png: Uint8Array = await page.screenshot({ clip: area });
  return page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No 2D context');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let mask = '';
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      mask += r > 170 && g > 110 && b < 90 && r > b + 100 ? '1' : '0';
    }
    return mask;
  }, Array.from(png));
}

const count = (mask: string): number => mask.split('').filter((bit) => bit === '1').length;

/** Open the game with the testing aid, and wait until the letters have landed. */
async function openLanded(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=42&debug');
  await page.waitForFunction(() => {
    const frame = (window as DebugWindow).spaceShards?.frame;
    return frame !== undefined && !frame.isFlying;
  });
  return errors;
}

/** Tell the frame to do something, through the testing aid. */
async function tell(page: Page, action: 'flyIn' | 'shake' | 'recede' | 'pulseOff'): Promise<void> {
  await page.evaluate((name) => {
    const target = (window as DebugWindow).spaceShards?.frame;
    if (!target) throw new Error('No debug frame');
    if (name === 'flyIn') target.flyIn();
    else if (name === 'shake') target.shake();
    else if (name === 'recede') target.recede();
    else target.setPulsing(false);
  }, action);
}

test('the letters fly in from the edges and land in place', async ({ page }) => {
  await openLanded(page);
  await tell(page, 'pulseOff');
  const band = await box(page, '#arcade-right-word');
  // The bottom of the right-hand band holds the last letter, which starts its flight last.
  const lastLetter = { ...band, y: band.y + band.height * 0.82, height: band.height * 0.18 };
  const landed = await goldMask(page, band);
  const lastLanded = count(await goldMask(page, lastLetter));

  await tell(page, 'flyIn');
  const flying = await page.evaluate(() => (window as DebugWindow).spaceShards?.frame.isFlying);
  const lastEarly = count(await goldMask(page, lastLetter));
  await page.waitForFunction(() => !(window as DebugWindow).spaceShards?.frame.isFlying);
  await page.waitForTimeout(100);
  const relanded = await goldMask(page, band);

  expect(lastLanded).toBeGreaterThan(300);
  expect(flying).toBe(true);
  // Just after the start, the last letter has not yet arrived.
  expect(lastEarly).toBeLessThan(lastLanded * 0.5);
  // Once landed, every letter is back exactly where it was.
  expect(relanded).toEqual(landed);
});

test('the letters spread over the height of the play area on both sides', async ({ page }) => {
  const errors = await openLanded(page);
  for (const selector of ['#arcade-left-word', '#arcade-right-word']) {
    const band = await box(page, selector);
    const slice = band.height * 0.15;
    const topGold = count(await goldMask(page, { ...band, height: slice }));
    const bottomGold = count(await goldMask(page, { ...band, y: band.y + band.height - slice, height: slice }));
    expect(topGold, `${selector}: a letter near the top`).toBeGreaterThan(200);
    expect(bottomGold, `${selector}: a letter near the bottom`).toBeGreaterThan(200);
  }
  expect(errors).toEqual([]);
});

test('the letters shake, then settle back exactly where they were', async ({ page }) => {
  await openLanded(page);
  await tell(page, 'pulseOff');
  await page.waitForTimeout(200);
  const band = await box(page, '#arcade-right-word');
  const before = await goldMask(page, band);
  await tell(page, 'shake');
  await page.waitForTimeout(60);
  const during = await goldMask(page, band);
  await page.waitForTimeout(900);
  const after = await goldMask(page, band);
  expect(during).not.toEqual(before);
  expect(after).toEqual(before);
});

test('the letters recede into the distance and come back', async ({ page }) => {
  await openLanded(page);
  await tell(page, 'pulseOff');
  const band = await box(page, '#arcade-left-word');
  const before = count(await goldMask(page, band));
  await tell(page, 'recede');
  await page.waitForTimeout(1100);
  const away = count(await goldMask(page, band));
  await page.waitForTimeout(1600);
  const back = count(await goldMask(page, band));
  expect(away).toBeLessThan(before * 0.6);
  expect(Math.abs(back - before)).toBeLessThan(before * 0.02);
});

test('the letters pulse slowly while pulsing is on', async ({ page }) => {
  await openLanded(page);
  const band = await box(page, '#arcade-left-word');
  const sizes: number[] = [];
  for (let i = 0; i < 5; i++) {
    sizes.push(count(await goldMask(page, band)));
    await page.waitForTimeout(500);
  }
  // A 6% swell changes the letters' area by roughly 12% from largest to smallest.
  expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(1.04);
});

test('the screen looks set into the plastic, lit from the upper left', async ({ page }) => {
  await openLanded(page);
  const play = await box(page, '#game');
  const png: Uint8Array = await page.screenshot();
  const brightness = await page.evaluate(
    async ({ bytes, points }) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No 2D context');
      context.drawImage(image, 0, 0);
      return points.map(([x, y]) => {
        const [r = 0, g = 0, b = 0] = context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
        return r + g + b;
      });
    },
    {
      bytes: Array.from(png),
      points: <[number, number][]>[
        [play.x + play.width / 2, play.y - 3], // top slope
        [play.x + play.width / 2, play.y + play.height + 3], // bottom slope
        [play.x - 3, play.y + play.height / 2], // left slope
        [play.x + play.width + 3, play.y + play.height / 2], // right slope
      ],
    },
  );
  const [top = 0, bottom = 0, left = 0, right = 0] = brightness;
  expect(bottom).toBeGreaterThan(top + 60);
  expect(right).toBeGreaterThan(left + 60);
});
