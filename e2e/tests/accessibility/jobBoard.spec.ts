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
    await loginPage.signInAs(accounts.embroidery);
    await expect(page).toHaveURL(accounts.embroidery.home);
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
      const more = page.getByRole('button', { name: lang === 'en' ? 'Show 5 more' : 'Afficher 5 de plus' });
      await expect(more).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('article')).toHaveCount(7);
      await page.keyboard.press('Space');
      await expect(page.getByRole('article')).toHaveCount(2);
      await page.keyboard.press('Shift+Tab');
      await expect(filter).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(menu).toBeFocused();
    }

    empty = true;
    await page.reload();
    await expect(page.getByRole('heading', {
      name: lang === 'en' ? 'No embroidery job' : 'Aucun travail de broderie',
    })).toBeVisible();
    await scan();
  });
}
