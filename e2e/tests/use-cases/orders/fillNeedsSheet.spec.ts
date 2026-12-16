import { accounts } from '../../fixtures/accounts';
import { fakeOrderFlowApi } from '../../fixtures/fake-order-api';
import { expect, startIn, test } from '../../fixtures/pages';

// ROL-74: a Business Client adds products to the needs sheet and reopens it. The API is mocked and answers like
// the server; the server rules (own company, BR-13, BR-20, size, colour, limits) are covered by OrderNeedsSheetApiTests.

const draftId = 21;

test('the client adds products to the needs sheet and reopens it', async ({ page, loginPage, needsSheetPage }) => {
  const { addedItems: sent } = await fakeOrderFlowApi(page, { draftId });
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
  const { addedItems: sent } = await fakeOrderFlowApi(page, { draftId, inactive: [4] });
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
  const { addedItems: sent } = await fakeOrderFlowApi(page, { draftId });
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
  await fakeOrderFlowApi(page, { draftId });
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
