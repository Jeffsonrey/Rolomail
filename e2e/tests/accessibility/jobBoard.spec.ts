import AxeBuilder from '@axe-core/playwright';
import { accounts } from '../fixtures/accounts';
import { test, expect, startIn } from '../fixtures/pages';
import { embroideryJobs } from './audited-pages';

for (const lang of ['en', 'fr'] as const) {
  test(`job board accessibility in ${lang}`, async ({ page, loginPage, browserName }) => {
    await startIn(page, lang);
    let empty = false;
    const jobs = Array.from({ length: 7 }, (_, i) => ({ ...embroideryJobs[0], id: 1042 + i }));
    await page.route('**/api/embroidery/jobs', route =>
      route.fulfill({ json: empty ? [] : jobs }));
    const cap = lang === 'fr';
    const id = cap ? 1044 : 1042;
    const item = cap
      ? { category: 'ACCESSORIES', product: 'Baseball cap', colour: 'Black', size: 'One size', place: 'BIG_FRONT' }
      : { category: 'TOPS', colour: 'Navy' };
    if (cap) Object.assign(jobs[2], item);
    await page.route(`**/api/embroidery/jobs/${id}`, route => route.fulfill({
      json: { job: { ...jobs[0], ...item, id, orderId: 12, orderStatus: 'APPROVED' }, history: [] },
    }));
    await loginPage.signInAs(accounts.embroidery);
    await expect(page).toHaveURL(accounts.embroidery.home, { timeout: 20000 });
    await page.goto('/embroidery/jobs');
    const filter = page.getByRole('combobox');
    await expect(filter).toHaveAccessibleName(lang === 'en' ? 'Filter by status' : 'Filtrer par statut');
    await expect(page.getByRole('article').first().getByRole('img')).toHaveAccessibleName(
      lang === 'en' ? 'Logo preview for ABC Construction on Polo' : 'Aperçu du logo de ABC Construction sur Polo',
    );

    async function scan() {
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect.soft(result.violations.map(v => [v.id, v.nodes.map(n => n.failureSummary)])).toEqual([]);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }

    await scan();
    if (browserName === 'chromium') {
      const menu = page.getByTestId('signed-in-person');
      for (const control of [
        page.locator('.brand'), page.locator('nav a[href="/embroidery"]'),
        page.locator('nav a[href="/embroidery/jobs"]'), page.locator('button[lang=en]'),
        page.locator('button[lang=fr]'), menu, filter,
      ]) {
        await page.keyboard.press('Tab');
        await expect(control).toBeFocused();
        await expect(control).toHaveCSS('outline-style', 'solid');
        await expect(control).toBeInViewport();
      }
      await page.keyboard.press('End');
      await expect(filter).toHaveValue('COMPLETED');
      await expect(page.getByRole('status')).toContainText('0');
      await scan();
      await page.keyboard.press('Home');
      await expect(page.getByRole('article')).toHaveCount(2);
      await page.keyboard.press('Tab');
      const cards = page.getByRole('article').getByRole('link');
      await expect(cards.first()).toBeFocused();
      await expect(cards.first()).toHaveAccessibleName(/ABC Construction.*EMB-1042/);
      await page.keyboard.press('Tab');
      await expect(cards.last()).toBeFocused();
      await page.keyboard.press('Tab');
      const more = page.getByRole('button', { name: lang === 'en' ? 'Show 5 more' : 'Afficher 5 de plus' });
      await expect(more).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('article')).toHaveCount(7);
      await page.keyboard.press('Space');
      await expect(page.getByRole('article')).toHaveCount(2);
      await page.keyboard.press('Shift+Tab');
      await expect(cards.last()).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(cards.first()).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(filter).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(menu).toBeFocused();
    }

    if (browserName === 'webkit') await page.setViewportSize({ width: 320, height: 640 });
    if (cap) await page.getByRole('button', { name: 'Afficher 5 de plus' }).click();
    const card = page.getByRole('link', { name: new RegExp('EMB-' + id) });
    await card.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`/embroidery/jobs/${id}`);
    if (cap) {
      await expect(page.locator('.diagram .cap')).toBeVisible();
      await expect(page.locator('.fields')).toContainText('Black');
    }
    const change = page.getByRole('button', { name: lang === 'en' ? 'Change status' : 'Changer le statut' });
    await expect(change).toBeVisible();
    await scan();
    if (browserName === 'chromium') {
      await change.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAccessibleDescription(new RegExp(`EMB-${id}.*ABC Construction`));
      await expect(dialog.getByRole('combobox')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      for (const field of [dialog.getByRole('textbox'), dialog.getByRole('button').first(),
        dialog.getByRole('button').last()]) {
        await page.keyboard.press('Tab');
        await expect(field).toBeFocused();
        await expect(field).toHaveCSS('outline-style', 'solid');
        await expect(field).toBeInViewport();
      }
      await page.keyboard.press('Shift+Tab');
      await expect(dialog.getByRole('button').first()).toBeFocused();
      await scan();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(change).toBeFocused();
    } else {
      await change.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await scan();
      expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await dialog.getByRole('button').first().click();
    }
    await page.route('**/api/embroidery/jobs/9999', route => route.fulfill({ status: 404 }));
    await page.goto('/embroidery/jobs/9999');
    await expect(page.getByRole('heading', {
      name: lang === 'en' ? 'Job not found' : 'Travail introuvable',
    })).toBeVisible();
    await scan();
    empty = true;
    const back = page.locator('.missing').getByRole('link');
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/embroidery\/jobs$/);
    await expect(page.getByRole('heading', {
      name: lang === 'en' ? 'No embroidery job' : 'Aucun travail de broderie',
    })).toBeVisible();
    await scan();
  });
}
