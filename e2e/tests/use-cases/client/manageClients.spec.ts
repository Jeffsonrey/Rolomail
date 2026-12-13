import type { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { test, expect } from '../../fixtures/pages';

type TestClient = Record<string, unknown> & {
  id: number;
  companyName: string;
  contactName: string;
  email: string;
  phoneNumber: string;
  street: string;
  city: string;
  province: string;
  postalCode: string;
  description: string | null;
  priceLevel: 'STANDARD' | 'NEGOTIATED';
  approvedCredit: number | null;
  latitude: number;
  longitude: number;
  geocodingWarning: boolean;
};

async function mockClientApi(page: Page): Promise<void> {
  const clients: TestClient[] = [];
  let nextId = 1;
  await page.route(/\/api\/clients(?:[/?]|$)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET' && url.pathname.endsWith('/users')) {
      await route.fulfill({ json: [] });
      return;
    }
    if (request.method() === 'GET' && url.pathname.endsWith('/negotiated-prices')) {
      await route.fulfill({ json: [] });
      return;
    }
    if (request.method() === 'GET' && url.pathname === '/api/clients') {
      const search = (url.searchParams.get('search') ?? '').toLowerCase();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(clients.filter((client) => client.companyName.toLowerCase().includes(search))),
      });
      return;
    }
    if (request.method() === 'GET') {
      const id = Number(url.pathname.split('/').at(-1));
      const client = clients.find((item) => item.id === id);
      await route.fulfill({ status: client ? 200 : 404, contentType: 'application/json', body: JSON.stringify(client ?? {}) });
      return;
    }

    if (request.method() === 'PUT' && url.pathname.endsWith('/price-level')) {
      const id = Number(url.pathname.split('/').at(-2));
      const client = clients.find((item) => item.id === id);
      if (!client) {
        await route.fulfill({ status: 404, json: { code: 'clientNotFound' } });
        return;
      }
      client.priceLevel = request.postDataJSON().priceLevel;
      if (client.priceLevel === 'NEGOTIATED' && client.approvedCredit === null) client.approvedCredit = 0;
      await route.fulfill({ json: client });
      return;
    }

    const body = request.postDataJSON() as Omit<TestClient, 'id' | 'latitude' | 'longitude' | 'geocodingWarning'>;
    const duplicate = clients.some((client) => client.email.toLowerCase() === body.email.toLowerCase()
      && client.id !== Number(url.pathname.split('/').at(-1)));
    if (duplicate) {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'duplicateEmail', fieldErrors: { email: 'duplicateEmail' } }),
      });
      return;
    }

    if (request.method() === 'POST') {
      const client: TestClient = {
        ...body,
        id: nextId++,
        priceLevel: body.priceLevel ?? 'STANDARD',
        approvedCredit: body.approvedCredit ?? (body.priceLevel === 'NEGOTIATED' ? 0 : null),
        latitude: 45.5,
        longitude: -73.5,
        geocodingWarning: false,
      };
      clients.push(client);
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(client) });
      return;
    }

    const id = Number(url.pathname.split('/').at(-1));
    const index = clients.findIndex((client) => client.id === id);
    clients[index] = { ...clients[index], ...body } as TestClient;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(clients[index]) });
  });
}

test('Sales Representative adds, searches, updates, and validates a client', async ({ page, loginPage }) => {
  await mockClientApi(page);
  await loginPage.signInAs(accounts.sales);
  await loginPage.assertSignedInAs(accounts.sales);
  await page.goto('/clients/new');
  await page.getByLabel('Company name').fill('Acme Construction');
  await page.getByLabel('Contact name').fill('Jordan Lee');
  await page.getByLabel('Email').fill('jordan@acme.ca');
  await page.getByLabel('Phone').fill('450-555-0123');
  await page.getByLabel('Street').fill('100 Main Street');
  await page.getByLabel('City').fill('Longueuil');
  await page.getByLabel('Province or territory').selectOption('QC');
  await page.getByLabel('Postal code').fill('J4K 2V1');
  await page.getByLabel('Approved credit (CAD, optional)').fill('0');
  await page.getByRole('button', { name: 'Save client' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Client saved successfully.' })).toBeVisible();

  await page.locator('.back-link').click();
  await page.getByRole('searchbox', { name: 'Search by company name' }).fill('Construction');
  const clientRow = page.getByRole('row').filter({ hasText: 'Acme Construction' });
  await expect(clientRow).toContainText('Standard');
  await clientRow.getByRole('link', { name: 'Open' }).click();
  await page.getByLabel('Company name').fill('Acme Workwear');
  await page.getByRole('button', { name: 'Save client' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Client saved successfully.' })).toBeVisible();

  await page.locator('.back-link').click();
  await page.getByRole('link', { name: 'Add client' }).click();
  await page.getByLabel('Company name').fill('Second Company');
  await page.getByLabel('Contact name').fill('Taylor Morgan');
  await page.getByLabel('Email').fill('jordan@acme.ca');
  await page.getByLabel('Phone').fill('450-555-0144');
  await page.getByLabel('Street').fill('200 Main Street');
  await page.getByLabel('City').fill('Longueuil');
  await page.getByLabel('Province or territory').selectOption('QC');
  await page.getByLabel('Postal code').fill('J4K 2V1');
  await page.getByLabel('Approved credit (CAD, optional)').fill('-5');
  await page.getByRole('button', { name: 'Save client' }).click();
  await expect(page.getByText('Enter an amount of 0 or more.')).toBeVisible();
  await page.getByLabel('Approved credit (CAD, optional)').fill('0');
  await page.getByRole('button', { name: 'Save client' }).click();
  await expect(page.getByText('This email is already used by another client.')).toBeVisible();
});

test('Sales Representative changes the default province and saves a client price level', async ({ page, loginPage }) => {
  await mockClientApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: [] }));
  await loginPage.signInAs(accounts.sales);
  await loginPage.assertSignedInAs(accounts.sales);
  await page.goto('/clients/new');

  const province = page.getByLabel('Province or territory');
  await expect(province).toHaveValue('QC');
  await province.selectOption('ON');
  await page.getByLabel('Company name').fill('Ontario Workwear');
  await page.getByLabel('Contact name').fill('Jordan Lee');
  await page.getByLabel('Email').fill('jordan@ontarioworkwear.ca');
  await page.getByLabel('Phone').fill('613-555-0123');
  await page.getByLabel('Street').fill('100 Main Street');
  await page.getByLabel('City').fill('Ottawa');
  await page.getByLabel('Postal code').fill('K1A 0B1');
  await page.getByLabel('Approved credit (CAD, optional)').fill('1234.50');
  await page.getByRole('button', { name: 'Save client' }).click();
  await expect(page).toHaveURL(/\/clients\/\d+\?saved=1$/);

  const priceLevel = page.getByRole('region', { name: 'Price level' });
  await expect(priceLevel).toContainText('Standard');
  await priceLevel.getByRole('button', { name: 'Change price level' }).click();
  const picker = page.getByRole('dialog', { name: 'Price level for Ontario Workwear' });
  await expect(picker.getByRole('radio', { name: 'Standard' })).toBeChecked();
  await picker.getByRole('radio', { name: 'Negotiated' }).check();
  await picker.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(picker).toBeHidden();
  await expect(priceLevel).toContainText('Negotiated');

  await page.reload();
  await expect(province).toHaveValue('ON');
  await expect(priceLevel).toContainText('Negotiated');
  await page.locator('.back-link').click();
  const row = page.getByRole('row').filter({ hasText: 'Ontario Workwear' });
  await expect(row.getByRole('cell', { name: 'Negotiated' })).toBeVisible();
  await expect(row.getByRole('cell', { name: '$1,234.50' })).toBeVisible();

  await page.getByTestId('language-switch').locator('button[lang="fr"]').click();
  await expect(page.getByRole('columnheader', { name: 'Crédit approuvé (CAD)' })).toBeVisible();
  await expect(row.getByRole('cell', { name: 'Négocié' })).toBeVisible();
  await expect(row.locator('.credit-amount')).toHaveText('1\u00a0234,50\u00a0$');
  await row.getByRole('link', { name: 'Ouvrir' }).click();
  await page.getByRole('button', { name: 'Modifier le niveau de prix' }).click();
  await expect(page.getByRole('dialog', { name: 'Niveau de prix pour Ontario Workwear' })).toBeVisible();
});

test('Sales Representative chooses Negotiated while adding a client and sees zero credit after saving', async ({ page, loginPage }) => {
  await mockClientApi(page);
  await page.route('**/api/products', route => route.fulfill({ json: [] }));
  await loginPage.signInAs(accounts.sales);
  await loginPage.assertSignedInAs(accounts.sales);
  await page.goto('/clients/new');
  await page.getByLabel('Company name').fill('New Negotiated Company');
  await page.getByLabel('Contact name').fill('Jordan Lee');
  await page.getByLabel('Email').fill('negotiated@example.ca');
  await page.getByLabel('Phone').fill('450-555-0123');
  await page.getByLabel('Street').fill('100 Main Street');
  await page.getByLabel('City').fill('Longueuil');
  await page.getByLabel('Postal code').fill('J4K 2V1');
  await page.getByLabel('Price level', { exact: true }).selectOption('NEGOTIATED');
  const created = page.waitForRequest(request => request.url().endsWith('/api/clients') && request.method() === 'POST');
  await page.getByRole('button', { name: 'Save client' }).click();
  expect((await created).postDataJSON().priceLevel).toBe('NEGOTIATED');
  await expect(page).toHaveURL(/\/clients\/\d+\?saved=1$/);
  await expect(page.getByLabel('Approved credit (CAD, optional)')).toHaveValue('0');
  await expect(page.getByRole('region', { name: 'Price level' })).toContainText('Negotiated');
  await expect(page.getByText('No products are available. Add a product before setting negotiated prices.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Approved credit (CAD, optional)')).toHaveValue('0');
  await expect(page.getByRole('region', { name: 'Price level' })).toContainText('Negotiated');
});

test('Sales Representative sees linked people and the empty state on client pages', async ({ page, loginPage }) => {
  const clientDetails = {
    contactName: 'Jordan Lee',
    email: 'contact@example.ca',
    phoneNumber: '450-555-0123',
    street: '100 Main Street',
    city: 'Longueuil',
    province: 'QC',
    postalCode: 'J4K 2V1',
    description: null,
    priceLevel: 'STANDARD',
    approvedCredit: null,
    latitude: 45.5,
    longitude: -73.5,
    geocodingWarning: false,
  };
  const linked = { ...clientDetails, id: 1, companyName: 'Acme Workwear' };
  const unlinked = { ...clientDetails, id: 2, companyName: 'Second Company' };
  await page.route(/\/api\/clients(?:\?.*)?$/, (route) => route.fulfill({ json: [linked, unlinked] }));
  await page.route('**/api/clients/1', (route) => route.fulfill({ json: linked }));
  await page.route('**/api/clients/2', (route) => route.fulfill({ json: unlinked }));
  await page.route('**/api/clients/1/users', (route) =>
    route.fulfill({ json: [{ name: 'Casey Roy', email: 'casey@example.ca' }] }));
  await page.route('**/api/clients/2/users', (route) => route.fulfill({ json: [] }));

  await loginPage.signInAs(accounts.sales);
  await loginPage.assertSignedInAs(accounts.sales);
  await page.goto('/clients');

  const people = page.getByRole('region', { name: 'People who can order' });
  await page.getByRole('row').filter({ hasText: linked.companyName }).getByRole('link', { name: 'Open' }).click();
  await expect(people.getByRole('listitem')).toContainText('Casey Roy');
  await expect(people.getByRole('listitem')).toContainText('casey@example.ca');

  await page.locator('.back-link').click();
  await page.getByRole('row').filter({ hasText: unlinked.companyName }).getByRole('link', { name: 'Open' }).click();
  await expect(people.getByText('No account yet')).toBeVisible();
  await expect(people.getByRole('listitem')).toHaveCount(0);
  await expect(page.getByLabel('Company name')).toHaveValue(unlinked.companyName);
});
