import { Page, expect } from '@playwright/test';

/** The Administrator's account list and account page (ROL-16). */
export default class AccountPage {
  constructor(private readonly page: Page) {}

  // Locators
  navLink = () => this.page.getByRole('navigation').getByRole('link', { name: 'Accounts' });
  heading = () => this.page.getByRole('heading', { level: 1 });
  notice = () => this.page.getByTestId('account-notice');
  history = () => this.page.locator('ol.history li');

  // Actions
  async openFromList(name: string) {
    await this.navLink().click();
    await expect(this.heading()).toHaveText('Accounts');
    await this.page.getByRole('link', { name }).click();
    await expect(this.heading()).toHaveText(name);
  }

  async changeNameAndRole(name: string, role: string) {
    await this.page.getByLabel('Full name').fill(name);
    await this.page.getByLabel('Role').selectOption(role);
    await this.page.getByRole('button', { name: 'Save changes' }).click();
  }

  async deactivate() {
    await this.page.getByRole('button', { name: 'Deactivate account' }).click();
    await this.page.getByRole('button', { name: 'Yes, deactivate' }).click();
  }

  // Assertions
  async assertLastHistoryLine(text: string) {
    await expect(this.history().last()).toContainText(text);
  }
}
