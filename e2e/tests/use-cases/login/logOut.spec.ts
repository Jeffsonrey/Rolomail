import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';

// RM-ACC-02 Log out: nobody else can use my session on a shared store computer.
test.describe('Log out', () => {
  test.beforeEach(async ({ page }) => {
    await startIn(page, 'en');
  });

  test('ends the session from the user menu, and a protected page then asks to log in again', async ({
    page,
    loginPage,
    shellPage,
  }) => {
    await loginPage.signInAs(accounts.sales);
    await loginPage.assertSignedInAs(accounts.sales);
    expect(await shellPage.storedAuth0Keys()).not.toEqual([]);

    // Criterion 1: Log out in the user menu ends the session and shows the login page.
    await shellPage.logOut();

    await expect(page).toHaveURL('/login');
    await expect(loginPage.heading()).toHaveText('Sign in');
    await expect(loginPage.signedInPerson()).toHaveCount(0);
    await expect(loginPage.problemBanner()).toHaveCount(0);
    expect(await shellPage.storedAuth0Keys()).toEqual([]);

    // Criterion 2: a protected page asks to log in again.
    await page.goto(accounts.sales.home);

    await expect(page).toHaveURL('/login');
    await expect(loginPage.heading()).toHaveText('Sign in');
    await expect(loginPage.signedInPerson()).toHaveCount(0);
  });

  test('works with the keyboard: Enter opens the menu on "Log out", Tab closes it', async ({ page, loginPage, shellPage, isMobile }) => {
    test.skip(isMobile, 'A phone has no Tab key.');
    await loginPage.signInAs(accounts.sales);
    await loginPage.assertSignedInAs(accounts.sales);

    await shellPage.userMenuButton().focus();
    await page.keyboard.press('Enter');
    await expect(shellPage.logOutItem()).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(shellPage.logOutItem()).toHaveCount(0);
    await expect(shellPage.userMenuButton()).toHaveAttribute('aria-expanded', 'false');

    await shellPage.userMenuButton().focus();
    await page.keyboard.press('Enter');
    await expect(shellPage.logOutItem()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/login');
  });
});
