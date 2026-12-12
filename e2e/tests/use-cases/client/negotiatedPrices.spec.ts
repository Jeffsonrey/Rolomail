import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';

test('ROL-76: edit, validate, cancel and reopen negotiated prices in English and French', async ({ page, loginPage }, testInfo) => {
  await startIn(page, 'en');
  const client = {
    id: 8, companyName: 'ABC Construction', contactName: 'Julie Tremblay', email: 'julie@example.ca',
    phoneNumber: '4505550134', street: '2500 boulevard Losch', city: 'Saint-Hubert', province: 'QC',
    postalCode: 'J3Y 5T6', description: null, approvedCredit: 25000, priceLevel: 'NEGOTIATED',
    latitude: 45.5, longitude: -73.5, geocodingWarning: false,
  };
  let prices = [{ productId: 1, amount: 21.5 }, { productId: 2, amount: 37 }];
  let writes = 0;
  await page.route('**/api/clients/8', route => route.fulfill({ json: client }));
  await page.route('**/api/clients/8/users', route => route.fulfill({ json: [] }));
  await page.route('**/api/products', route => route.fulfill({ json: [
    { id: 1, name: 'Polo shirt', basePrice: 24, active: true },
    { id: 2, name: 'Work pants', basePrice: 42, active: false },
  ] }));
  await page.route('**/api/clients/8/negotiated-prices', async route => {
    if (route.request().method() === 'PUT') {
      prices = route.request().postDataJSON().prices;
      writes++;
      await route.fulfill({ status: 204 });
    } else {
      await route.fulfill({ json: prices });
    }
  });
  await loginPage.signInAs(accounts.sales);
  await loginPage.assertSignedInAs(accounts.sales);
  await page.goto('/clients/8');
  await page.getByRole('button', { name: 'Edit negotiated prices' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName('Negotiated prices for ABC Construction');
  await expect(dialog.getByLabel('Polo shirt')).toHaveValue('21.5');
  await page.screenshot({ path: testInfo.outputPath('negotiated-prices.png'), fullPage: true });
  await dialog.getByLabel('Polo shirt').fill('-1');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Price cannot be below 0.');
  expect(writes).toBe(0);
  await dialog.getByLabel('Polo shirt').fill('20,75');
  await dialog.getByLabel('Work pants').fill('0');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText('Negotiated prices saved.', { exact: true })).toBeVisible();
  expect(prices).toEqual([{ productId: 1, amount: 20.75 }, { productId: 2, amount: 0 }]);

  await page.reload();
  await page.getByRole('button', { name: 'Edit negotiated prices' }).click();
  await expect(dialog.getByLabel('Polo shirt')).toHaveValue('20.75');
  await expect(dialog.getByLabel('Work pants')).toHaveValue('0');
  await dialog.getByLabel('Polo shirt').fill('1');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Edit negotiated prices' }).click();
  await expect(dialog.getByLabel('Polo shirt')).toHaveValue('20.75');
  await dialog.getByLabel('Polo shirt').fill('');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(prices).toEqual([{ productId: 2, amount: 0 }]);
  await page.getByRole('button', { name: 'FR', exact: true }).click();
  await page.getByRole('button', { name: 'Modifier les prix négociés' }).click();
  await expect(dialog).toHaveAccessibleName('Prix négociés pour ABC Construction');
  await dialog.getByLabel('Polo shirt').fill('-1');
  await dialog.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Le prix ne peut pas être inférieur à 0.');
});
