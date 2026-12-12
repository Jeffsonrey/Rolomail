import { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';
import CreateAccountPage from '../../page-objects/create-account.page';

// RM-ACC-07: the Administrator creates accounts. The API is answered here, like the other E2E tests;
// its rules (unique email, company link, audit log) are covered by the backend tests against PostgreSQL.

/** A small fake of /api/accounts that remembers the emails already used. */
async function fakeAccountsApi(page: Page) {
  const usedEmails = new Set([accounts.admin.email]);
  const created: Array<Record<string, unknown>> = [];
  await page.route('**/api/accounts/companies', (route) =>
    route.fulfill({ json: [{ id: 4, name: 'Acme Construction' }, { id: 7, name: 'Zeta Plumbing' }] }),
  );
  await page.route(/\/api\/accounts(\?.*)?$/, async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 } });
      return;
    }
    const body = route.request().postDataJSON();
    if (usedEmails.has(body.email.toLowerCase())) {
      await route.fulfill({ status: 409, json: { code: 'duplicate_email', fieldErrors: {} } });
      return;
    }
    usedEmails.add(body.email.toLowerCase());
    created.push(body);
    await route.fulfill({ status: 201, json: { ...body, id: created.length + 10, active: true } });
  });
  return created;
}

test.describe('Create account', () => {
  test.beforeEach(async ({ page }) => {
    await startIn(page, 'en');
  });

  test('links two Business Client accounts to the same company and refuses a used email', async ({ page, loginPage }) => {
    const created = await fakeAccountsApi(page);
    const form = new CreateAccountPage(page);
    await loginPage.signInAs(accounts.admin);
    await loginPage.assertSignedInAs(accounts.admin);
    await form.open();

    await form.fill({ name: 'Julie Tremblay', email: 'julie@acme.test', role: 'BUSINESS_CLIENT', company: 'Acme Construction' });
    await form.save();
    await form.assertCreatedFor('julie@acme.test');

    await form.fill({ name: 'Paul Bouchard', email: 'paul@acme.test', role: 'BUSINESS_CLIENT', company: 'Acme Construction' });
    await form.save();
    await form.assertCreatedFor('paul@acme.test');
    expect(created.map((account) => account['clientId'])).toEqual([4, 4]);

    await form.fill({ name: 'Somebody', email: 'Julie@Acme.test', role: 'SALES_REPRESENTATIVE' });
    await form.save();
    await expect(page.getByText('This email is already used by another account.')).toBeVisible();
    expect(created).toHaveLength(2);
  });

  test('asks for a company only for a Business Client', async ({ page, loginPage }) => {
    await fakeAccountsApi(page);
    const form = new CreateAccountPage(page);
    await loginPage.signInAs(accounts.admin);
    await form.open();

    await page.getByLabel('Role').selectOption('EMBROIDERY_EMPLOYEE');
    await expect(page.getByLabel('Company')).toHaveCount(0);
    await page.getByLabel('Role').selectOption('BUSINESS_CLIENT');
    await form.save();
    await expect(page.getByText('Choose a company.')).toBeVisible();
  });

  test('is not offered to other roles', async ({ page, loginPage }) => {
    await loginPage.signInAs(accounts.sales);
    await loginPage.assertSignedInAs(accounts.sales);

    await expect(new CreateAccountPage(page).navLink()).toHaveCount(0);
    await page.goto('/admin/accounts/new');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Access denied');
  });
});
