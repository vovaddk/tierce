import { expect, HIGHEST_FIRST, rowGlow, test } from './helpers.ts';

test('the first screen holds the offer, the five lines and the stroke', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('h1')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Strike all five' }).first()).toBeInViewport({ ratio: 1 });
  for (const partial of HIGHEST_FIRST) {
    await expect(page.locator(`.row-${partial} .huge`)).toBeInViewport({ ratio: 1 });
  }
});

test('buttons are large enough for a thumb', async ({ page }) => {
  await page.goto('');
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('button, .choice label, input:not([type="radio"])')]
      .filter((element) => element.checkVisibility() && !element.closest('.labels'))
      .map((element) => ({
        name: element.textContent.trim() || element.id,
        height: element.getBoundingClientRect().height,
      }))
      .filter(({ height }) => height < 43.5),
  );
  expect(small).toEqual([]);
});

test('a tap sounds a line', async ({ page }) => {
  await page.goto('');
  await page.locator('.row-quint [data-touch]').tap();
  await expect.poll(() => rowGlow(page, 'quint')).toBeGreaterThan(0.1);
  expect(await rowGlow(page, 'hum')).toBe(0);
});

test('the sign leaves the text on the way down and returns on the way up', async ({ page }) => {
  await page.goto('');
  const sign = page.getByRole('button', { name: 'Parts of this page' });
  await expect(sign).toBeInViewport();
  await page.evaluate(() => scrollBy({ top: 900, behavior: 'instant' }));
  await expect(sign).not.toBeInViewport();
  await page.evaluate(() => scrollBy({ top: -200, behavior: 'instant' }));
  await expect(sign).toBeInViewport();
});
