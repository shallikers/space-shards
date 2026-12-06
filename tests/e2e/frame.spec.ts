import { expect, test, type Page } from '@playwright/test';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function box(page: Page, selector: string): Promise<Box> {
  const found = await page.locator(selector).boundingBox();
  if (!found) throw new Error(`${selector} is not on screen`);
  return found;
}

/** Wait until the game has drawn a few more frames, so a change has reached the screen. */
async function waitForFreshFrames(page: Page): Promise<void> {
  const frames = (): number => Number(document.querySelector<HTMLCanvasElement>('#game')?.dataset['frames'] ?? 0);
  const now = await page.evaluate(frames);
  await page.waitForFunction(
    (since) => Number(document.querySelector<HTMLCanvasElement>('#game')?.dataset['frames'] ?? 0) > since + 3,
    now,
  );
}

/** Check the frame's shape and parts in the current window. */
async function checkFrame(page: Page, windowWidth: number, windowHeight: number): Promise<void> {
  const screen = await box(page, '#arcade-screen');
  const play = await box(page, '#game');
  const left = await box(page, '#arcade-left-word');
  const right = await box(page, '#arcade-right-word');
  const top = await box(page, '#arcade-top-info');
  const px = 1.5; // Allowance for rounding to whole pixels.

  // The screen keeps its 16:9 shape, fits the window, touches it on one pair of sides, and is centred.
  expect(screen.width / screen.height).toBeCloseTo(16 / 9, 2);
  expect(screen.width).toBeLessThanOrEqual(windowWidth + px);
  expect(screen.height).toBeLessThanOrEqual(windowHeight + px);
  expect(Math.min(windowWidth - screen.width, windowHeight - screen.height)).toBeLessThan(px);
  expect(Math.abs(screen.x - (windowWidth - screen.x - screen.width))).toBeLessThan(px);
  expect(Math.abs(screen.y - (windowHeight - screen.y - screen.height))).toBeLessThan(px);

  // The play area is 4:3, whole, inside the screen, between 8% bands, and centred across it.
  expect(play.width / play.height).toBeCloseTo(4 / 3, 2);
  expect(Math.abs(play.y - screen.y - screen.height * 0.08)).toBeLessThan(px);
  expect(Math.abs(screen.y + screen.height - (play.y + play.height) - screen.height * 0.08)).toBeLessThan(px);
  expect(Math.abs(play.x - screen.x - (screen.x + screen.width - play.x - play.width))).toBeLessThan(px);

  // The words line up with the top and bottom of the play area, either side of it.
  for (const word of [left, right]) {
    expect(Math.abs(word.y - play.y)).toBeLessThan(px);
    expect(Math.abs(word.height - play.height)).toBeLessThan(px);
  }
  expect(Math.abs(left.x + left.width - play.x)).toBeLessThan(px);
  expect(Math.abs(right.x - (play.x + play.width))).toBeLessThan(px);

  // The top band sits above the play area, at its width.
  expect(Math.abs(top.x - play.x)).toBeLessThan(px);
  expect(Math.abs(top.width - play.width)).toBeLessThan(px);
  expect(Math.abs(top.y + top.height - play.y)).toBeLessThan(px);

  // The canvas draws at its on-screen size, so the rock is sharp and not stretched.
  const drawing = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game');
    const ratio = Math.min(window.devicePixelRatio, 2);
    return canvas
      ? { width: canvas.width, height: canvas.height, wanted: [canvas.clientWidth * ratio, canvas.clientHeight * ratio] }
      : { width: 0, height: 0, wanted: [1, 1] };
  });
  expect(Math.abs(drawing.width - (drawing.wanted[0] ?? 0))).toBeLessThan(2);
  expect(Math.abs(drawing.height - (drawing.wanted[1] ?? 0))).toBeLessThan(2);

  // The letters spread over the full height of the play area, inside their side bands.
  for (const [selector, band] of [['#arcade-left-word', left], ['#arcade-right-word', right]] as const) {
    const letters = await page.locator(`${selector} span`).evaluateAll((spans) =>
      spans.map((span) => {
        const r = span.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      }),
    );
    const first = letters[0];
    const last = letters[letters.length - 1];
    if (!first || !last) throw new Error(`${selector} has no letters`);
    expect(first.top - play.y).toBeLessThan(play.height * 0.05);
    expect(play.y + play.height - last.bottom).toBeLessThan(play.height * 0.05);
    for (const letter of letters) {
      expect(letter.left).toBeGreaterThanOrEqual(band.x - px);
      expect(letter.right).toBeLessThanOrEqual(band.x + band.width + px);
    }
  }

  // The spare space outside the screen is black, and the frame is coloured, not black.
  const shot = await page.screenshot();
  const colourAt = async (x: number, y: number): Promise<number> => pixelBrightness(page, shot, x, y);
  expect(await colourAt(screen.x + 4, screen.y + 4), 'the frame should be coloured').toBeGreaterThan(30);
  if (screen.x > 4) expect(await colourAt(screen.x / 2, windowHeight / 2), 'spare space at the side').toBe(0);
  if (screen.y > 4) expect(await colourAt(windowWidth / 2, screen.y / 2), 'spare space above').toBe(0);
}

/** The red, green and blue values of one pixel of a screenshot, added together. */
async function pixelBrightness(page: Page, png: Uint8Array, x: number, y: number): Promise<number> {
  return page.evaluate(
    async ({ bytes, x, y }) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No 2D context');
      context.drawImage(image, 0, 0);
      const [r = 0, g = 0, b = 0] = context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
      return r + g + b;
    },
    { bytes: Array.from(png), x, y },
  );
}

const shapes: ReadonlyArray<readonly [string, number, number]> = [
  ['16-9', 1600, 900],
  ['wide', 2000, 800],
  ['4-3', 1024, 768],
  ['tall', 600, 900],
];

for (const [name, width, height] of shapes) {
  test(`keeps the arcade frame's shape in a ${name} window`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width, height });
    await page.goto('/?seed=42');
    await waitForFreshFrames(page);

    await checkFrame(page, width, height);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `screenshots/frame-${name}.png` });
  });
}

test('spells SPACE down the left and SHARDS down the right, one letter under another', async ({ page }) => {
  await page.goto('/?seed=42');
  for (const [selector, word] of [['#arcade-left-word', 'SPACE'], ['#arcade-right-word', 'SHARDS']] as const) {
    const letters = page.locator(`${selector} span`);
    await expect(letters).toHaveText(word.split(''));
    await expect(page.locator(selector)).toHaveAttribute('aria-label', word);
    // Each letter sits below the one before it.
    const tops = await letters.evaluateAll((spans) => spans.map((span) => span.getBoundingClientRect().top));
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1] ?? 0);
  }
});

test('refits the frame when the window is resized after loading', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/?seed=42');
  await waitForFreshFrames(page);
  const before = await box(page, '#game');

  await page.setViewportSize({ width: 600, height: 900 });
  await waitForFreshFrames(page);
  const after = await box(page, '#game');
  const bufferWidth = await page.evaluate(() => document.querySelector<HTMLCanvasElement>('#game')?.width ?? 0);

  expect(after.width).toBeLessThan(before.width);
  // The drawing surface has shrunk with it, so the rock is redrawn at the new size.
  expect(bufferWidth).toBeLessThan(before.width);
  await checkFrame(page, 600, 900);
});
