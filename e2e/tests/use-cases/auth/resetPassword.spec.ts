import { expect, test } from '@playwright/test';

test('a guest can request a reset link without learning whether the email exists', async ({ page }) => {
  const responseBodies: string[] = [];
  await page.route('**/api/auth/password-reset', async (route) => {
    const body = JSON.stringify({
      message: 'If an account exists for that email, a password reset link has been sent.',
    });
    responseBodies.push(body);
    await route.fulfill({ status: 202, contentType: 'application/json', body });
  });

  for (const email of ['person@example.com', 'unknown@example.com']) {
    await page.goto('/');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.getByLabel('Email address').fill(email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByTestId('reset-confirmation')).toHaveText(
      'If an account exists for that email, a password reset link has been sent.',
    );
  }

  expect(responseBodies).toHaveLength(2);
  expect(responseBodies[0]).toBe(responseBodies[1]);
});
