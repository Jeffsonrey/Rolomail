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
