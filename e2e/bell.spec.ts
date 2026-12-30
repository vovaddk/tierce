import { expect, picture, show, test } from './helpers.ts';

test('the note changes size, weight, specification and address', async ({ page }) => {
  await page.goto('');
  const note = page.getByRole('slider', { name: 'Strike note' });
  await note.focus();
  await page.keyboard.press('End');
  await expect(page.locator('.note [data-out="note"]')).toHaveText('C6');
  await expect(page.locator('.mass')).toContainText(/^\s*37.kg\s*$/);
  await expect(page.locator('.figures')).toContainText('1047 Hz');
  await expect(page).toHaveURL(/note=84/);
  await expect(note).toHaveAttribute('aria-valuetext', /^C 6, 39\.6 cm across, 37 kg$/);
  await expect(page.locator('[data-spoken]')).toContainText('C 6');
});

test('a shared address brings the same bell back', async ({ page }) => {
  await page.goto('?note=65&wall=heavy&casting=6&text=ST+JOHN&method=bob');
  await expect(page.locator('.figures')).toContainText('F4, 349.2 Hz');
  await expect(page.getByRole('radio', { name: /^heavy/ })).toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Your words on it' })).toHaveValue('ST JOHN');
  await expect(page.locator('[data-out="verdict"]')).toContainText('came out flat');
  await expect(page.locator('[data-out="course-note"]')).toContainText('Plain Bob: 40 changes');
});

test('a broken address falls back to the ordinary bell', async ({ page }) => {
  await page.goto('?note=abc&wall=glass&casting=-1&cut=!!&method=x');
  await expect(page.locator('.figures')).toContainText('A4, 440.0 Hz');
  await expect(page.getByRole('radio', { name: /^medium/ })).toBeChecked();
});

test('the cutter tunes the bell from the keyboard, and metal does not come back', async ({ page }) => {
  await page.goto('');
  const cutter = page.getByRole('slider', { name: /^Cutter/ });
  await cutter.focus();
  await expect(cutter).toBeFocused();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-label="quint"]')).toContainText('still');
  await expect(page.locator('[data-label="nominal"]')).toContainText('+');
  await page.keyboard.press('End');
  await expect(page.locator('[data-out="verdict"]')).toContainText('All five stand still');
  await expect(page).toHaveURL(/cut=tuned/);
  await page.keyboard.press('Home');
  await expect(page.locator('[data-out="verdict"]')).toContainText('All five stand still');
  await expect(cutter).toHaveAttribute('aria-valuetext', /in tune/);

  await page.getByRole('radio', { name: 'too deep' }).check();
  await cutter.focus();
  await page.keyboard.press('End');
  await expect(page.locator('[data-out="verdict"]')).toContainText('cut too deep');
  await page.getByRole('button', { name: 'Undo all cuts' }).click();
  await expect(page.locator('[data-out="verdict"]')).toContainText('came out sharp');
});

test('the cutter follows the pointer', async ({ page }) => {
  await page.goto('');
  const cutter = page.locator('[data-cutter]');
  await show(cutter, 'center');
  const box = await cutter.boundingBox();
  if (!box) throw new Error('The cutter is not on the page');
  await page.mouse.move(box.x + box.width / 2, box.y + 22);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('[data-label="quint"]')).toContainText('still');
  await expect(page.locator('[data-label="tierce"]')).toContainText('+');
  await expect(page).toHaveURL(/cut=/);
});

test('another casting can fail, and the page says so', async ({ page }) => {
  await page.goto('?casting=5');
  await page.getByRole('button', { name: 'Cast another' }).click();
  await expect(page).toHaveURL(/casting=6/);
  await expect(page.locator('[data-out="verdict"]')).toContainText('The prime of this casting came out flat');
});

test('a course is rung, followed on the page and stopped', async ({ page }) => {
  await page.goto('');
  const figures = page.locator('[data-row]');
  await expect(figures).toHaveText(/1\s*2\s*3\s*4\s*5/);
  await page.getByLabel('Pace').focus();
  await page.keyboard.press('End');
  await page.getByRole('button', { name: 'Ring the course' }).click();
  await expect(page.getByRole('button', { name: 'Stop ringing' })).toBeVisible();
  await expect(figures.locator('.now')).toHaveCount(1);
  await expect(figures).not.toHaveText(/1\s*2\s*3\s*4\s*5/);
  const weave = page.locator('.weave');
  await show(weave, 'center');
  await expect.poll(() => picture(weave)).not.toMatch(/hot 0 /);
  // Left alone it comes round and ends by itself.
  await expect(page.getByRole('button', { name: 'Ring the course' })).toBeVisible({ timeout: 40_000 });
  await expect(figures.locator('.now')).toHaveCount(0);
  await expect(figures).toHaveText(/1\s*2\s*3\s*4\s*5/);
});

test('another method stops the ringing and draws other paths', async ({ page }) => {
  await page.goto('');
  const weave = page.locator('.weave');
  await show(weave, 'center');
  await expect.poll(() => picture(weave)).toMatch(/ink [1-9]/);
  const hunt = await picture(weave);
  await page.getByRole('button', { name: 'Ring the course' }).click();
  await page.getByRole('radio', { name: 'Plain Bob' }).check();
  await expect(page.getByRole('button', { name: 'Ring the course' })).toBeVisible();
  await expect(page.locator('[data-out="course-note"]')).toContainText('40 changes');
  await expect(page).toHaveURL(/method=bob/);
  await show(weave, 'center');
  await expect.poll(() => picture(weave)).not.toBe(hunt);
});

test('words are cleaned, cast and kept in the address, and the bell turns', async ({ page }) => {
  await page.goto('');
  const words = page.getByRole('textbox', { name: 'Your words on it' });
  await words.fill('ring <b>out</b>');
  await expect(words).toHaveValue('RING BOUTB');
  await expect(page).toHaveURL(/text=RING/);
  await expect(page.locator('.bell-drawing .words')).toHaveText('RING BOUTB');

  const stage = page.locator('[data-stage]');
  await show(stage);
  await expect(stage.locator('canvas')).toBeVisible();
  const box = await stage.boundingBox();
  if (!box) throw new Error('The bell is not on the page');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => page.getByLabel('Turn it').inputValue()).not.toBe('0');
});
