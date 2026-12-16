import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('a guest can request access once per pending email', async ({ page }) => {
  const email = randomUUID() + '@example.ca';
  await page.addInitScript(() => localStorage.setItem('rolomail.language', 'en'));
  await page.goto('/login');
  for (const address of [email, email.toUpperCase()]) {
    await page.getByRole('link', { name: 'Request an account' }).click();
    await page.getByLabel('Company name').fill('ABC Construction');
    await page.getByLabel('Contact name').fill('Julie Tremblay');
    await page.getByLabel('Email').fill(address);
    await page.getByLabel('Phone').fill('450 555 0123');
    await page.getByLabel('Address').fill('123 Main, Montréal, H1A 1A1');
    await page.getByRole('button', { name: 'Send request' }).click();
    if (address === email) {
      await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible();
      await page.getByRole('link', { name: 'Back to sign in' }).click();
    } else {
      await expect(page.getByRole('alert')).toContainText('Request not sent – This email already has an account or a pending request.');
    }
  }
});
