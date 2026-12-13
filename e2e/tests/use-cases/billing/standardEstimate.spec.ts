import { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { expect, startIn, test } from '../../fixtures/pages';

// ROL-75 (RM-BIL-08): the Sales Representative generates the standard estimate of a reviewed order. The API is
// answered here; the calculation and the refusals are covered by EstimateTests and EstimateApiTests.

/** The Standard estimate of the System Document (Figma BL-S3c). */
const estimate = {
  id: 3, orderId: 7, companyName: 'Les Entreprises Gagné', status: 'DRAFT',
  lines: [
    { id: 1, type: 'PRODUCT', description: 'Polo shirt (M)', quantity: 30, unitPrice: 24, discountPercent: 10, lineTotal: 720 },
    { id: 2, type: 'PRODUCT', description: 'Work jacket (L)', quantity: 10, unitPrice: 45, discountPercent: 10, lineTotal: 450 },
    { id: 3, type: 'EMBROIDERY', description: 'Embroidery', quantity: 30, unitPrice: 6.5, discountPercent: 10, lineTotal: 195 },
  ],
  subtotal: 1365, productDiscountPercent: 10, productDiscountAmount: 117, embroideryDiscountPercent: 10,
  embroideryDiscountAmount: 19.5, subtotalAfterDiscounts: 1228.5, gstAmount: 61.43, qstAmount: 122.54,
  totalAmount: 1412.47, createdAt: '2026-12-13T15:00:00Z',
};

/** Order 7 has no estimate until it is generated; order 8 is still a draft. */
async function fakeEstimateApi(page: Page) {
  let generated = false;
  await page.route('**/api/orders/7/estimate', (route) => {
    if (route.request().method() === 'POST') {
      generated = true;
      return route.fulfill({ status: 201, json: estimate });
    }
    return generated
      ? route.fulfill({ json: estimate })
      : route.fulfill({ status: 404, json: { code: 'estimate_not_found', fieldErrors: {} } });
  });
  await page.route('**/api/orders/8/estimate', (route) => route.request().method() === 'POST'
    ? route.fulfill({ status: 409, json: { code: 'order_not_reviewed', fieldErrors: {} } })
    : route.fulfill({ status: 404, json: { code: 'estimate_not_found', fieldErrors: {} } }));
}

test.describe('Generate a standard estimate', () => {
  test('generates the estimate of a reviewed order with both discounts and the taxes', async ({ page, loginPage }) => {
    await startIn(page, 'en');
    await fakeEstimateApi(page);
    await loginPage.signInAs(accounts.sales);
    await loginPage.assertSignedInAs(accounts.sales);

    await page.goto('/orders/7/estimate');
    await expect(page.getByText('This order has no estimate yet.')).toBeVisible();
    await page.getByRole('button', { name: 'Generate estimate' }).click();

    await expect(page.getByRole('status')).toContainText('Estimate generated.');
    await expect(page.getByTestId('estimate-status')).toHaveText('Draft');
    const lines = page.getByTestId('estimate-lines').locator('tbody tr');
    await expect(lines).toHaveCount(3);
    await expect(lines.nth(0)).toContainText('Polo shirt (M)');
    await expect(lines.nth(2)).toContainText('Embroidery');
    const totals = page.getByTestId('estimate-totals');
    await expect(totals).toContainText('Product discount (10%)');
    await expect(totals).toContainText('-$117.00');
    await expect(totals).toContainText('Embroidery discount (10%)');
    await expect(totals).toContainText('-$19.50');
    await expect(totals).toContainText('Subtotal after discounts');
    await expect(totals).toContainText('GST (5%)');
    await expect(totals).toContainText('QST (9.975%)');
    await expect(page.getByTestId('estimate-total')).toHaveText('$1,412.47');

    // Reloading shows the same estimate instead of offering to generate it again.
    await page.reload();
    await expect(page.getByTestId('estimate-total')).toHaveText('$1,412.47');
    await expect(page.getByRole('button', { name: 'Generate estimate' })).toHaveCount(0);
  });

  test('explains why an order that is not reviewed gets no estimate', async ({ page, loginPage }) => {
    await startIn(page, 'en');
    await fakeEstimateApi(page);
    await loginPage.signInAs(accounts.sales);
    await expect(page).toHaveURL(accounts.sales.home);

    await page.goto('/orders/8/estimate');
    await page.getByRole('button', { name: 'Generate estimate' }).click();
    await expect(page.getByRole('alert')).toContainText('This order has not been reviewed yet.');
  });

  test('shows the estimate in French', async ({ page, loginPage }) => {
    await startIn(page, 'fr');
    await fakeEstimateApi(page);
    await loginPage.signInAs(accounts.sales);
    await expect(page).toHaveURL(accounts.sales.home);

    await page.goto('/orders/7/estimate');
    await page.getByRole('button', { name: 'Créer la soumission' }).click();
    const totals = page.getByTestId('estimate-totals');
    await expect(totals).toContainText('Rabais sur les produits (10 %)');
    await expect(totals).toContainText('Rabais sur la broderie (10 %)');
    await expect(totals).toContainText('Sous-total après rabais');
    await expect(totals).toContainText('TPS (5 %)');
    await expect(totals).toContainText('TVQ (9,975 %)');
    await expect(page.getByTestId('estimate-total')).toHaveText(/^1\s412,47\s\$$/);
  });

  // Review of PR #20: a long product name wraps, and the table never pushes the page wider than the screen.
  for (const language of ['en', 'fr'] as const) {
    for (const width of [320, 390]) {
      test(`keeps a long product name within a ${width}px screen (${language})`, async ({ page, loginPage }) => {
        const longName = 'Heavy-duty high-visibility insulated winter work parka with reflective tape (XXXL)';
        const unbroken = 'Polo-shirt-with-a-very-long-unbroken-name-from-the-supplier-catalog-WJ-100-NAVY';
        const long = {
          ...estimate,
          lines: [
            { ...estimate.lines[0], description: longName },
            { ...estimate.lines[1], description: unbroken },
            estimate.lines[2],
          ],
        };
        await page.setViewportSize({ width, height: 800 });
        await startIn(page, language);
        await page.route('**/api/orders/7/estimate', (route) => route.fulfill({ json: long }));
        await loginPage.signInAs(accounts.sales);
        await expect(page).toHaveURL(accounts.sales.home);

        await page.goto('/orders/7/estimate');
        await expect(page.getByTestId('estimate-total')).toBeVisible();

        const sizes = await page.evaluate(() => {
          const scroll = document.querySelector('[data-testid="estimate-lines-scroll"]')!;
          return {
            page: document.documentElement.scrollWidth,
            screen: window.innerWidth,
            tableWidth: scroll.scrollWidth,
            tableRoom: scroll.clientWidth,
          };
        });
        expect(sizes.page).toBeLessThanOrEqual(sizes.screen);
        expect(sizes.tableWidth).toBeLessThanOrEqual(sizes.tableRoom);
        const total = page.getByTestId('estimate-lines').locator('tbody tr').first().locator('td').last();
        await expect(total).toBeInViewport();
      });
    }
  }

  test('a Business Client cannot open the estimate page', async ({ page, loginPage }) => {
    await loginPage.signInAs(accounts.client);
    await loginPage.assertSignedInAs(accounts.client);

    await page.goto('/orders/7/estimate');
    await expect(page).toHaveURL(/\/forbidden$/);
  });
});
