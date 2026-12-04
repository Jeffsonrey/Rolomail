import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';

// RM-ACC-01, criterion 2: a deactivated account sees the message in EN and FR and gets no access.
test.describe('Deactivated account', () => {
  test('is refused with the English message and stays out', async ({ page, loginPage }) => {
    await startIn(page, 'en');

    await loginPage.signInAs(accounts.deactivated);

    await expect(page).toHaveURL('/login');
    await expect(loginPage.problemBanner()).toContainText('Account deactivated');
    await expect(loginPage.problemBanner()).toContainText('This account cannot sign in. Contact an administrator.');
    await expect(loginPage.signedInPerson()).toHaveCount(0);

    await page.goto(accounts.deactivated.home);
    await expect(page).toHaveURL('/login');
  });

  test('is refused with the French message', async ({ page, loginPage }) => {
    await startIn(page, 'fr');

    await loginPage.signInAs(accounts.deactivated);

    await expect(loginPage.problemBanner()).toContainText('Compte désactivé');
    await expect(loginPage.problemBanner()).toContainText(
      'Ce compte ne peut pas se connecter. Contactez un administrateur.',
    );
  });
});
