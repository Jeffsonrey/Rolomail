import { expect, startIn, test } from '../../fixtures/pages';

test('a guest can request a reset link without learning whether the email exists', async ({ page }) => {
  await startIn(page, 'en');
  const emails = ['person@example.com', 'unknown@example.com'];
  const submittedEmails: string[] = [];
  const message = 'If an account exists for that email, a password reset link has been sent.';
  await page.route('**/api/auth/password-reset', async (route) => {
    expect(route.request().method()).toBe('POST');
    submittedEmails.push(route.request().postDataJSON().email);
    await route.fulfill({ status: 202, json: { message } });
  });

  for (const email of emails) {
    await page.goto('/');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.getByLabel('Email address').fill(email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByTestId('reset-confirmation')).toHaveText(message);
  }

  expect(submittedEmails).toEqual(emails);
});
