import { test, expect, startIn } from '../../fixtures/pages';
import { accounts } from '../../fixtures/accounts';

// Example for the team: one folder per use case, one spec per scenario.
test.describe('Language switch', () => {
  test.beforeEach(async ({ page }) => {
    await startIn(page, 'en');
  });

  test('switches the page from English to French and remembers it', async ({ page, shellPage }) => {
    await shellPage.goto('/login');
    await shellPage.assertLanguage('en');
    await expect(shellPage.heading()).toHaveText('Sign in');

    await shellPage.switchLanguage();

    await shellPage.assertLanguage('fr');
    await expect(shellPage.heading()).toHaveText('Se connecter');

    await page.reload();
    await expect(shellPage.heading()).toHaveText('Se connecter');
  });

  test('opens in the saved account language after sign-in', async ({ loginPage, shellPage }) => {
    const frenchSales = { ...accounts.sales, preferredLanguage: 'FR' as const };

    await loginPage.signInAs(frenchSales);

    await shellPage.assertLanguage('fr');
    await expect(loginPage.roleHome()).toBeVisible();
    await expect(shellPage.heading()).toHaveText('Bienvenue, Marc');
    await expect(loginPage.signedInPerson()).toContainText(frenchSales.name);
  });

  test('shows the not-found page for an unknown address', async ({ shellPage }) => {
    await shellPage.goto('/this-page-does-not-exist');

    await expect(shellPage.heading()).toHaveText('Page not found');
  });
});
