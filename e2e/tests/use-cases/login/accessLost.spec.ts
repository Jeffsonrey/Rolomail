import { accounts } from '../../fixtures/accounts';
import { fakeAuth0 } from '../../fixtures/fake-auth0';
import { expect, startIn, test } from '../../fixtures/pages';

// RM-ACC-14 (ROL-86): a clear message when access is lost. The API is answered here; the backend already sends
// ACCOUNT_DEACTIVATED (AccountApiTests).

test.describe('Access lost', () => {
  // Criterion 1: the server does not answer after the Auth0 sign-in.
  test('asks to try again later when the server does not answer after signing in', async ({ page, loginPage }) => {
    await startIn(page, 'en');
    await fakeAuth0(page, accounts.sales);
    // Registered after the fake Auth0, so it answers /api/me instead: the server cannot be reached.
    await page.route('**/api/me', (route) => route.fulfill({ status: 504, body: '' }));

    await loginPage.goto();
    await loginPage.signInButton().click();

    await expect(page).toHaveURL('/login');
    await expect(loginPage.problemBanner()).toContainText('RoloMail is not answering');
    await expect(loginPage.problemBanner()).toContainText('Please try again in a few minutes.');
    await expect(loginPage.signedInPerson()).toHaveCount(0);
  });

  test('says it in French too', async ({ page, loginPage }) => {
    await startIn(page, 'fr');
    await fakeAuth0(page, accounts.sales);
    await page.route('**/api/me', (route) => route.abort('connectionrefused'));

    await loginPage.goto();
    await loginPage.signInButton().click();

    await expect(page).toHaveURL('/login');
    await expect(loginPage.problemBanner()).toContainText('RoloMail ne répond pas');
    await expect(loginPage.problemBanner()).toContainText('Veuillez réessayer dans quelques minutes.');
  });

  // Criterion 2: deactivated while working; the next action signs the person out with the message.
  test('signs out with the deactivated message when the account is deactivated while working', async ({ page, loginPage }) => {
    await startIn(page, 'en');
    await loginPage.signInAs(accounts.sales);
    await loginPage.assertSignedInAs(accounts.sales);

    // An administrator deactivates the account: from now on every API call answers ACCOUNT_DEACTIVATED.
    await page.route(/\/api\/clients(\?.*)?$/, (route) => route.fulfill({ status: 403, json: { code: 'ACCOUNT_DEACTIVATED' } }));
    await page.getByRole('link', { name: 'Clients' }).first().click();

    await expect(page).toHaveURL('/login');
    await expect(loginPage.problemBanner()).toContainText('Account deactivated');
    await expect(loginPage.problemBanner()).toContainText('This account cannot sign in. Contact an administrator.');
    await expect(loginPage.signedInPerson()).toHaveCount(0);
  });
});
