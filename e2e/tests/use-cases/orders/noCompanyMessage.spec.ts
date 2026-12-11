import { accounts, TestAccount } from '../../fixtures/accounts';
import { expect, startIn, test } from '../../fixtures/pages';

// ROL-26, second criterion: a Business Client without a company is told to contact an administrator
// when they open the catalog. The API is mocked; the server side is covered by OrderApiTests.

const clientWithoutCompany: TestAccount = { ...accounts.client, companyId: null, companyName: null };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products/active', (route) => route.fulfill({ json: [] }));
});

test('a client without a company sees the message instead of the catalog', async ({ page, loginPage }) => {
  await loginPage.signInAs(clientWithoutCompany);
  await loginPage.assertSignedInAs(clientWithoutCompany);
  await page.goto('/products');

  const message = page.getByTestId('no-company');
  await expect(message).toBeVisible();
  await expect(message).toContainText('No company linked to your account');
  await expect(message).toContainText('Contact an administrator');
  await expect(page.getByRole('region', { name: 'Product catalog' })).toHaveCount(0);
});

test('the message is in French too', async ({ page, loginPage }) => {
  await startIn(page, 'fr');
  await loginPage.signInAs(clientWithoutCompany);
  await expect(page).toHaveURL(clientWithoutCompany.home);
  await page.goto('/products');

  const message = page.getByTestId('no-company');
  await expect(message).toContainText('Aucune entreprise n’est liée à votre compte');
  await expect(message).toContainText('Communiquez avec un administrateur');
});

test('a client with a company sees the catalog', async ({ page, loginPage }) => {
  await loginPage.signInAs(accounts.client);
  await loginPage.assertSignedInAs(accounts.client);
  await page.goto('/products');

  await expect(page.getByRole('region', { name: 'Product catalog' })).toBeVisible();
  await expect(page.getByTestId('no-company')).toHaveCount(0);
});
