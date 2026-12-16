import AxeBuilder from '@axe-core/playwright';
import { accounts } from '../tests/fixtures/accounts';
import { expect, startIn, test } from '../tests/fixtures/pages';
import ClientHistoryPage from '../tests/page-objects/client-history.page';

test('sales opens client history from the list with real orders, French, empty and missing-client states', async ({ page, loginPage, shellPage, browserName }) => {
  await startIn(page, 'en');
  await loginPage.signInAs({ ...accounts.sales, email: `history-e2e-${browserName}@rolomail.test` }, `history-e2e-${browserName}`);
  await expect(page).toHaveURL('/sales');
  await page.goto('/clients');
  const detailResponse = page.waitForResponse(r => /\/api\/clients\/\d+$/.test(new URL(r.url()).pathname));
  await page.getByRole('row').filter({ hasText: `History Company ${browserName}` }).getByRole('link', { name: 'Open', exact: true }).click();
  const response = await detailResponse;
  expect(response.status()).toBe(200);
  const detail = await response.json();
  expect(detail.orders).toHaveLength(3);
  // No client/order route interception: Spring Boot filters and orders the actual PostgreSQL rows.
  const history = new ClientHistoryPage(page);
  const sequence = browserName === 'chromium' ? 700 : 800;
  await history.expectContactAndHistory(`history-${browserName}@example.ca`, `ORD-2026-${sequence + 2}`, `ORD-2026-${sequence + 1}`);
  await expect(history.history()).not.toContainText(browserName === 'chromium' ? 'ORD-2026-802' : 'ORD-2026-702');
  await expect(history.rows().nth(1)).toContainText('Dec 12, 2026');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const audit = await new AxeBuilder({ page }).include('.client-orders').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(audit.violations).toEqual([]);
  await page.reload();
  await expect(history.rows()).toHaveCount(3);
  await shellPage.switchLanguage();
  await shellPage.assertLanguage('fr');
  await expect(history.history().getByRole('heading')).toHaveText('Historique des commandes');
  await expect(history.rows().nth(0)).toContainText('Sans numéro');
  await expect(history.rows().nth(0)).toContainText('Brouillon');
  await expect(history.rows().nth(0)).toContainText('Non soumise');
  await expect(history.rows().nth(1)).toContainText('Soumise');
  await expect(history.rows().nth(1)).toContainText('12 déc. 2026');
  await expect(history.rows().nth(2)).toContainText('Prête');

  await page.goto('/clients');
  await page.getByRole('row').filter({ hasText: `Browser Company ${browserName}` }).locator('a[href^="/clients/"]').click();
  await expect(history.history()).toContainText('Aucune commande pour le moment.');
  await expect(history.history().locator('table')).toHaveCount(0);

  await page.goto('/clients/999999999');
  await expect(page.getByRole('alert')).toHaveText('Ce client est introuvable.');
  const errorPanel = page.getByRole('region', { name: 'Ce client est introuvable.' });
  await expect(errorPanel.getByRole('heading', { name: 'Ce client est introuvable.', level: 2 })).toBeVisible();
  await expect(page.locator('form, .client-orders, .company-people')).toHaveCount(0);
  const errorAudit = await new AxeBuilder({ page }).include('.panel[aria-labelledby="client-load-error"]').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(errorAudit.violations).toEqual([]);
  await errorPanel.getByRole('link').click();
  await expect(page).toHaveURL('/clients');
});
