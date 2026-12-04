import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';

test.describe('Page access', () => {
  test.beforeEach(async ({ page }) => {
    await startIn(page, 'en');
  });

  // RM-ACC-01, criterion 4: signed out, only the login page, the account request page and the language switch.
  for (const address of ['/', '/sales', '/admin', '/products', '/products/new']) {
    test(`sends a signed-out person from ${address} to the login page`, async ({ page, loginPage, shellPage }) => {
      await page.goto(address);

      await expect(page).toHaveURL('/login');
      await expect(loginPage.heading()).toHaveText('Sign in');
      await expect(shellPage.languageSwitch()).toBeVisible();
    });
  }

  // RM-ACC-01, criterion 3: the page of another role answers 403.
  test('shows 403 when a business client opens the administrator home', async ({ page, loginPage }) => {
    await loginPage.signInAs(accounts.client);
    await loginPage.assertSignedInAs(accounts.client);

    await page.goto('/admin');

    await expect(loginPage.heading()).toHaveText('Access denied');
    await expect(page.getByText('403')).toBeVisible();
  });

  test('shows 403 when an embroidery employee opens the product catalog', async ({ page, loginPage }) => {
    await loginPage.signInAs(accounts.embroidery);
    await loginPage.assertSignedInAs(accounts.embroidery);

    await page.goto('/products');

    await expect(loginPage.heading()).toHaveText('Access denied');
  });
});
