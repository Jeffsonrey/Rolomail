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

test('Sales Representative adds, searches, updates, and validates a client', async ({ page, loginPage }) => {
  const clients: TestClient[] = [];
  let nextId = 1;
  await page.route(/\/api\/clients(?:[/?]|$)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET' && url.pathname.endsWith('/users')) {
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

    const body = request.postDataJSON() as Omit<TestClient, 'id' | 'priceLevel' | 'latitude' | 'longitude' | 'geocodingWarning'>;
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
        priceLevel: 'STANDARD',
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
