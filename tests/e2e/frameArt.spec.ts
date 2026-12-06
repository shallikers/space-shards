import { expect, test, type Page } from '@playwright/test';

/** The frame's testing aid, available with ?debug in the address. */
interface DebugFrame {
  flyIn(): void;
  shake(): void;
  recede(): void;
  setPulsing(on: boolean): void;
  dispose(): void;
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
  return (await goldImage(page, area)).mask;
}

/** As goldMask, with the image's width and height, so rows can be read. */
async function goldImage(page: Page, area: Area): Promise<{ mask: string; width: number; height: number }> {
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
    return { mask, width: image.width, height: image.height };
  }, Array.from(png));
}

const count = (mask: string): number => mask.split('').filter((bit) => bit === '1').length;

/**
 * How many pixels differ between two masks of the same area. Twinkling stars
 * and drifting rocks behind a letter's soft edge can tip a few edge pixels
 * either way, so comparisons allow a small number of differences.
 */
function differences(a: string, b: string): number {
  let found = Math.abs(a.length - b.length);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) found++;
  return found;
}

/** True when two masks match apart from a few soft-edge pixels: under 1% of the gold. */
function sameLetters(a: string, b: string): boolean {
  return differences(a, b) < Math.max(count(a), count(b)) * 0.01;
}

/** How many separate gold shapes run down an area, counting rows that hold any gold. */
async function goldRuns(page: Page, area: Area): Promise<number> {
  const { mask, width, height } = await goldImage(page, area);
  let runs = 0;
  let inRun = false;
  for (let row = 0; row < height; row++) {
    const gold = mask.slice(row * width, (row + 1) * width).includes('1');
    if (gold && !inRun) runs++;
    inRun = gold;
  }
  return runs;
}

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

/**
 * Stop the pulse, and wait for the letters to come to rest. A stopping letter
 * finishes its swell or shrink first, which takes up to half a pulse: 2 seconds.
 */
async function stopPulse(page: Page): Promise<void> {
  await tell(page, 'pulseOff');
  await page.waitForTimeout(2300);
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
  // The page's clock is held still and moved on by the test, so the check just after the start does not depend on how busy the computer is.
  // Moving the clock on draws every frame in between, which is slow without a graphics card, so this test is given longer.
  test.setTimeout(120_000);
  await page.clock.install();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=42&debug');
  await page.clock.runFor(4000);
  await page.waitForFunction(() => {
    const frame = (window as DebugWindow).spaceShards?.frame;
    return frame !== undefined && !frame.isFlying;
  });
  await stopPulse(page);
  await page.clock.runFor(100);
  const band = await box(page, '#arcade-right-word');
  // The bottom of the right-hand band holds the last letter, which starts its flight last.
  const lastLetter = { ...band, y: band.y + band.height * 0.82, height: band.height * 0.18 };
  const landed = await goldMask(page, band);
  const lastLanded = count(await goldMask(page, lastLetter));

  await tell(page, 'flyIn');
  await page.clock.runFor(100);
  const flying = await page.evaluate(() => (window as DebugWindow).spaceShards?.frame.isFlying);
  const lastEarly = count(await goldMask(page, lastLetter));
  await page.clock.runFor(4000);
  const flyingAfter = await page.evaluate(() => (window as DebugWindow).spaceShards?.frame.isFlying);
  await page.clock.runFor(100);
  const relanded = await goldMask(page, band);

  expect(lastLanded).toBeGreaterThan(300);
  expect(flying).toBe(true);
  expect(flyingAfter).toBe(false);
  // Just after the start, the last letter has not yet arrived.
  expect(lastEarly).toBeLessThan(lastLanded * 0.5);
  // Once landed, every letter is back where it was.
  expect(sameLetters(relanded, landed), `${differences(relanded, landed)} pixels differ`).toBe(true);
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

test('each word has one letter per line, every letter inside its band', async ({ page }) => {
  const errors = await openLanded(page);
  await stopPulse(page);
  const words = [
    { selector: '#arcade-left-word', letters: 5, inner: 'right' },
    { selector: '#arcade-right-word', letters: 6, inner: 'left' },
  ] as const;
  for (const { selector, letters, inner } of words) {
    const band = await box(page, selector);
    expect(await goldRuns(page, band), `${selector}: separate letters`).toBe(letters);
    // No gold reaches the bevel on the band's inner edge, nor the screen's outer edge.
    // (The game's canvas covers the play area itself, so the bevel is the last place gold could show.)
    const strip = 12;
    const intoPlay = inner === 'right' ? { ...band, x: band.x + band.width - strip, width: strip } : { ...band, width: strip };
    const outerEdge = inner === 'right' ? { ...band, width: strip } : { ...band, x: band.x + band.width - strip, width: strip };
    expect(count(await goldMask(page, intoPlay)), `${selector}: gold on the bevel`).toBe(0);
    expect(count(await goldMask(page, outerEdge)), `${selector}: gold at the screen's edge`).toBe(0);
  }
  expect(errors).toEqual([]);
});

test('disposing the frame stops its drawing and removes it', async ({ page }) => {
  await openLanded(page);
  const result = await page.evaluate(async () => {
    const art = document.querySelector<HTMLCanvasElement>('canvas[data-role="frame-art"]');
    const frame = (window as DebugWindow).spaceShards?.frame;
    if (!art || !frame) throw new Error('No frame');
    const frames = (): number => Number(art.dataset['frames'] ?? 0);
    const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
    const before = frames();
    await wait(200);
    const running = frames() > before;
    frame.dispose();
    const atDispose = frames();
    await wait(300);
    return { running, stopped: frames() === atDispose, removed: document.querySelector('#arcade-screen') === null };
  });
  expect(result).toEqual({ running: true, stopped: true, removed: true });
});

test('the letters shake, then settle back exactly where they were', async ({ page }) => {
  await openLanded(page);
  await stopPulse(page);
  const band = await box(page, '#arcade-right-word');
  const before = await goldMask(page, band);
  await tell(page, 'shake');
  await page.waitForTimeout(60);
  const during = await goldMask(page, band);
  await page.waitForTimeout(900);
  const after = await goldMask(page, band);
  expect(sameLetters(during, before)).toBe(false);
  expect(sameLetters(after, before), `${differences(after, before)} pixels differ`).toBe(true);
});

test('the letters recede into the distance and come back', async ({ page }) => {
  await openLanded(page);
  await stopPulse(page);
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
  // The letters pulse only during play, so turn the pulse on here.
  await page.evaluate(() => (window as DebugWindow).spaceShards?.frame.setPulsing(true));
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
