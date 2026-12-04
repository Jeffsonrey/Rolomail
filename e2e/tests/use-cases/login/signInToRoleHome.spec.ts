import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';

// RM-ACC-01, criterion 1: a valid account lands on the home page of its role.
test.describe('Sign in', () => {
  test.beforeEach(async ({ page }) => {
    await startIn(page, 'en');
  });

  for (const account of [accounts.client, accounts.sales, accounts.embroidery, accounts.admin]) {
    test(`takes the ${account.roleLabel} to their home`, async ({ loginPage }) => {
      await loginPage.signInAs(account);

      await loginPage.assertSignedInAs(account);
    });
  }

  test('stays signed in after a reload and opens the home at "/"', async ({ page, loginPage }) => {
    await loginPage.signInAs(accounts.sales);
    await loginPage.assertSignedInAs(accounts.sales);

    await page.goto('/');

    await loginPage.assertSignedInAs(accounts.sales);
  });

  test('shows the Figma login page with a link to request an account', async ({ page, loginPage }) => {
    await loginPage.goto();

    await expect(loginPage.heading()).toHaveText('Sign in');
    await expect(page.getByText('From request to pickup, in one place.')).toBeVisible();
    await loginPage.requestAccountLink().click();
    await expect(loginPage.heading()).toHaveText('Request an account');
  });
});
