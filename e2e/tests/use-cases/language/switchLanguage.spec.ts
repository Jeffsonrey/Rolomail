import { test, expect } from '../../fixtures/pages';

// Example for the team: one folder per use case, one spec per scenario.
test.describe('Language switch', () => {
  test.beforeEach(async ({ page }) => {
    // Start every test in English, whatever the browser language is.
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('e2e-started')) {
        sessionStorage.setItem('e2e-started', 'yes');
        localStorage.setItem('rolomail.language', 'en');
      }
    });
  });

  test('switches the page from English to French and remembers it', async ({ page, shellPage }) => {
    await page.route('**/api/products', (route) => route.fulfill({ json: [] }));
    await shellPage.goto('/products');
    await shellPage.assertLanguage('en');
    await expect(shellPage.heading()).toHaveText('Catalog');

    await shellPage.switchLanguage();

    await shellPage.assertLanguage('fr');
    await expect(shellPage.heading()).toHaveText('Catalogue');
    await expect(shellPage.languageSwitch()).toHaveText('English');

    await page.reload();
    await expect(shellPage.heading()).toHaveText('Catalogue');
  });

  test('shows the not-found page for an unknown address', async ({ shellPage }) => {
    await shellPage.goto('/this-page-does-not-exist');

    await expect(shellPage.heading()).toHaveText('Page not found');
  });
});
