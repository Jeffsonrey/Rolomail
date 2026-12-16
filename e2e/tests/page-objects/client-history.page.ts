import { Page, expect } from '@playwright/test';

/** The history on the Sales Representative's client page (ROL-62, UC-01). */
export default class ClientHistoryPage {
  constructor(private readonly page: Page) {}

  history = () => this.page.locator('.client-orders');
  rows = () => this.history().locator('tbody tr');

  async expectContactAndHistory(email: string, submittedNumber: string, readyNumber: string) {
    await expect(this.page.locator('#contactName')).toHaveValue('Casey Roy');
    await expect(this.page.locator('#email')).toHaveValue(email);
    await expect(this.page.locator('#phoneNumber')).toHaveValue('450-555-0200');
    await expect(this.page.locator('#street')).toHaveValue('200 Main Street');
    await expect(this.page.locator('#approvedCredit')).toHaveValue('250');
    await expect(this.page.locator('.price-level > p')).toHaveText('Standard');
    await expect(this.page.locator('.company-people')).toContainText('Casey Roy');
    await expect(this.rows()).toHaveCount(3);
    await expect(this.rows().nth(0)).toContainText('Not numbered');
    await expect(this.rows().nth(0)).toContainText('Draft');
    await expect(this.rows().nth(1)).toContainText(submittedNumber);
    await expect(this.rows().nth(1)).toContainText('Submitted');
    await expect(this.rows().nth(2)).toContainText(readyNumber);
    await expect(this.rows().nth(2)).toContainText('Ready');
  }
}
