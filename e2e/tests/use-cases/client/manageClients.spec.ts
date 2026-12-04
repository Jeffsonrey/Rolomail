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

test('Sales Representative adds, searches, updates, and validates a client', async ({ page, shellPage }) => {
  const clients: TestClient[] = [];
  let nextId = 1;
  const corsHeaders = {
    'access-control-allow-origin': 'http://localhost:4200',
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
    'access-control-allow-headers': 'content-type, accept',
  };

  await page.route('http://localhost:8080/clients**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 200, headers: corsHeaders });
      return;
    }
    if (request.method() === 'GET' && url.pathname === '/clients') {
      const search = (url.searchParams.get('search') ?? '').toLowerCase();
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        contentType: 'application/json',
        body: JSON.stringify(clients.filter((client) => client.companyName.toLowerCase().includes(search))),
      });
      return;
    }
    if (request.method() === 'GET') {
      const id = Number(url.pathname.split('/').at(-1));
      const client = clients.find((item) => item.id === id);
      await route.fulfill({ status: client ? 200 : 404, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify(client ?? {}) });
      return;
    }

    const body = request.postDataJSON() as Omit<TestClient, 'id' | 'priceLevel' | 'latitude' | 'longitude' | 'geocodingWarning'>;
    const duplicate = clients.some((client) => client.email.toLowerCase() === body.email.toLowerCase()
      && client.id !== Number(url.pathname.split('/').at(-1)));
    if (duplicate) {
      await route.fulfill({
        status: 409,
        headers: corsHeaders,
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
      await route.fulfill({ status: 201, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify(client) });
      return;
    }

    const id = Number(url.pathname.split('/').at(-1));
    const index = clients.findIndex((client) => client.id === id);
    clients[index] = { ...clients[index], ...body } as TestClient;
    await route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify(clients[index]) });
  });

  await shellPage.goto('/clients/new');
  await page.getByLabel('Company name').fill('Acme Construction');
  await page.getByLabel('Contact name').fill('Jordan Lee');
  await page.getByLabel('Email').fill('jordan@acme.ca');
  await page.getByLabel('Phone').fill('450-555-0123');
  await page.getByLabel('Street').fill('100 Main Street');
  await page.getByLabel('City').fill('Longueuil');
  await page.getByLabel('Province code').fill('QC');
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
  await page.getByLabel('Province code').fill('QC');
  await page.getByLabel('Postal code').fill('J4K 2V1');
  await page.getByLabel('Approved credit (CAD, optional)').fill('-5');
  await page.getByRole('button', { name: 'Save client' }).click();
  await expect(page.getByText('Enter an amount of 0 or more.')).toBeVisible();
  await page.getByLabel('Approved credit (CAD, optional)').fill('0');
  await page.getByRole('button', { name: 'Save client' }).click();
  await expect(page.getByText('This email is already used by another client.')).toBeVisible();
});
