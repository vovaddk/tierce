import { expect, HIGHEST_FIRST, picture, rowGlow, show, stands, test } from './helpers.ts';

test('one line sounds alone: its row turns orange, it swings, and the others lie still', async ({ page }) => {
  await page.goto('');
  expect(await rowGlow(page, 'tierce')).toBe(0);
  await page.locator('.row-tierce [data-touch]').click();
  await expect.poll(() => rowGlow(page, 'tierce')).toBeGreaterThan(0.5);
  await expect.poll(() => stands(page.locator('.row-tierce'))).toBe(false);
  expect(await rowGlow(page, 'hum')).toBe(0);
  expect(await rowGlow(page, 'quint')).toBe(0);
});

test('the lines answer the keyboard', async ({ page }) => {
  await page.goto('');
  await page.locator('.row-hum [data-touch]').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => rowGlow(page, 'hum')).toBeGreaterThan(0.5);
  await page.locator('.row-prime [data-touch]').focus();
  await page.keyboard.press('Space');
  await expect.poll(() => rowGlow(page, 'prime')).toBeGreaterThan(0.5);
  // A second line does not silence the first.
  expect(await rowGlow(page, 'hum')).toBeGreaterThan(0.5);
});

test('the whole bell sounds in all five and fades from the top down', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: 'Strike all five' }).first().click();
  for (const partial of HIGHEST_FIRST) {
    await expect.poll(() => rowGlow(page, partial), partial).toBeGreaterThan(0.1);
  }
  await expect.poll(() => rowGlow(page, 'nominal'), { timeout: 40_000 }).toBeLessThan(0.3);
  expect(await rowGlow(page, 'hum')).toBeGreaterThan(await rowGlow(page, 'nominal'));
});

test('a held mouse button can be drawn across the lines', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a finger scrolls instead');
  await page.goto('');
  const box = await page.locator('.rows').boundingBox();
  if (!box) throw new Error('There are no rows');
  await page.mouse.move(box.width / 2, box.height * 0.1);
  await page.mouse.down();
  for (const [i, partial] of HIGHEST_FIRST.entries()) {
    await page.mouse.move(box.width / 2, box.height * (0.1 + i * 0.2), { steps: 4 });
    // A held line is orange all through, however much of its tone has gone.
    await expect.poll(() => rowGlow(page, partial), partial).toBe(1);
  }
  await page.mouse.up();
  await expect.poll(() => rowGlow(page, 'hum')).toBeLessThan(1);
  expect(await rowGlow(page, 'hum')).toBeGreaterThan(0.1);
});

test('without the prime the note is still there, and the prime is not', async ({ page }) => {
  await page.goto('');
  const strikeNote = page.locator('[data-ear]');
  await page.getByRole('button', { name: 'Strike without the prime' }).click();
  await expect
    .poll(() => strikeNote.evaluate((row) => Number(getComputedStyle(row).getPropertyValue('--ear'))))
    .toBeGreaterThan(0.5);
  await page.evaluate(() => {
    scrollTo({ top: 0, behavior: 'instant' });
  });
  await expect.poll(() => rowGlow(page, 'hum')).toBeGreaterThan(0.5);
  expect(await rowGlow(page, 'prime')).toBe(0);
});

test('a small bell has no such proof, and the page takes it back', async ({ page }) => {
  await page.goto('?note=84');
  await expect(page.locator('[data-out="proof"]')).toContainText('too small for the proof');
  await page.getByRole('button', { name: 'Strike without the prime' }).click();
  await show(page.locator('#tune'));
  await expect(page.locator('[data-label="hum"]')).toHaveClass(/sounding/);
  expect(await page.locator('[data-ear]').getAttribute('style')).toMatch(/--ear: 0;?$/);
});

test('rings turn as cast, stop when held, and stop for good when tuned', async ({ page }) => {
  await page.goto('');
  const disc = page.locator('.disc');
  await show(disc, 'center');
  await expect.poll(() => stands(disc)).toBe(false);
  const hold = page.getByRole('button', { name: 'Hold the rings' });
  await hold.evaluate((button: HTMLElement) => {
    button.click();
  });
  await expect(hold).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => stands(disc)).toBe(true);
  await hold.evaluate((button: HTMLElement) => {
    button.click();
  });
  await expect.poll(() => stands(disc)).toBe(false);

  await page.goto('?cut=tuned');
  await expect(page.getByRole('button', { name: 'Play the nominal alone' })).toContainText('still');
  await show(disc, 'center');
  await expect.poll(() => stands(disc)).toBe(true);
  expect(await picture(disc)).toMatch(/hot 0 /);
});

test('the five lines become the bell, and the bell grows with the note', async ({ page }) => {
  await page.goto('?note=84');
  const metal = page.locator('.metal');
  const scale = (): Promise<number> =>
    metal.evaluate((element) => Number(getComputedStyle(element).getPropertyValue('--scale')));
  await show(metal, 'center');
  await expect.poll(scale).toBeLessThan(0.7);
  const small = await picture(metal);
  await page.getByRole('slider', { name: 'Strike note' }).focus();
  await page.keyboard.press('Home');
  await page.getByRole('radio', { name: /^heavy/ }).check();
  await show(metal, 'center');
  await expect.poll(scale).toBe(1);
  expect(await picture(metal)).not.toBe(small);
});

test('the sign opens the sheet of parts, and a part closes it', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: 'Parts of this page' }).focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('navigation', { name: 'Parts of this page' });
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await page.keyboard.press('Enter');
  await sheet.getByRole('link', { name: /Weigh/ }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/#weigh$/);
  await expect(page.locator('#weigh-title')).toBeInViewport();
});
