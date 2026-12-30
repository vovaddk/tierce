import { expect, type Locator, type Page, test as base } from '@playwright/test';

/** Every test fails on a console error, an uncaught exception or a request to another host. */
export const test = base.extend<{ watched: undefined }>({
  watched: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('request', (request) => {
        const { protocol, hostname } = new URL(request.url());
        if (protocol.startsWith('http') && hostname !== '127.0.0.1')
          problems.push(`Request to ${request.url()}`);
      });
      await use(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const HIGHEST_FIRST = ['nominal', 'quint', 'tierce', 'prime', 'hum'] as const;
export type Partial = (typeof HIGHEST_FIRST)[number];

export async function show(target: Locator, block: ScrollLogicalPosition = 'start'): Promise<void> {
  await target.evaluate((element, where) => {
    element.scrollIntoView({ block: where, behavior: 'instant' });
  }, block);
}

/** How orange the row of a partial is on the first screen, 0 to 1. Read from the canvas itself. */
export function rowGlow(page: Page, partial: Partial): Promise<number> {
  return page.evaluate((i) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-lines]');
    const rows = document.querySelector('[data-station="rows"]')?.getBoundingClientRect();
    if (!canvas || !rows) return -1;
    const ratio = canvas.width / canvas.clientWidth;
    // The upper right corner of a row: no line and no word is ever there.
    const y = rows.top + (rows.height * i) / 5 + 2;
    const pixel = canvas
      .getContext('2d')
      ?.getImageData(Math.round((canvas.clientWidth - 3) * ratio), Math.round(y * ratio), 1, 1).data;
    return (pixel?.[3] ?? 0) / 255;
  }, HIGHEST_FIRST.indexOf(partial));
}

/** What the canvas shows in a part of an element, as text that changes when the picture does. */
export function picture(target: Locator, part = { x: 0, y: 0, width: 1, height: 1 }): Promise<string> {
  return target.evaluate((element, { x, y, width, height }) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-lines]');
    if (!canvas) return '';
    const box = element.getBoundingClientRect();
    const ratio = canvas.width / canvas.clientWidth;
    const { data } = canvas
      .getContext('2d')
      ?.getImageData(
        Math.round((box.left + box.width * x) * ratio),
        Math.round((box.top + box.height * y) * ratio),
        Math.max(1, Math.round(box.width * width * ratio)),
        Math.max(1, Math.round(box.height * height * ratio)),
      ) ?? { data: [] };
    let hash = 7;
    let ink = 0;
    let hot = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [red = 0, green = 0, , alpha = 0] = data.slice(i, i + 4);
      if (alpha > 128 && red < 90) ink++;
      if (alpha > 128 && red > 200 && green < 190) hot++;
      hash = (Math.imul(hash, 31) + red + alpha) | 0;
    }
    return `ink ${ink} hot ${hot} hash ${hash}`;
  }, part);
}

/** True when two pictures, a fifth of a second apart, are the same. */
export async function stands(target: Locator, part?: Parameters<typeof picture>[1]): Promise<boolean> {
  const before = await picture(target, part);
  await target.evaluate(() => new Promise((done) => setTimeout(done, 200)));
  return (await picture(target, part)) === before;
}
