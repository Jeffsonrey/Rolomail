import { Page } from '@playwright/test';

/** The confirmation once the order is placed, with its order number (ROL-29, Figma NS-S6b). */
export default class OrderPlacedPage {
  constructor(private readonly page: Page) {}

  // Locators
  heading = () => this.page.getByRole('heading', { level: 1 });
  submittedNotice = () => this.page.getByTestId('order-placed');
  items = () => this.page.getByTestId('placed-items');
  store = () => this.page.getByTestId('placed-store');
  currentStatus = () => this.page.getByRole('list', { name: /Order status|Statut de la commande/ }).locator('[aria-current="step"]');
  startAnotherOrder = (label = 'Start another order') => this.page.getByRole('link', { name: label });

  // Actions
  async goto(orderId: number) {
    await this.page.goto(`/orders/${orderId}/placed`);
  }
}
