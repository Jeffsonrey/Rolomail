import { Page, expect } from '@playwright/test';
import { TestAccount } from '../fixtures/accounts';
import { fakeAuth0 } from '../fixtures/fake-auth0';

/** The login page (Figma 381:2) and the trip through the (fake) Auth0 sign-in. */
export default class LoginPage {
  constructor(private readonly page: Page) {}

  // Locators
  heading = () => this.page.getByRole('heading', { level: 1 });
  signInButton = () => this.page.locator('button.sign-in');
  problemBanner = () => this.page.getByTestId('sign-in-problem');
  requestAccountLink = () => this.page.locator('a[href="/request-account"]');
  roleHome = () => this.page.getByTestId('role-home');
  signedInPerson = () => this.page.getByTestId('signed-in-person');

  // Actions
  async goto() {
    await this.page.goto('/login');
  }

  /** Clicks "Sign in" and lets the fake Auth0 accept this account. */
  async signInAs(account: TestAccount, accessToken?: string) {
    await fakeAuth0(this.page, account, accessToken);
    await this.goto();
    await this.signInButton().click();
  }

  // Assertions
  async assertSignedInAs(account: TestAccount) {
    await expect(this.page).toHaveURL(account.home);
    await expect(this.heading()).toHaveText(`Welcome, ${account.firstName}`);
    await expect(this.signedInPerson()).toContainText(account.name);
    await expect(this.signedInPerson()).toContainText(account.roleLabel);
  }
}
