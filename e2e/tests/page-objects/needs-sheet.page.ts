import { Page, expect } from '@playwright/test';

/**
 * Steps 1 and 2 of placing an order (ROL-74): choose products in the Add product window (Figma NS-S1, NS-S2) and
 * check the needs sheet (NS-S4, NS-E1).
 */
export default class NeedsSheetPage {
  constructor(private readonly page: Page) {}

  // Locators
  heading = () => this.page.getByRole('heading', { level: 1 });
  productCard = (name: string) => this.page.getByTestId('product-card').filter({ hasText: name });
  reviewButton = () => this.page.getByTestId('review-needs-sheet');
  addedMessage = () => this.page.getByTestId('item-added');
  window = () => this.page.getByRole('dialog');
  windowPlace = () => this.window().getByTestId('embroidery-place');
  windowError = () => this.window().getByTestId('add-error');
  items = () => this.page.getByTestId('needs-sheet-item');
  emptySheet = () => this.page.getByTestId('empty-needs-sheet');

  // Actions
  async gotoNewOrder() {
    await this.page.goto('/orders/new');
  }

  async gotoNeedsSheet() {
    await this.page.goto('/orders/draft');
  }

  async openAddWindow(product: string, button = 'Add to needs sheet') {
    await this.productCard(product).getByRole('button', { name: button }).click();
    await expect(this.window()).toBeVisible();
  }

  async fillItem(item: { size: string; colour?: string; quantity: string; notes?: string },
      labels = { size: 'Size', colour: 'Colour', quantity: 'Quantity', notes: 'Notes (optional)' }) {
    await this.window().getByLabel(labels.size).selectOption(item.size);
    if (item.colour) {
      await this.window().getByLabel(labels.colour).selectOption(item.colour);
    }
    await this.window().getByLabel(labels.quantity).fill(item.quantity);
    if (item.notes) {
      await this.window().getByLabel(labels.notes).fill(item.notes);
    }
  }

  async confirmAdd(button = 'Add to needs sheet') {
    await this.window().getByRole('button', { name: button }).click();
  }

  // Assertions
  async assertItem(index: number, facts: string[]) {
    const values = this.items().nth(index).locator('dd');
    await expect(values).toHaveText(facts);
  }
}
