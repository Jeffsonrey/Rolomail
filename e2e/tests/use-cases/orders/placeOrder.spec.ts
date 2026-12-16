import { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { expect, startIn, test } from '../../fixtures/pages';

// ROL-29 (RM-ORD-04 Place order) & ROL-94 (RM-OPS-07 Order flow e2e): a Business Client fills in a needs sheet,
// chooses a pick-up store and places the order, and sees the order number. The API is mocked and answers like the
// server; the server rules (own company, BR-01, BR-17, BR-19, placed twice, lock on edits, numbers taken at the same
// time) are covered by OrderNeedsSheetApiTests, OrderApiTests and OrderPlaceApiTests.

const draftId = 31;
const orderNumber = 'ORD-2026-037';
const stores = [
  { id: 1, name: 'L\'Équipeur Brossard', street: '9700 boulevard Leduc, local 5', city: 'Brossard', postalCode: 'J4Y 0B3', phoneNumber: '450-926-1030' },
  { id: 2, name: 'L\'Équipeur Longueuil', street: '825 rue Saint-Laurent Ouest', city: 'Longueuil', postalCode: 'J4K 2V1', phoneNumber: '450-679-3840' },
];
const catalogProducts = [
  {
    id: 4, name: 'Polo shirt', category: 'TOPS', embroideryPlace: 'FRONT_TOP_LEFT', colours: ['Navy', 'Black'],
    description: null, styleNumber: 'NS-4', basePrice: 24, imageUrl: '/api/products/4/image?v=1',
    standardDiscount: 0, active: true,
    sizes: [{ name: 'M', extraPrice: 0, standardClientPrice: 24 }, { name: 'L', extraPrice: 0, standardClientPrice: 24 }],
  },
  {
    id: 5, name: 'Cap', category: 'ACCESSORIES', embroideryPlace: 'BIG_FRONT', colours: ['Black'],
    description: null, styleNumber: 'NS-5', basePrice: 18, imageUrl: '/api/products/5/image?v=1',
    standardDiscount: 0, active: true,
    sizes: [{ name: 'M', extraPrice: 0, standardClientPrice: 18 }, { name: 'L', extraPrice: 0, standardClientPrice: 18 }],
  },
];
const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=', 'base64');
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

/**
 * Answers like the server across the full order flow: active products, no draft until the first product is added,
 * pick-up store selection, and placing the order.
 */
async function fakeFullOrderFlowApi(page: Page) {
  const addedItems: Record<string, unknown>[] = [];
  const chosenStores: (number | null)[] = [];
  const placed: string[] = [];
  let draft: {
    status: 'DRAFT' | 'SUBMITTED';
    pickUpStoreId: number | null;
    items: Record<string, unknown>[];
  } | null = null;

  const order = () => draft && {
    id: draftId,
    status: draft.status,
    orderNumber: draft.status === 'DRAFT' ? null : orderNumber,
    companyId: 1,
    pickUpStoreId: draft.pickUpStoreId,
    itemCount: draft.items.length,
    items: draft.items,
    createdAt: '2026-12-15T10:00:00Z',
    updatedAt: '2026-12-15T10:00:00Z',
    submittedAt: draft.status === 'DRAFT' ? null : '2026-12-15T15:00:00Z',
  };

  await page.route('**/api/products/active', (route) => route.fulfill({ json: catalogProducts }));
  await page.route('**/api/products/*/image*', (route) => route.fulfill({ contentType: 'image/png', body: onePixelPng }));
  await page.route('**/api/stores', (route) => route.fulfill({ json: stores }));
  await page.route('**/api/orders/drafts/current', (route) => (draft?.status === 'DRAFT'
    ? route.fulfill({ json: order() })
    : route.fulfill({ status: 404, json: { code: 'order_not_found', fieldErrors: {} } })));
  await page.route('**/api/orders/drafts', (route) => {
    draft = { status: 'DRAFT', pickUpStoreId: null, items: [] };
    return route.fulfill({ status: 201, json: order() });
  });
  await page.route(`**/api/orders/${draftId}`, (route) => (draft
    ? route.fulfill({ json: order() })
    : route.fulfill({ status: 404, json: { code: 'order_not_found', fieldErrors: {} } })));
  await page.route(`**/api/orders/${draftId}/items`, (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    addedItems.push(body);
    const chosen = catalogProducts.find((product) => product.id === body.productId)!;
    draft!.items.push({
      id: draft!.items.length + 1,
      productId: chosen.id,
      productName: chosen.name,
      category: chosen.category,
      imageUrl: chosen.imageUrl,
      size: body.size,
      colour: body.colour,
      quantity: body.quantity,
      notes: body.notes,
      embroideryPlace: chosen.embroideryPlace,
    });
    return route.fulfill({ status: 201, json: order() });
  });
  await page.route(`**/api/orders/${draftId}/pick-up-store`, (route) => {
    const { storeId } = route.request().postDataJSON() as { storeId: number | null };
    chosenStores.push(storeId);
    draft!.pickUpStoreId = storeId;
    return route.fulfill({ json: order() });
  });
  await page.route(`**/api/orders/${draftId}/place`, (route) => {
    placed.push(route.request().method());
    draft!.status = 'SUBMITTED';
    return route.fulfill({ json: order() });
  });

  return { addedItems, chosenStores, placed };
}

test('the client fills in a needs sheet, chooses a pick-up store and places the order',
  async ({ page, loginPage, needsSheetPage, pickupStorePage, orderPlacedPage }) => {
    const sent = await fakeFullOrderFlowApi(page);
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
