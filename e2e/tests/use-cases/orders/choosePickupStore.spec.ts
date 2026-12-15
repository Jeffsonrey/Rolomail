import { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { expect, startIn, test } from '../../fixtures/pages';

// ROL-28: a Business Client chooses where to pick up the order (BR-19). The API is mocked with the six
// seeded stores; the server rules (own company, one of the six stores, no store refused) are covered by
// OrderApiTests and StoreApiTests. Since ROL-29 the button also places the order (see placeOrder.spec.ts).

const stores = [
  ['L\'Équipeur Beloeil', '600 boulevard Sir-Wilfrid-Laurier', 'Beloeil'],
  ['L\'Équipeur Boucherville', '582 chemin de Touraine, local 1204', 'Boucherville'],
  ['L\'Équipeur Brossard', '9700 boulevard Leduc, local 5', 'Brossard'],
  ['L\'Équipeur Greenfield Park', '5000 boulevard Taschereau', 'Greenfield Park'],
  ['L\'Équipeur Longueuil', '825 rue Saint-Laurent Ouest, local 71', 'Longueuil'],
  ['L\'Équipeur Saint-Bruno', '1191 boulevard des Promenades', 'Saint-Bruno-de-Montarville'],
].map(([name, street, city], index) => ({
  id: index + 1, name, street, city, postalCode: 'J4Y 0B3', phoneNumber: '450-555-0100',
}));

const draftId = 12;

/**
 * Answers like the server: it keeps a store of the list, refuses no store, and places the draft (ROL-29). Returns the
 * stores it was sent.
 */
async function fakeOrderApi(page: Page) {
  const sent: (number | null)[] = [];
  let pickUpStoreId: number | null = null;
  let orderNumber: string | null = null;
  const draft = () => ({
    id: draftId, status: orderNumber ? 'SUBMITTED' : 'DRAFT', orderNumber, companyId: 1, pickUpStoreId, itemCount: 1,
    items: [], createdAt: '2026-12-12T10:00:00Z', updatedAt: '2026-12-12T10:00:00Z', submittedAt: null,
  });
  await page.route('**/api/stores', (route) => route.fulfill({ json: stores }));
  await page.route(`**/api/orders/${draftId}`, (route) => route.fulfill({ json: draft() }));
  await page.route(`**/api/orders/${draftId}/pick-up-store`, async (route) => {
    const { storeId } = route.request().postDataJSON() as { storeId: number | null };
    sent.push(storeId);
    if (storeId === null) {
      await route.fulfill({ status: 400, json: { code: 'store_required', fieldErrors: { storeId: 'required' } } });
      return;
    }
    pickUpStoreId = storeId;
    await route.fulfill({ json: draft() });
  });
  await page.route(`**/api/orders/${draftId}/place`, async (route) => {
    orderNumber = 'ORD-2026-001';
    await route.fulfill({ json: draft() });
  });
  return sent;
}

test('the client chooses one of the six stores and the order keeps it', async ({ page, loginPage, pickupStorePage }) => {
  const sent = await fakeOrderApi(page);
  await loginPage.signInAs(accounts.client);
  await loginPage.assertSignedInAs(accounts.client);

  await pickupStorePage.goto(draftId);

  await expect(pickupStorePage.heading()).toHaveText('Pickup at a store');
  await pickupStorePage.assertStoresInOrder(stores.map((store) => store.name));
  await expect(pickupStorePage.storeChoice()).not.toContainText('9700 boulevard Leduc');

  await pickupStorePage.choose('L\'Équipeur Brossard');
  await pickupStorePage.placeOrder();

  await expect(page).toHaveURL(`/orders/${draftId}/placed`);
  await expect(page.getByTestId('placed-store')).toHaveText('L\'Équipeur Brossard');
  expect(sent).toEqual([3]);
});

test('without a store, the order is refused with a message', async ({ page, loginPage, pickupStorePage }) => {
  const sent = await fakeOrderApi(page);
  await loginPage.signInAs(accounts.client);
  await loginPage.assertSignedInAs(accounts.client);
  await pickupStorePage.goto(draftId);
  await expect(pickupStorePage.stores()).toHaveCount(6);

  await pickupStorePage.placeOrder();

  await expect(pickupStorePage.errorBanner()).toBeVisible();
  await expect(pickupStorePage.errorBanner()).toContainText('Order not placed');
  await expect(pickupStorePage.errorBanner()).toContainText('Choose a store');
  await expect(pickupStorePage.storeChoice()).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toEqual([]);

  await pickupStorePage.choose('L\'Équipeur Longueuil');
  await expect(pickupStorePage.errorBanner()).toHaveCount(0);
});

test('the store choice and its message are in French too', async ({ page, loginPage, pickupStorePage }) => {
  await fakeOrderApi(page);
  await startIn(page, 'fr');
  await loginPage.signInAs(accounts.client);
  await expect(page).toHaveURL(accounts.client.home);
  await pickupStorePage.goto(draftId);

  await expect(pickupStorePage.heading()).toHaveText('Ramassage en magasin');
  await expect(pickupStorePage.storeChoice()).toContainText('Où ramassez-vous votre commande ?');

  await pickupStorePage.placeOrder('Passer la commande');
  await expect(pickupStorePage.errorBanner()).toContainText('Commande non passée');
  await expect(pickupStorePage.errorBanner()).toContainText('Choisissez un magasin');

  await pickupStorePage.choose('L\'Équipeur Beloeil');
  await pickupStorePage.placeOrder('Passer la commande');
  await expect(page.getByTestId('placed-store')).toHaveText('L\'Équipeur Beloeil');
});
