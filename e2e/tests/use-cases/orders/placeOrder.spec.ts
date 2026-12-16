import { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { expect, startIn, test } from '../../fixtures/pages';

// ROL-29 (RM-ORD-04 Place order): a Business Client places a draft with an item and a pick-up store and sees the
// order number. ROL-94 extends this file. The API is mocked and answers like the server; the server rules (own
// company, BR-01, BR-17, BR-19, placed twice, lock on edits, numbers taken at the same time) are covered by
// OrderPlaceApiTests.

const draftId = 31;
const orderNumber = 'ORD-2026-037';
const stores = [
  { id: 1, name: 'L\'Équipeur Brossard', street: '9700 boulevard Leduc, local 5', city: 'Brossard', postalCode: 'J4Y 0B3', phoneNumber: '450-926-1030' },
  { id: 2, name: 'L\'Équipeur Longueuil', street: '825 rue Saint-Laurent Ouest', city: 'Longueuil', postalCode: 'J4K 2V1', phoneNumber: '450-679-3840' },
];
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
  await page.route('**/api/stores', (route) => route.fulfill({ json: stores }));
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
