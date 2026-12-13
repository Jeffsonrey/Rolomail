import { Page, expect } from '@playwright/test';

/** Step 3 of placing an order: the pick-up store (ROL-28, Figma NS-S5b and NS-E2). */
export default class PickupStorePage {
  constructor(private readonly page: Page) {}

  // Locators
  heading = () => this.page.getByRole('heading', { level: 1 });
  storeChoice = () => this.page.locator('#pickup-form').getByRole('group');
  store = (name: string) => this.storeChoice().getByRole('radio', { name });
  stores = () => this.storeChoice().getByRole('radio');
  placeOrderButton = (label = 'Place order') => this.page.getByRole('button', { name: label });
  errorBanner = () => this.page.getByTestId('order-error');
  savedMessage = () => this.page.getByTestId('store-saved');

  // Actions
  async goto(orderId: number) {
    await this.page.goto(`/orders/${orderId}/pickup`);
  }

  async choose(name: string) {
    await this.store(name).check();
  }

  async placeOrder(label?: string) {
    await this.placeOrderButton(label).click();
  }

  // Assertions
  async assertStoresInOrder(names: string[]) {
    await expect(this.stores()).toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
      await expect(this.stores().nth(index)).toHaveAccessibleName(new RegExp(name));
    }
  }
}
