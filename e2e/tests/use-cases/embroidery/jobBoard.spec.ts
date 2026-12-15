import { accounts } from '../../fixtures/accounts';
import { test, expect, startIn } from '../../fixtures/pages';
import LoginPage from '../../page-objects/login.page';

test('a stale editor refreshes when another employee completes the job', async ({ browser, page, loginPage }) => {
  const colleague = await browser.newPage();
  const sam = { ...accounts.embroidery, name: 'Sam Roy', firstName: 'Sam', email: 'sam@rolomail.test' };
  const job = {
    id: 1044, client: 'Transport Bouchard', product: 'Cap', quantity: 15, size: 'One size',
    status: 'IN_PROGRESS', orderStatus: 'IN_PRODUCTION', category: 'ACCESSORIES', place: 'BIG_FRONT',
    receivedAt: '2026-11-02T15:00:00Z',
  };
  const history: { status: string; changedAt: string; employee: string; note: string }[] = [];
  try {
    // Both sessions read the same job. Only the first completion can succeed.
    for (const [tab, login, employee] of [
      [page, loginPage, accounts.embroidery], [colleague, new LoginPage(colleague), sam],
    ] as const) {
      await startIn(tab, 'en');
      await tab.route('**/api/embroidery/jobs/1044', route => route.fulfill({ json: { job, history } }));
      await tab.route('**/api/embroidery/jobs/1044/status', route => {
        const request = route.request();
        expect(request.method()).toBe('PATCH');
        const { status, note } = request.postDataJSON();
        expect(status).toBe('COMPLETED');
        if (job.status === 'COMPLETED') return route.fulfill({ status: 409 });
        job.status = status;
        job.orderStatus = 'READY';
        history.push({ status, changedAt: new Date().toISOString(), employee: employee.name, note });
        return route.fulfill({ json: { job, history } });
      });
      await login.signInAs(employee);
      await login.assertSignedInAs(employee);
      await tab.goto('/embroidery/jobs/1044');
      await expect(tab.locator('[aria-current="step"]')).toContainText('In progress');
      await tab.getByRole('button', { name: 'Change status' }).click();
      await tab.getByLabel('New status').selectOption('COMPLETED');
      await tab.getByLabel('Note (optional)').fill('Checked by ' + employee.firstName);
    }

    await colleague.getByRole('button', { name: 'Save status' }).click();
    await colleague.getByRole('button', { name: 'Stay on the job' }).click();
    await expect(colleague.locator('.success')).toContainText('Completed');
    const conflict = page.waitForResponse(response => response.url().endsWith('/jobs/1044/status'));
    await page.getByRole('button', { name: 'Save status' }).click();
    expect((await conflict).status()).toBe(409);
    await expect(page.locator('[aria-current="step"]')).toContainText('Completed');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Change status' })).toHaveCount(0);
    await expect(page.getByRole('alert')).toContainText('Your update was not saved');
    await expect(page.locator('.order')).toContainText('Ready');
    const event = page.locator('.history li[data-status="COMPLETED"]');
    await expect(event).toHaveCount(1);
    await expect(event).toContainText(sam.name);
    await expect(event).toContainText('Checked by Sam');
    await expect(page.locator('.success')).toHaveCount(0);
  } finally {
    await colleague.close();
  }
});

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

test('an employee can finish a job another employee started during editing', async ({ page, loginPage }) => {
  await startIn(page, 'en');
  const job = {
    id: 1042, client: 'ABC Construction', product: 'Polo', quantity: 30, size: 'L',
    status: 'PENDING', place: 'BACK', stitchText: 'ABC', receivedAt: '2026-11-03T15:00:00Z',
  };
  await page.route('**/api/embroidery/jobs', route => route.fulfill({ json: [job] }));
  const details = () => ({
    job: { ...job, orderId: 12, category: 'TOPS',
      orderStatus: job.status === 'COMPLETED' ? 'READY' : job.status === 'IN_PROGRESS' ? 'IN_PRODUCTION' : 'APPROVED' },
    history: job.status === 'COMPLETED' ? [{ status: job.status, changedAt: job.receivedAt, note: 'Checked' }] : [],
  });
  await page.route('**/api/embroidery/jobs/1042', route => route.fulfill({ json: details() }));
  await page.route('**/api/embroidery/jobs/1042/status', route => {
    const request = route.request();
    expect(request.method()).toBe('PATCH');
    const { status } = request.postDataJSON();
    if (job.status === 'PENDING') {
      expect(status).toBe('IN_PROGRESS');
      job.status = 'IN_PROGRESS';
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
  await change('IN_PROGRESS');
  await expect(page.getByRole('alert')).toContainText('Your update was not saved');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[aria-current="step"]')).toContainText('In progress');
  await change('COMPLETED');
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
