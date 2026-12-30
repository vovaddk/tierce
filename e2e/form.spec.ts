import { expect, test } from './helpers.ts';

test('a missing or broken address is named, takes the focus and clears once mended', async ({ page }) => {
  await page.goto('');
  const email = page.getByLabel('Your email');
  const error = page.locator('#email-error');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveAccessibleDescription('Please write your email address.');
  await email.fill('ada@');
  await expect(error).toContainText('name@example.org');
  await email.fill('ada@example.org');
  await expect(error).toBeHidden();
  await expect(email).toHaveAttribute('aria-invalid', 'false');
});

test('a good form carries the bell, admits that nothing was sent and keeps the address clean', async ({
  page,
}) => {
  await page.goto('?note=72');
  await page.getByRole('textbox', { name: 'Your words on it' }).fill('for ada');
  await page.getByLabel('Your email').fill('ada@example.org');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Nothing was sent' })).toBeVisible();
  const letter = page.getByRole('region', { name: 'The message' });
  await expect(letter).toContainText('C5, 523.3 Hz');
  await expect(letter).toContainText('Inscription: FOR ADA');
  await expect(letter).toContainText('From: ada@example.org');
  expect(page.url()).not.toMatch(/example/i);
  // The letter would be wrong for another bell, so it goes when the bell changes.
  await page.getByRole('textbox', { name: 'Your words on it' }).fill('for ben');
  await expect(letter).toBeHidden();
});

test('the specification and the link are copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('?wall=light');
  await page.getByRole('button', { name: 'Copy the specification' }).click();
  await expect(page.locator('[data-out="copied"]')).toHaveText('Specification copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('BELL SPECIFICATION');
  await page.getByRole('button', { name: 'Copy a link to this bell' }).click();
  await expect(page.locator('[data-out="copied"]')).toHaveText('Link copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/tierce\/\?wall=light$/);
});

test('the words stay inside the window, however long', async ({ page }) => {
  await page.goto('');
  const words = page.getByRole('textbox', { name: 'Your words on it' });
  for (const text of ['WWWWWWWWWWWWWWWWWWWWWWWWWWWW', 'A', 'WHITTINGTON 1788. RING ME.', '']) {
    await words.fill(text);
    const over = await words.evaluate((field) => field.scrollWidth - field.clientWidth);
    expect(over, text).toBeLessThanOrEqual(1);
  }
});
