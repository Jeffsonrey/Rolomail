import { test as base } from '@playwright/test';
import ShellPage from '../page-objects/shell.page';

type Pages = {
  shellPage: ShellPage;
};

/** Each test asks for the page objects it needs by name. Add new page objects here. */
export const test = base.extend<Pages>({
  shellPage: async ({ page }, use) => {
    await use(new ShellPage(page));
  },
});

export { expect } from '@playwright/test';
