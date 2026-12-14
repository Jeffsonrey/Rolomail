import { accounts } from '../../fixtures/accounts';
import { expect, startIn, test } from '../../fixtures/pages';

// The browser exercises the real form and language switch; CompanyContactApiTests verifies server isolation.
test('a business client updates own company contact information and sees it again in French', async ({ page, loginPage, shellPage }, testInfo) => {
  await startIn(page, 'en');
  let company = {
    id: 1, companyName: 'ABC Construction', contactName: 'Julie Tremblay', email: 'company@example.ca',
    phoneNumber: '450-555-0100', street: '100 Main Street', city: 'Longueuil', province: 'QC', postalCode: 'J4K 2V1',
    priceLevel: 'NEGOTIATED', approvedCredit: 500, latitude: 45.5, longitude: -73.5, geocodingWarning: false,
  };
  await page.route('**/api/clients/me/contact', async (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      expect(Object.keys(body).sort()).toEqual(['contactName', 'email', 'phoneNumber', 'street', 'city', 'province', 'postalCode'].sort());
      company = { ...company, ...body, postalCode: 'J4K 2V1', latitude: 45.6, longitude: -73.6 };
    }
    await route.fulfill({ json: company });
  });
  await loginPage.signInAs(accounts.client);
  await page.getByRole('link', { name: 'Company information', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Company information' })).toBeVisible();
  await expect(page.getByLabel('Contact name', { exact: true })).toHaveValue('Julie Tremblay');
  await expect(page.locator('#approvedCredit, #priceLevel')).toHaveCount(0);
  await page.getByLabel('Contact name', { exact: true }).fill('Julie Roy');
  await page.getByLabel('Email', { exact: true }).fill('updated@example.ca');
  await page.getByLabel('Phone', { exact: true }).fill('450-555-0200');
  await page.getByLabel('Street', { exact: true }).fill('300 Main Street, Unit 4');
  await page.getByRole('button', { name: 'Save company information' }).click();
  await expect(page.getByRole('status')).toHaveText('Company information saved successfully.');
  await page.screenshot({ path: testInfo.outputPath('company-information-en.png'), fullPage: true });
  await page.reload();
  await expect(page.getByLabel('Street', { exact: true })).toHaveValue('300 Main Street, Unit 4');
  await shellPage.switchLanguage();
  await shellPage.assertLanguage('fr');
  await expect(page.getByRole('heading', { name: 'Renseignements de l’entreprise' })).toBeVisible();
  await expect(page.locator('#email')).toHaveValue('updated@example.ca');
  await page.screenshot({ path: testInfo.outputPath('company-information-fr.png'), fullPage: true });
});
