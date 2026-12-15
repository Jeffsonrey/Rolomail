import { accounts } from '../tests/fixtures/accounts';
import { expect, startIn, test } from '../tests/fixtures/pages';

test('company contact saves to PostgreSQL, reloads normalized values, and switches to French', async ({ page, loginPage, shellPage, browserName }) => {
  await startIn(page, 'en');
  const email = `company-e2e-${browserName}@rolomail.test`;
  await loginPage.signInAs({ ...accounts.client, email, companyName: `Browser Company ${browserName}` }, `company-e2e-${browserName}`);
  await page.getByRole('link', { name: 'Company information', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Company information' })).toBeVisible();
  await expect(page.locator('#email')).toHaveValue(email);
  await expect(page.locator('#approvedCredit, #priceLevel')).toHaveCount(0);
  await page.locator('#contactName').fill('Julie Roy');
  await page.locator('#phoneNumber').fill('450-555-0200');
  await page.locator('#street').fill('300 Main Street, Unit 4');
  await page.locator('#postalCode').fill('j4k2v1');
  // No route interception: both contact endpoints reach Spring Boot and the disposable database.
  const response = page.waitForResponse(r => r.url().endsWith('/api/clients/me/contact') && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Save company information' }).click();
  const saved = await response;
  expect(saved.status()).toBe(200);
  const body = await saved.json();
  expect(body).not.toHaveProperty('description');
  expect(body).not.toHaveProperty('approvedCredit');
  expect(body).not.toHaveProperty('priceLevel');
  await expect(page.getByRole('status')).toHaveText('Company information saved successfully.');
  await expect(page.locator('#postalCode')).toHaveValue('J4K 2V1');
  await page.reload();
  await expect(page.locator('#postalCode')).toHaveValue('J4K 2V1');
  await expect(page.locator('#street')).toHaveValue('300 Main Street, Unit 4');
  await expect(page.locator('#contactName')).toHaveValue('Julie Roy');
  await shellPage.switchLanguage();
  await shellPage.assertLanguage('fr');
  await expect(page.getByRole('heading', { name: 'Renseignements de l’entreprise' })).toBeVisible();
  await expect(page.locator('#phoneNumber')).toHaveValue('450-555-0200');
});
