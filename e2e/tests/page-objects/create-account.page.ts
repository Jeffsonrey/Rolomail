import { Page, expect } from '@playwright/test';

/** The Administrator's create-account form (ROL-15), opened from the account list (ROL-16). */
export default class CreateAccountPage {
  constructor(private readonly page: Page) {}

  // Locators
  navLink = () => this.page.getByRole('navigation').getByRole('link', { name: 'Accounts' });
  heading = () => this.page.getByRole('heading', { level: 1 });
  createdNotice = () => this.page.getByTestId('account-created');

  // Actions
  async open() {
    await this.navLink().click();
    await this.page.getByRole('main').getByRole('link', { name: 'Create account' }).click();
    await expect(this.heading()).toHaveText('Create account');
  }

  async fill(account: { name: string; email: string; role: string; company?: string }) {
    await this.page.getByLabel('Full name').fill(account.name);
    await this.page.getByLabel('Email').fill(account.email);
    await this.page.getByLabel('Role').selectOption(account.role);
    if (account.company) {
      await this.page.getByLabel('Company').selectOption({ label: account.company });
    }
  }

  async save() {
    await this.page.getByRole('button', { name: 'Create account' }).click();
  }

  // Assertions
  async assertCreatedFor(email: string) {
    await expect(this.createdNotice()).toHaveText(`Account created for ${email}`);
  }
}
