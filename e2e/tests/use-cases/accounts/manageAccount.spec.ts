import { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';
import AccountPage from '../../page-objects/account.page';

// RM-ACC-08: the Administrator updates or deactivates an account. The API is answered here, like the other E2E tests;
// its rules (login refused at once, audit log, own account protected) are covered by the backend tests against PostgreSQL.

type FakeAccount = {
  id: number; name: string; email: string; role: string; active: boolean; clientId: number | null;
  companyName: string | null;
  history: Array<{
    occurredAt: string; actorEmail: string; action: string; details: string | null;
    changes: Array<{ field: string; from: string | null; to: string | null }>;
  }>;
};

/** A small fake of /api/accounts that keeps one account and its history. */
async function fakeAccountsApi(page: Page) {
  const marc: FakeAccount = {
    id: 2, name: accounts.sales.name, email: accounts.sales.email, role: accounts.sales.role, active: true,
    clientId: null, companyName: null,
    history: [{
      occurredAt: '2026-12-01T15:00:00Z', actorEmail: accounts.admin.email, action: 'ACCOUNT_CREATED',
      details: 'role=SALES_REPRESENTATIVE', changes: [{ field: 'role', from: null, to: 'SALES_REPRESENTATIVE' }],
    }],
  };
  const record = (action: string, details: string | null, changes: FakeAccount['history'][number]['changes'] = []) =>
    marc.history.push({ occurredAt: new Date().toISOString(), actorEmail: accounts.admin.email, action, details, changes });

  await page.route('**/api/accounts/companies', (route) => route.fulfill({ json: [] }));
  await page.route(/\/api\/accounts(\?.*)?$/, (route) =>
    route.fulfill({ json: { items: [marc], page: 0, size: 20, totalItems: 1, totalPages: 1 } }));
  await page.route('**/api/accounts/2', async (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      record('ACCOUNT_UPDATED', `name: ${marc.name} -> ${body.name}, role: ${marc.role} -> ${body.role}`, [
        { field: 'name', from: marc.name, to: body.name },
        { field: 'role', from: marc.role, to: body.role },
      ]);
      Object.assign(marc, { name: body.name, role: body.role });
    }
    await route.fulfill({ json: marc });
  });
  await page.route('**/api/accounts/2/status', async (route) => {
    const { active } = route.request().postDataJSON();
    record(active ? 'ACCOUNT_REACTIVATED' : 'ACCOUNT_DEACTIVATED', null);
    marc.active = active;
    await route.fulfill({ json: marc });
  });
  return marc;
}

test.describe('Deactivate or update account', () => {
  test.beforeEach(async ({ page }) => {
    await startIn(page, 'en');
  });

  test('updates the name and role, then deactivates the account and keeps its history', async ({ page, loginPage }) => {
    const marc = await fakeAccountsApi(page);
    const accountPage = new AccountPage(page);
    await loginPage.signInAs(accounts.admin);
    await loginPage.assertSignedInAs(accounts.admin);

    await accountPage.openFromList(accounts.sales.name);
    await accountPage.changeNameAndRole('Marc Tremblay-Roy', 'EMBROIDERY_EMPLOYEE');
    await expect(accountPage.notice()).toHaveText('Changes saved.');
    await expect(accountPage.heading()).toHaveText('Marc Tremblay-Roy');
    await expect(page.getByText('Embroidery Employee', { exact: false }).first()).toBeVisible();
    await accountPage.assertLastHistoryLine('Account updated');

    await accountPage.deactivate();
    await expect(accountPage.notice()).toHaveText('Account deactivated. This person can no longer sign in.');
    await expect(page.getByTestId('account-deactivated-badge')).toBeVisible();
    await accountPage.assertLastHistoryLine('Account deactivated');
    await expect(accountPage.history()).toHaveCount(3);
    expect(marc.active).toBe(false);
  });

  test('is not offered to other roles', async ({ page, loginPage }) => {
    await loginPage.signInAs(accounts.sales);
    await loginPage.assertSignedInAs(accounts.sales);

    await expect(new AccountPage(page).navLink()).toHaveCount(0);
    await page.goto('/admin/accounts/2');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Access denied');
  });
});
