import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { test, expect, startIn } from '../fixtures/pages';
import { auditedPages, fakeApi } from './audited-pages';

/**
 * Accessibility audit (ROL-95): runs axe-core (WCAG 2.1 A and AA rules) on each page in audited-pages.ts.
 * Report only for now: a violation does not fail the test. The CI turns a11y-results/ into the run summary.
 * One browser is enough: the page markup is the same on desktop and mobile.
 */
test.describe('Accessibility audit', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'The audit runs once, in desktop Chrome.');

  for (const audited of auditedPages) {
    test(`${audited.name} (${audited.path})`, async ({ page, loginPage }, testInfo) => {
      await startIn(page, 'en');
      const unanswered = await fakeApi(page);
      if (audited.account) {
        await loginPage.signInAs(audited.account);
        await expect(page).toHaveURL(audited.account.home);
      }

      await page.goto(audited.path);
      await expect(page).toHaveURL(audited.path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const result = {
        name: audited.name,
        path: audited.path,
        passes: results.passes.length,
        violations: results.violations.map((v) => ({
          id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, nodes: v.nodes.length,
        })),
      };
      mkdirSync('a11y-results', { recursive: true });
      writeFileSync(`a11y-results/${audited.path.replaceAll('/', '_')}.json`, JSON.stringify(result, null, 2));
      await testInfo.attach('axe-results', { body: JSON.stringify(results.violations, null, 2), contentType: 'application/json' });

      expect(unanswered, 'API calls with no sample answer in audited-pages.ts').toEqual([]);
      expect(results.passes.length).toBeGreaterThan(0);
    });
  }
});
