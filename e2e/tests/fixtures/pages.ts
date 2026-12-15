import { Page, test as base } from '@playwright/test';
import LoginPage from '../page-objects/login.page';
import NeedsSheetPage from '../page-objects/needs-sheet.page';
import OrderPlacedPage from '../page-objects/order-placed.page';
import PickupStorePage from '../page-objects/pickup-store.page';
import ShellPage from '../page-objects/shell.page';

type Pages = {
  shellPage: ShellPage;
  loginPage: LoginPage;
  pickupStorePage: PickupStorePage;
  needsSheetPage: NeedsSheetPage;
  orderPlacedPage: OrderPlacedPage;
};

/** Each test asks for the page objects it needs by name. Add new page objects here. */
export const test = base.extend<Pages>({
  shellPage: async ({ page }, use) => {
    await use(new ShellPage(page));
  },
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  pickupStorePage: async ({ page }, use) => {
    await use(new PickupStorePage(page));
  },
  needsSheetPage: async ({ page }, use) => {
    await use(new NeedsSheetPage(page));
  },
  orderPlacedPage: async ({ page }, use) => {
    await use(new OrderPlacedPage(page));
  },
});

/** Starts the test in this language, whatever the browser language is. Switching later still works. */
export async function startIn(page: Page, language: 'en' | 'fr') {
  await page.addInitScript((lang) => {
    if (!sessionStorage.getItem('e2e-started')) {
      sessionStorage.setItem('e2e-started', 'yes');
      localStorage.setItem('rolomail.language', lang);
    }
  }, language);
}

export { expect } from '@playwright/test';
