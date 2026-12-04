import { test, expect, startIn } from '../../fixtures/pages';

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

  test('shows the not-found page for an unknown address', async ({ shellPage }) => {
    await shellPage.goto('/this-page-does-not-exist');

    await expect(shellPage.heading()).toHaveText('Page not found');
  });
});
