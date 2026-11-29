import { Page, expect } from '@playwright/test';

/** The header shown on every page: app name and language switch. */
export default class ShellPage {
  constructor(private readonly page: Page) {}

  // Locators
  languageSwitch = () => this.page.getByTestId('language-switch');
  heading = () => this.page.getByRole('heading', { level: 1 });

  // Actions
  async goto(path = '/') {
    await this.page.goto(path);
  }

  async switchLanguage() {
    await this.languageSwitch().click();
  }

  // Assertions
  async assertLanguage(lang: 'en' | 'fr') {
    await expect(this.page.locator('html')).toHaveAttribute('lang', lang);
  }
}
