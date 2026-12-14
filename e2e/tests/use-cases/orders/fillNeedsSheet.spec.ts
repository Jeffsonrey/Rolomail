import { Page } from '@playwright/test';
import { accounts } from '../../fixtures/accounts';
import { expect, startIn, test } from '../../fixtures/pages';

// ROL-74: a Business Client adds products to the needs sheet and reopens it. The API is mocked and answers like
// the server; the server rules (own company, BR-13, BR-20, size, colour, limits) are covered by OrderNeedsSheetApiTests.

const product = (id: number, name: string, category: string, embroideryPlace: string, colours: string[]) => ({
  id, name, category, embroideryPlace, colours, description: null, styleNumber: `NS-${id}`, basePrice: 24,
  imageUrl: `/api/products/${id}/image?v=1`, standardDiscount: 0, active: true,
  sizes: [{ name: 'M', extraPrice: 0, standardClientPrice: 24 }, { name: 'L', extraPrice: 0, standardClientPrice: 24 }],
});
const polo = product(4, 'Polo shirt', 'TOPS', 'FRONT_TOP_LEFT', ['Navy', 'Black']);
const cap = product(5, 'Cap', 'ACCESSORIES', 'BIG_FRONT', ['Black']);
const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=', 'base64');

type Sent = Record<string, unknown>;

/**
 * Answers like the server: no draft until the first product, a draft that keeps its lines, the place taken from the
 * product. Products in `inactive` are refused (BR-13), as if they were switched off after the list was loaded.
 */
async function fakeOrderApi(page: Page, inactive: number[] = []) {
  const sent: Sent[] = [];
  let draft: { id: number; items: Sent[] } | null = null;
  const answer = () => draft && {
    id: draft.id, status: 'DRAFT', companyId: 1, pickUpStoreId: null, itemCount: draft.items.length,
    items: draft.items, createdAt: '2026-12-14T10:00:00Z', updatedAt: '2026-12-14T10:00:00Z',
  };
  await page.route('**/api/products/active', (route) => route.fulfill({ json: [cap, polo] }));
  await page.route('**/api/products/*/image*', (route) => route.fulfill({ contentType: 'image/png', body: onePixelPng }));
  await page.route('**/api/orders/drafts/current', (route) => draft
    ? route.fulfill({ json: answer() })
    : route.fulfill({ status: 404, json: { code: 'order_not_found', fieldErrors: {} } }));
  await page.route('**/api/orders/drafts', (route) => {
    draft = { id: 21, items: [] };
    return route.fulfill({ status: 201, json: answer() });
  });
  await page.route('**/api/orders/21/items', (route) => {
    const body = route.request().postDataJSON() as Sent;
    sent.push(body);
    if (inactive.includes(body.productId as number)) {
      return route.fulfill({ status: 400, json: { code: 'product_inactive', fieldErrors: { productId: 'inactive' } } });
    }
    const chosen = [polo, cap].find((item) => item.id === body.productId)!;
    draft!.items.push({
      id: draft!.items.length + 1, productId: chosen.id, productName: chosen.name, category: chosen.category,
      imageUrl: chosen.imageUrl, size: body.size, colour: body.colour, quantity: body.quantity, notes: body.notes,
      embroideryPlace: chosen.embroideryPlace,
    });
    return route.fulfill({ status: 201, json: answer() });
  });
  return sent;
}

test('the client adds products to the needs sheet and reopens it', async ({ page, loginPage, needsSheetPage }) => {
  const sent = await fakeOrderApi(page);
  await loginPage.signInAs(accounts.client);
  await loginPage.assertSignedInAs(accounts.client);

  await page.getByRole('navigation').getByRole('link', { name: 'New order' }).click();
  await expect(needsSheetPage.heading()).toHaveText('New order');
  await expect(needsSheetPage.reviewButton()).toContainText('Review needs sheet (0)');

  // Criteria 1 and 2: size, colour, quantity and notes; the place is shown and cannot be changed (BR-20).
  await needsSheetPage.openAddWindow('Polo shirt');
  await expect(needsSheetPage.windowPlace()).toHaveText("Front top left, set by L'Équipeur");
  await expect(needsSheetPage.window().getByRole('img', { name: 'Embroidery place: Front top left' })).toBeVisible();
  await expect(needsSheetPage.window().getByRole('combobox')).toHaveCount(2);
  await expect(needsSheetPage.window().getByRole('textbox')).toHaveCount(1);
  await needsSheetPage.fillItem({ size: 'L', colour: 'Navy', quantity: '15', notes: 'Logo 8 cm wide' });
  await needsSheetPage.confirmAdd();

  await expect(needsSheetPage.window()).toHaveCount(0);
  await expect(needsSheetPage.addedMessage()).toContainText('Polo shirt was added to your needs sheet.');
  await expect(needsSheetPage.reviewButton()).toContainText('Review needs sheet (1)');

  await needsSheetPage.openAddWindow('Cap');
  await needsSheetPage.fillItem({ size: 'M', colour: 'Black', quantity: '25' });
  await needsSheetPage.confirmAdd();
  await expect(needsSheetPage.reviewButton()).toContainText('Review needs sheet (2)');
  expect(sent).toEqual([
    { productId: 4, size: 'L', colour: 'Navy', quantity: 15, notes: 'Logo 8 cm wide' },
    { productId: 5, size: 'M', colour: 'Black', quantity: 25, notes: null },
  ]);

  await needsSheetPage.reviewButton().click();
  await expect(needsSheetPage.heading()).toHaveText('Your needs sheet');
  await needsSheetPage.assertItem(0, ['Polo shirt', 'Navy', 'L', '15', 'Front top left', 'Logo 8 cm wide']);
  await needsSheetPage.assertItem(1, ['Cap', 'Black', 'M', '25', 'Big front']);

  // The draft is reopened later, as it was left.
  await page.reload();
  await expect(needsSheetPage.items()).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Continue to pickup' })).toHaveAttribute('href', '/orders/21/pickup');
});

test('an inactive product is refused and nothing is added', async ({ page, loginPage, needsSheetPage }) => {
  const sent = await fakeOrderApi(page, [4]);
  await loginPage.signInAs(accounts.client);
  await loginPage.assertSignedInAs(accounts.client);
  await needsSheetPage.gotoNewOrder();

  await needsSheetPage.openAddWindow('Polo shirt');
  await needsSheetPage.fillItem({ size: 'L', colour: 'Navy', quantity: '3' });
  await needsSheetPage.confirmAdd();

  await expect(needsSheetPage.windowError()).toContainText('This product is no longer available.');
  expect(sent).toHaveLength(1);
  await needsSheetPage.window().getByRole('button', { name: 'Cancel' }).click();
  await expect(needsSheetPage.reviewButton()).toContainText('Review needs sheet (0)');

  await needsSheetPage.gotoNeedsSheet();
  await expect(needsSheetPage.emptySheet()).toContainText('Your needs sheet is empty.');
});

test('a wrong quantity is refused before anything is sent', async ({ page, loginPage, needsSheetPage }) => {
  const sent = await fakeOrderApi(page);
  await loginPage.signInAs(accounts.client);
  await loginPage.assertSignedInAs(accounts.client);
  await needsSheetPage.gotoNewOrder();

  await needsSheetPage.openAddWindow('Polo shirt');
  await needsSheetPage.fillItem({ size: 'L', colour: 'Navy', quantity: '0' });
  await needsSheetPage.confirmAdd();

  await expect(needsSheetPage.window().getByLabel('Quantity')).toHaveAttribute('aria-invalid', 'true');
  await expect(needsSheetPage.window()).toContainText('Enter a whole number from 1 to 9999.');
  expect(sent).toEqual([]);
});

test('the needs sheet works in French too', async ({ page, loginPage, needsSheetPage }) => {
  await fakeOrderApi(page);
  await startIn(page, 'fr');
  await loginPage.signInAs(accounts.client);
  await expect(page).toHaveURL(accounts.client.home);
  await needsSheetPage.gotoNeedsSheet();
  await expect(needsSheetPage.emptySheet()).toContainText('Votre fiche de besoins est vide.');

  await needsSheetPage.gotoNewOrder();
  await expect(needsSheetPage.heading()).toHaveText('Nouvelle commande');
  await needsSheetPage.openAddWindow('Polo shirt', 'Ajouter à la fiche de besoins');
  await expect(needsSheetPage.windowPlace()).toHaveText("Haut avant gauche, fixé par L'Équipeur");
  await needsSheetPage.fillItem({ size: 'L', colour: 'Navy', quantity: '15' },
    { size: 'Taille', colour: 'Couleur', quantity: 'Quantité', notes: 'Notes (facultatif)' });
  await needsSheetPage.confirmAdd('Ajouter à la fiche de besoins');
  await expect(needsSheetPage.reviewButton()).toContainText('Voir la fiche de besoins (1)');
});
