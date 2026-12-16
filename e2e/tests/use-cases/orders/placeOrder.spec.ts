import { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { fakeOrderFlowApi, orderStores } from '../../fixtures/fake-order-api';
import { expect, startIn, test } from '../../fixtures/pages';

// ROL-29 (RM-ORD-04 Place order) & ROL-94 (RM-OPS-07 Order flow e2e): a Business Client fills in a needs sheet,
// chooses a pick-up store and places the order, and sees the order number. The API is mocked and answers like the
// server; the server rules (own company, BR-01, BR-17, BR-19, placed twice, lock on edits, numbers taken at the same
// time) are covered by OrderNeedsSheetApiTests, OrderApiTests and OrderPlaceApiTests.

const draftId = 31;
const orderNumber = 'ORD-2026-037';
const polo = {
  id: 1, productId: 4, productName: 'Polo shirt', category: 'TOPS', imageUrl: '/api/products/4/image?v=1', size: 'L',
  colour: 'Navy', quantity: 15, notes: null, embroideryPlace: 'FRONT_TOP_LEFT',
};

/**
 * Answers like the server for one draft with a store already chosen. `items` decides BR-01: without items, placing
 * is refused with order_empty. Returns how many times the order was placed.
 */
async function fakeOrderApi(page: Page, items = [polo]) {
  const placed: string[] = [];
  let status = 'DRAFT';
  const order = () => ({
    id: draftId, status, orderNumber: status === 'DRAFT' ? null : orderNumber, companyId: 1, pickUpStoreId: 2,
    itemCount: items.length, items, createdAt: '2026-12-15T10:00:00Z', updatedAt: '2026-12-15T10:00:00Z',
    submittedAt: status === 'DRAFT' ? null : '2026-12-15T15:00:00Z',
  });
  await page.route('**/api/stores', (route) => route.fulfill({ json: orderStores }));
  await page.route(`**/api/orders/${draftId}`, (route) => route.fulfill({ json: order() }));
  await page.route(`**/api/orders/${draftId}/pick-up-store`, (route) => route.fulfill({ json: order() }));
  await page.route(`**/api/orders/${draftId}/place`, async (route) => {
    placed.push(route.request().method());
    if (items.length === 0) {
      await route.fulfill({ status: 400, json: { code: 'order_empty', fieldErrors: { items: 'required' } } });
      return;
    }
    status = 'SUBMITTED';
    await route.fulfill({ json: order() });
  });
  return placed;
}

test('a draft with an item and a store is placed and the confirmation shows the order number',
  async ({ page, loginPage, pickupStorePage, orderPlacedPage }) => {
    const placed = await fakeOrderApi(page);
    await loginPage.signInAs(accounts.client);
    await loginPage.assertSignedInAs(accounts.client);
    await pickupStorePage.goto(draftId);
    await expect(pickupStorePage.store('L\'Équipeur Longueuil')).toBeChecked();

    await pickupStorePage.placeOrder();

    await expect(page).toHaveURL(`/orders/${draftId}/placed`);
    await expect(orderPlacedPage.heading()).toHaveText(`Order ${orderNumber} placed`);
    await expect(orderPlacedPage.submittedNotice()).toContainText('Order submitted');
    await expect(orderPlacedPage.submittedNotice()).toContainText(`${orderNumber} is Submitted and can no longer be changed.`);
    await expect(orderPlacedPage.currentStatus()).toHaveText('Submitted');
    await expect(orderPlacedPage.items()).toContainText('15 × Polo shirt');
    await expect(orderPlacedPage.store()).toHaveText('L\'Équipeur Longueuil');
    expect(placed).toEqual(['POST']);

    // The placed order can no longer be changed: its pick-up step opens the confirmation again.
    await pickupStorePage.goto(draftId);
    await expect(page).toHaveURL(`/orders/${draftId}/placed`);
    await expect(orderPlacedPage.heading()).toHaveText(`Order ${orderNumber} placed`);
    await expect(orderPlacedPage.startAnotherOrder()).toHaveAttribute('href', '/orders/new');
  });

test('a draft without items is refused with a message (BR-01)', async ({ page, loginPage, pickupStorePage }) => {
  await fakeOrderApi(page, []);
  await loginPage.signInAs(accounts.client);
  await loginPage.assertSignedInAs(accounts.client);
  await pickupStorePage.goto(draftId);

  await pickupStorePage.placeOrder();

  await expect(pickupStorePage.errorBanner()).toContainText('Order not placed');
  await expect(pickupStorePage.errorBanner()).toContainText('Your needs sheet is empty.');
  await expect(page).toHaveURL(`/orders/${draftId}/pickup`);
});

test('the confirmation is in French too', async ({ page, loginPage, pickupStorePage, orderPlacedPage }) => {
  await fakeOrderApi(page);
  await startIn(page, 'fr');
  await loginPage.signInAs(accounts.client);
  await expect(page).toHaveURL(accounts.client.home);
  await pickupStorePage.goto(draftId);

  await pickupStorePage.placeOrder('Passer la commande');

  await expect(orderPlacedPage.heading()).toHaveText(`Commande ${orderNumber} passée`);
  await expect(orderPlacedPage.submittedNotice()).toContainText('Commande soumise');
  await expect(orderPlacedPage.submittedNotice()).toContainText(`${orderNumber} est Soumise et ne peut plus être modifiée.`);
  await expect(orderPlacedPage.currentStatus()).toHaveText('Soumise');
  await expect(orderPlacedPage.startAnotherOrder('Commencer une autre commande')).toBeVisible();
});

test('the client fills in a needs sheet, chooses a pick-up store and places the order',
  async ({ page, loginPage, needsSheetPage, pickupStorePage, orderPlacedPage }) => {
    const sent = await fakeOrderFlowApi(page, { draftId, orderNumber });
    await loginPage.signInAs(accounts.client);
    await loginPage.assertSignedInAs(accounts.client);

    // Step 1: start a new order and fill in the needs sheet.
    await page.getByRole('navigation').getByRole('link', { name: 'New order' }).click();
    await expect(needsSheetPage.heading()).toHaveText('New order');
    await expect(needsSheetPage.reviewButton()).toContainText('Review needs sheet (0)');

    await needsSheetPage.openAddWindow('Polo shirt');
    await needsSheetPage.fillItem({ size: 'L', colour: 'Navy', quantity: '15', notes: 'Logo 8 cm wide' });
    await needsSheetPage.confirmAdd();
    await expect(needsSheetPage.addedMessage()).toContainText('Polo shirt was added to your needs sheet.');
    await expect(needsSheetPage.reviewButton()).toContainText('Review needs sheet (1)');

    await needsSheetPage.openAddWindow('Cap');
    await needsSheetPage.fillItem({ size: 'M', colour: 'Black', quantity: '25' });
    await needsSheetPage.confirmAdd();
    await expect(needsSheetPage.reviewButton()).toContainText('Review needs sheet (2)');

    // Step 2: review the needs sheet and continue to pickup.
    await needsSheetPage.reviewButton().click();
    await expect(page).toHaveURL('/orders/draft');
    await expect(needsSheetPage.heading()).toHaveText('Your needs sheet');
    await needsSheetPage.assertItem(0, ['Polo shirt', 'Navy', 'L', '15', 'Front top left', 'Logo 8 cm wide']);
    await needsSheetPage.assertItem(1, ['Cap', 'Black', 'M', '25', 'Big front']);
    await page.getByRole('link', { name: 'Continue to pickup' }).click();

    // Step 3: choose a pick-up store and place the order.
    await expect(page).toHaveURL(`/orders/${draftId}/pickup`);
    await expect(pickupStorePage.heading()).toHaveText('Pickup at a store');
    await pickupStorePage.choose('L\'Équipeur Brossard');
    await pickupStorePage.placeOrder();

    // Confirmation: order number, status, items and chosen store.
    await expect(page).toHaveURL(`/orders/${draftId}/placed`);
    await expect(orderPlacedPage.heading()).toHaveText(`Order ${orderNumber} placed`);
    await expect(orderPlacedPage.submittedNotice()).toContainText('Order submitted');
    await expect(orderPlacedPage.submittedNotice()).toContainText(`${orderNumber} is Submitted and can no longer be changed.`);
    await expect(orderPlacedPage.currentStatus()).toHaveText('Submitted');
    await expect(orderPlacedPage.items()).toContainText('15 × Polo shirt');
    await expect(orderPlacedPage.items()).toContainText('25 × Cap');
    await expect(orderPlacedPage.store()).toHaveText('L\'Équipeur Brossard');
    await expect(orderPlacedPage.startAnotherOrder()).toHaveAttribute('href', '/orders/new');

    expect(sent.addedItems).toEqual([
      { productId: 4, size: 'L', colour: 'Navy', quantity: 15, notes: 'Logo 8 cm wide' },
      { productId: 5, size: 'M', colour: 'Black', quantity: 25, notes: null },
    ]);
    expect(sent.chosenStores).toEqual([1]);
    expect(sent.placed).toEqual(['POST']);
  });
