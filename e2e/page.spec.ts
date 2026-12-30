import AxeBuilder from '@axe-core/playwright';
import { expect, picture, rowGlow, show, stands, test } from './helpers.ts';

test('nothing is wider than the window', async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('');
    const over = await page.evaluate(() => {
      const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const text = [...document.querySelectorAll('h1, h2, h3, p, dd, td, button, label, figcaption')]
        .filter((element) => element.checkVisibility() && !element.closest('.visually-hidden, .skip'))
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return box.right > innerWidth + 1 || box.left < -1;
        })
        .map((element) => element.textContent.trim().slice(0, 40));
      return { wide, text };
    });
    expect(over, `at ${width}`).toEqual({ wide: 0, text: [] });
  }
});

test('axe finds nothing, in rest, in sound, in the sheet of parts and in a complaint', async ({ page }) => {
  await page.goto('');
  const scan = async (): Promise<unknown[]> =>
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze()
    ).violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((node) => node.target.join(' ')) }));
  expect(await scan(), 'in rest').toEqual([]);
  await page.getByRole('button', { name: 'Strike all five' }).first().click();
  await expect.poll(() => rowGlow(page, 'hum')).toBeGreaterThan(0.5);
  expect(await scan(), 'in sound').toEqual([]);
  await page.getByRole('button', { name: 'Parts of this page' }).click();
  expect(await scan(), 'in the sheet').toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('#email-error')).toBeVisible();
  expect(await scan(), 'in a complaint').toEqual([]);
});

test('with reduced motion nothing turns or swings, and the sound still shows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  const tierce = page.locator('.row-tierce');
  await expect.poll(() => picture(tierce)).toMatch(/ink [1-9]/);
  await page.locator('.row-tierce [data-touch]').click();
  await expect.poll(() => rowGlow(page, 'tierce')).toBeGreaterThan(0.5);
  const ink = async (): Promise<string> => (await picture(tierce)).split(' ')[1] ?? '';
  const before = await ink();
  await page.evaluate(() => new Promise((done) => setTimeout(done, 300)));
  expect(await ink()).toBe(before);

  const disc = page.locator('.disc');
  await page.reload();
  await show(disc, 'center');
  await expect.poll(() => picture(disc)).toMatch(/ink [1-9]/);
  expect(await stands(disc)).toBe(true);
  // An untuned ring leans, a tuned one stands straight.
  const cast = await picture(disc);
  await page.goto('?cut=tuned');
  await show(disc, 'center');
  await expect.poll(() => picture(disc)).toMatch(/ink [1-9]/);
  expect(await picture(disc)).not.toBe(cast);
});

test('the lines follow the visitor from part to part', async ({ page }) => {
  await page.goto('');
  for (const part of ['rows', 'ladder', 'bell', 'rings', 'weave', 'bronze', 'ruled']) {
    const station = page.locator(`[data-station="${part}"]`);
    await show(station, part === 'rows' ? 'start' : 'center');
    await expect.poll(() => picture(station), part).toMatch(/ink [1-9]\d{2}/);
  }
});

test('without WebGL the drawings stay and the tools work', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Reflect.get(HTMLCanvasElement.prototype, 'getContext') as (
      ...args: unknown[]
    ) => unknown;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.startsWith('webgl') ? null : original.call(this, kind, ...rest);
      },
    });
  });
  const said = page.waitForEvent('console', (message) => message.text().includes('stays a drawing'));
  await page.goto('');
  await show(page.locator('[data-stage]'), 'center');
  await said;
  await expect(page.locator('.bell-drawing')).toBeVisible();
  await page.getByRole('button', { name: 'Strike it', exact: true }).click();
  await show(page.locator('.disc'), 'center');
  await expect(page.locator('[data-label="hum"]')).toHaveClass(/sounding/);
});

test('without JavaScript the page still explains itself', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, ...(baseURL && { baseURL }) });
  const page = await context.newPage();
  await page.goto('');
  await expect(page.locator('.bell-drawing')).toBeVisible();
  await expect(page.locator('.row-hum .line')).toBeVisible();
  await expect(page.locator('noscript p').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Strike all five' }).first()).toBeHidden();
  await expect(page.locator('.mass')).toContainText(/^\s*496.kg\s*$/);
  await context.close();
});

test('the page holds still while it loads', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { shift: number };
    seen.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) seen.shift += (entry as unknown as { value: number }).value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('html')).toHaveClass(/drawn/);
  await show(page.locator('[data-stage]'));
  await expect(page.locator('[data-stage] canvas')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.05);
});
