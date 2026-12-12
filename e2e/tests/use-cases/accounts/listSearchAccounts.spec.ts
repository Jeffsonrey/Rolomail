import { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';
import AccountPage from '../../page-objects/account.page';

// RM-ACC-11: the Administrator searches and filters the account list and reads each account's history in plain words.
// The API is answered here, like the other E2E tests; the search, the paging and the company names of the history are
// covered by the backend tests against PostgreSQL.

type Account = { id: number; name: string; email: string; role: string; active: boolean; clientId: number | null };

const people: Account[] = [
  { id: 4, name: 'Alex Gagnon', email: accounts.embroidery.email, role: 'EMBROIDERY_EMPLOYEE', active: true, clientId: null },
  { id: 5, name: 'Julie Tremblay', email: 'julie@acme.test', role: 'BUSINESS_CLIENT', active: true, clientId: 3 },
  { id: 2, name: 'Marc Tremblay', email: accounts.sales.email, role: 'SALES_REPRESENTATIVE', active: true, clientId: null },
  { id: 6, name: 'Paul Bouchard', email: 'paul@acme.test', role: 'BUSINESS_CLIENT', active: false, clientId: 3 },
  { id: 1, name: 'Sophie Martin', email: accounts.admin.email, role: 'ADMINISTRATOR', active: true, clientId: null },
];

/** A small fake of /api/accounts that filters like the backend: name or email, role, status. */
async function fakeAccountsApi(page: Page) {
  await page.route(/\/api\/accounts(\?.*)?$/, async (route) => {
    const query = new URL(route.request().url()).searchParams;
    const search = (query.get('search') ?? '').toLowerCase();
    const items = people.filter((person) =>
      (!search || `${person.name} ${person.email}`.toLowerCase().includes(search))
      && (!query.get('role') || person.role === query.get('role'))
      && (!query.get('active') || String(person.active) === query.get('active')));
    await route.fulfill({ json: { items, page: 0, size: 20, totalItems: items.length, totalPages: items.length ? 1 : 0 } });
  });
  await page.route('**/api/accounts/companies', (route) => route.fulfill({ json: [{ id: 3, name: 'Acme Construction' }] }));
  await page.route('**/api/accounts/5', (route) => route.fulfill({
    json: {
      ...people[1], companyName: 'Acme Construction',
      history: [
        {
          occurredAt: '2026-12-01T15:00:00Z', actorEmail: accounts.admin.email, action: 'ACCOUNT_CREATED',
          details: 'role=SALES_REPRESENTATIVE', changes: [{ field: 'role', from: null, to: 'SALES_REPRESENTATIVE' }],
        },
        {
          occurredAt: '2026-12-02T15:00:00Z', actorEmail: accounts.admin.email, action: 'ACCOUNT_UPDATED',
          details: 'role: SALES_REPRESENTATIVE -> BUSINESS_CLIENT, clientId: null -> 3',
          changes: [
            { field: 'role', from: 'SALES_REPRESENTATIVE', to: 'BUSINESS_CLIENT' },
            { field: 'company', from: null, to: 'Acme Construction' },
          ],
        },
      ],
    },
  }));
}

test.describe('List and search accounts', () => {
  test('searches and filters the list, explains an empty search, and shows a readable history', async ({ page, loginPage }) => {
    await startIn(page, 'en');
    await fakeAccountsApi(page);
    const accountPage = new AccountPage(page);
    await loginPage.signInAs(accounts.admin);
    await loginPage.assertSignedInAs(accounts.admin);

    await accountPage.openList();
    await accountPage.assertListed('Alex Gagnon', 'Julie Tremblay', 'Marc Tremblay', 'Paul Bouchard', 'Sophie Martin');

    await accountPage.search('tremblay');
    await accountPage.assertListed('Julie Tremblay', 'Marc Tremblay');
    await accountPage.filterBy('Role', 'Business Client');
    await accountPage.assertListed('Julie Tremblay');

    await accountPage.search('nobody');
    await expect(accountPage.emptyState()).toContainText('No account matches your search.');
    await expect(accountPage.rows()).toHaveCount(0);
    await accountPage.emptyState().getByRole('button', { name: 'Clear filters' }).click();
    await accountPage.assertListed('Alex Gagnon', 'Julie Tremblay', 'Marc Tremblay', 'Paul Bouchard', 'Sophie Martin');

    await accountPage.filterBy('Status', 'Deactivated');
    await accountPage.assertListed('Paul Bouchard');
    await accountPage.filterBy('Status', 'All statuses');

    await page.getByRole('link', { name: 'Julie Tremblay' }).click();
    await expect(accountPage.heading()).toHaveText('Julie Tremblay');
    await expect(accountPage.history().last()).toContainText('Role: Sales Representative → Business Client');
    await expect(accountPage.history().last()).toContainText('Company: none → Acme Construction');
    await expect(accountPage.history().last()).not.toContainText('clientId');
  });

  test('shows the history in French', async ({ page, loginPage }) => {
    await startIn(page, 'fr');
    await fakeAccountsApi(page);
    await loginPage.signInAs(accounts.admin);
    await expect(page).toHaveURL(accounts.admin.home);

    await page.goto('/admin/accounts/5');
    const lastLine = page.locator('ol.history > li').last();
    await expect(lastLine).toContainText('Rôle : Représentant des ventes → Client entreprise');
    await expect(lastLine).toContainText('Entreprise : aucune → Acme Construction');
  });
});
