import { expect, test, type Page } from '@playwright/test';

type DebugWindow = Window & {
  spaceShards?: {
    shell: { screenName: string; isPaused: boolean; screen: { round?: { state: string } } };
    stars: { object: { visible: boolean } };
  };
};

/** How many pixels in a picture are lit, as a star is against the black. */
async function litPixels(page: Page, picture: Uint8Array): Promise<number> {
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let lit = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! + data[i + 1]! + data[i + 2]! > 60) lit++;
    return lit;
  }, toBase64(picture));
}

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

test('stars twinkle and drift behind the play area, even with the game paused', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?seed=7&debug');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screenName === 'menu');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.screen.round?.state === 'playing', undefined, { timeout: 20000 });
  // Paused, the rocks and ship hold still, so only the stars change.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as DebugWindow).spaceShards?.shell.isPaused === true);
  await page.screenshot({ path: 'screenshots/stars-game.png' });
  const box = await page.locator('#arcade-play-area').boundingBox();
  if (!box) throw new Error('No play area');
  // A strip down the left of the play area, clear of the pause menu in the middle.
  const clip = { x: box.x + 4, y: box.y + box.height * 0.3, width: box.width * 0.18, height: box.height * 0.4 };
  const first = new Uint8Array(await page.screenshot({ clip }));
  await page.waitForTimeout(1500);
  const later = new Uint8Array(await page.screenshot({ clip }));
  expect(first.length === later.length && first.every((byte, i) => byte === later[i])).toBe(false);
  const withStars = await litPixels(page, later);
  // Without the stars, the strip is dark: what was lit was the stars.
  await page.evaluate(() => {
    (window as DebugWindow).spaceShards!.stars.object.visible = false;
  });
  await page.waitForTimeout(200);
  const withoutStars = await litPixels(page, new Uint8Array(await page.screenshot({ clip })));
  expect(withStars).toBeGreaterThan(withoutStars + 20);
  expect(errors).toEqual([]);
});
