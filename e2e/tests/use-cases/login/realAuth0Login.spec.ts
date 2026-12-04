import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';

/**
 * The real Auth0 dev tenant and the real backend (docker compose up), with no fake.
 * Runs only when the password is in your own terminal, never in CI and never in the repository:
 *   E2E_REAL_PASSWORD='...' npx playwright test realAuth0Login --project="Desktop Chrome"
 * The password is the one of sales@rolomail.test, kept in the password manager.
 */
const password = process.env.E2E_REAL_PASSWORD;

test.describe('Real Auth0 sign-in', () => {
  test.skip(!password, 'Set E2E_REAL_PASSWORD to sign in with the real Auth0 tenant.');

  test.beforeEach(async ({ page }) => {
    await startIn(page, 'en');
  });

  test('takes the sales representative to their home', async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.signInButton().click();

    await page.getByLabel(/email/i).fill(accounts.sales.email);
    await page.getByLabel(/password/i).first().fill(password!);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await loginPage.assertSignedInAs(accounts.sales);
  });

  test('shows the Auth0 wrong password message', async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.signInButton().click();

    await page.getByLabel(/email/i).fill(accounts.sales.email);
    await page.getByLabel(/password/i).first().fill(`${password}-wrong`);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(page.getByText('Wrong password')).toBeVisible();
  });
});
