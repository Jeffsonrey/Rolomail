import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';

test('an embroidery employee can read the stitch instructions for each item', async ({ page, loginPage }) => {
  await startIn(page, 'en');
  const item = {
    client: 'ABC Construction', quantity: 30, size: 'L', status: 'PENDING',
    receivedAt: '2026-11-03T15:00:00Z', place: 'FRONT_TOP_LEFT',
  };
  await page.route('**/api/embroidery/jobs', route => route.fulfill({ json: [
    { ...item, id: 1042, product: 'Polo', stitchText: 'ABC', logoPreview: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="32" height="32"%3E%3Ccircle cx="16" cy="16" r="15"/%3E%3C/svg%3E' },
    { ...item, id: 1043, product: 'Jacket', stitchText: 'Team', logoPreview: null },
  ] }));
  await loginPage.signInAs(accounts.embroidery);
  await loginPage.assertSignedInAs(accounts.embroidery);
  await page.getByRole('link', { name: 'Job board' }).click();
  await expect(page.getByRole('article')).toHaveCount(2);
  const polo = page.getByRole('article').filter({ hasText: 'Polo' });
  await expect(polo).toContainText('Front top left');
  await expect(polo.getByText('ABC', { exact: true })).toBeVisible();
  await expect(polo.getByRole('img', { name: 'Logo preview' })).toHaveJSProperty('naturalWidth', 32);
  await expect(page.getByRole('article').filter({ hasText: 'Jacket' })).toContainText('Team');
});

test('an employee retries a conflicting save and completes a pending job directly', async ({ page, loginPage }) => {
  await startIn(page, 'en');
  const job = {
    id: 1042, client: 'ABC Construction', product: 'Polo', quantity: 30, size: 'L',
    status: 'PENDING', place: 'BACK', stitchText: 'ABC', receivedAt: '2026-11-03T15:00:00Z',
  };
  await page.route('**/api/embroidery/jobs', route => route.fulfill({ json: [job] }));
  const details = () => ({
    job: { ...job, orderId: 12, category: 'TOPS', colour: 'Navy', orderStatus: job.status === 'COMPLETED' ? 'READY' : 'APPROVED' },
    history: job.status === 'COMPLETED' ? [{ status: job.status, changedAt: job.receivedAt, note: 'Checked' }] : [],
  });
  await page.route('**/api/embroidery/jobs/1042', route => route.fulfill({ json: details() }));
  let conflict = true;
  await page.route('**/api/embroidery/jobs/1042/status', route => {
    const request = route.request();
    expect(request.method()).toBe('PATCH');
    const { status } = request.postDataJSON();
    if (conflict) {
      conflict = false;
      return route.fulfill({ status: 409 });
    }
    expect(status).toBe('COMPLETED');
    job.status = status;
    return route.fulfill({ json: details() });
  });
  await loginPage.signInAs(accounts.embroidery);
  await loginPage.assertSignedInAs(accounts.embroidery);
  await page.getByRole('link', { name: 'Job board' }).click();
  await expect(page.getByRole('button', { name: 'Change status' })).toHaveCount(0);
  await page.getByRole('link', { name: /EMB-1042/ }).click();
  await expect(page.getByRole('heading', { name: 'ABC Construction' })).toBeVisible();
  async function change(status: string) {
    await page.getByRole('button', { name: 'Change status' }).click();
    await page.getByLabel('New status').selectOption(status);
    if (status === 'COMPLETED') await page.getByLabel('Note (optional)').fill('Checked');
    await page.getByRole('button', { name: 'Save status' }).click();
  }
  await change('COMPLETED');
  await expect(page.getByRole('alert')).toHaveText('Status can only move forward.');
  await expect(page.getByLabel('New status')).toBeFocused();
  await page.getByRole('button', { name: 'Save status' }).click();
  await page.getByRole('button', { name: 'Stay on the job' }).click();
  await expect(page.locator('.order')).toContainText('Ready');
  await expect(page.locator('.history')).toContainText('Checked');
  await expect(page.locator('.success')).toContainText('EMB-1042 · Completed');
  await page.reload();
  await expect(page.locator('[aria-current="step"]')).toContainText('Completed');
  await expect(page.getByRole('button', { name: 'Change status' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to job board' }).click();
  await expect(page.locator('#COMPLETED ~ article')).toContainText('EMB-1042');
});

test('the editor offers only forward transitions and closes the workflow at completion', async ({ page, loginPage }) => {
  await startIn(page, 'en');
  const job = {
    id: 1044, client: 'Transport Bouchard', product: 'Cap', quantity: 15, size: 'One size',
    status: 'PENDING', orderStatus: 'APPROVED', category: 'ACCESSORIES', place: 'BIG_FRONT',
    receivedAt: '2026-11-02T15:00:00Z', logoPreview: '/logo.png',
  };
  const history: { status: string; changedAt: string }[] = [];
  await page.route('**/api/embroidery/jobs/1044', route => route.fulfill({ json: { job, history } }));
  await page.route('**/api/embroidery/jobs/1044/status', route => {
    expect(route.request().method()).toBe('PATCH');
    const { status } = route.request().postDataJSON();
    job.status = status;
    job.orderStatus = status === 'IN_PROGRESS' ? 'IN_PRODUCTION' : 'READY';
    history.unshift({ status, changedAt: new Date().toISOString() });
    return route.fulfill({ json: { job, history } });
  });
  await loginPage.signInAs(accounts.embroidery);
  await loginPage.assertSignedInAs(accounts.embroidery);
  await page.goto('/embroidery/jobs/1044');
  const change = page.getByRole('button', { name: 'Change status' });
  const select = page.getByLabel('New status');
  async function advance(next: string, offered: string[]) {
    await change.click();
    await expect(select.locator('option:enabled')).toHaveText(offered);
    await select.selectOption(next);
    await page.getByRole('button', { name: 'Save status' }).click();
    await page.getByRole('button', { name: 'Stay on the job' }).click();
    expect(job.status).toBe(next);
  }
  await advance('IN_PROGRESS', ['In progress', 'Completed']);
  await expect(page.locator('.order')).toContainText('In production');
  await page.reload();
  await advance('COMPLETED', ['Completed']);
  await expect(page.locator('.order')).toContainText('Ready');
  await expect(page.locator('.history li[data-status]')).toHaveCount(2);
  await expect(change).toHaveCount(0);
});
