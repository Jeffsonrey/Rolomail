import { Page, expect } from '@playwright/test';

/** The top bar shown on every page: app name and the EN / FR switch. */
export default class ShellPage {
  constructor(private readonly page: Page) {}

  // Locators
  languageSwitch = () => this.page.getByTestId('language-switch');
  languageButton = (lang: 'en' | 'fr') => this.languageSwitch().locator(`button[lang="${lang}"]`);
  heading = () => this.page.getByRole('heading', { level: 1 });
  userMenuButton = () => this.page.getByTestId('signed-in-person');
  logOutItem = () => this.page.getByRole('menuitem', { name: 'Log out' });

  // Actions
  async goto(path = '/') {
    await this.page.goto(path);
  }

  /** Clicks the language that is not active. */
  async switchLanguage() {
    await this.languageSwitch().locator('button[aria-pressed="false"]').click();
  }

  /** Opens the user menu (Figma 708:834) and chooses "Log out". */
  async logOut() {
    await this.userMenuButton().click();
    await this.logOutItem().click();
  }

  /** The tokens the Auth0 SDK keeps in the browser. */
  async storedAuth0Keys(): Promise<string[]> {
    return this.page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('@@auth0spajs@@')));
  }

  // Assertions
  async assertLanguage(lang: 'en' | 'fr') {
    await expect(this.page.locator('html')).toHaveAttribute('lang', lang);
    await expect(this.languageButton(lang)).toHaveAttribute('aria-pressed', 'true');
  }
}
