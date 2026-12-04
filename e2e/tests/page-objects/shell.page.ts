import { Page, expect } from '@playwright/test';

/** The top bar shown on every page: app name and the EN / FR switch. */
export default class ShellPage {
  constructor(private readonly page: Page) {}

  // Locators
  languageSwitch = () => this.page.getByTestId('language-switch');
  languageButton = (lang: 'en' | 'fr') => this.languageSwitch().locator(`button[lang="${lang}"]`);
  heading = () => this.page.getByRole('heading', { level: 1 });

  // Actions
  async goto(path = '/') {
    await this.page.goto(path);
  }

  /** Clicks the language that is not active. */
  async switchLanguage() {
    await this.languageSwitch().locator('button[aria-pressed="false"]').click();
  }

  // Assertions
  async assertLanguage(lang: 'en' | 'fr') {
    await expect(this.page.locator('html')).toHaveAttribute('lang', lang);
    await expect(this.languageButton(lang)).toHaveAttribute('aria-pressed', 'true');
  }
}
