import { Page } from '@playwright/test';

const product = (
  id: number,
  name: string,
  category: string,
  embroideryPlace: string,
  colours: string[],
  basePrice: number,
) => ({
  id,
  name,
  category,
  embroideryPlace,
  colours,
  description: null,
  styleNumber: `NS-${id}`,
  basePrice,
  imageUrl: `/api/products/${id}/image?v=1`,
  standardDiscount: 0,
  active: true,
  sizes: [
    { name: 'M', extraPrice: 0, standardClientPrice: basePrice },
    { name: 'L', extraPrice: 0, standardClientPrice: basePrice },
  ],
});

export const catalogProducts = [
  product(4, 'Polo shirt', 'TOPS', 'FRONT_TOP_LEFT', ['Navy', 'Black'], 24),
  product(5, 'Cap', 'ACCESSORIES', 'BIG_FRONT', ['Black'], 18),
];

export const orderStores = [
  { id: 1, name: "L'Équipeur Brossard", street: '9700 boulevard Leduc, local 5', city: 'Brossard', postalCode: 'J4Y 0B3', phoneNumber: '450-926-1030' },
  { id: 2, name: "L'Équipeur Longueuil", street: '825 rue Saint-Laurent Ouest', city: 'Longueuil', postalCode: 'J4K 2V1', phoneNumber: '450-679-3840' },
];

export const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=',
  'base64',
);

export type OrderFlowOptions = {
  draftId?: number;
  orderNumber?: string;
  inactive?: number[];
};

/**
 * Answers like the server across the full order flow: active products, no draft until the first product is added,
 * pick-up store selection, and placing the order. Products in `inactive` are refused (BR-13), and placing without
 * items or a store is refused with the same 400 codes as the server (order_empty, store_required).
 */
export async function fakeOrderFlowApi(page: Page, options: OrderFlowOptions = {}) {
  const draftId = options.draftId ?? 31;
  const orderNumber = options.orderNumber ?? 'ORD-2026-037';
  const inactive = options.inactive ?? [];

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
  await page.route('**/api/stores', (route) => route.fulfill({ json: orderStores }));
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
    if (inactive.includes(body.productId as number)) {
      return route.fulfill({ status: 400, json: { code: 'product_inactive', fieldErrors: { productId: 'inactive' } } });
    }
    const chosen = catalogProducts.find((item) => item.id === body.productId)!;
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
    if (storeId === null) {
      return route.fulfill({ status: 400, json: { code: 'store_required', fieldErrors: { storeId: 'required' } } });
    }
    draft!.pickUpStoreId = storeId;
    return route.fulfill({ json: order() });
  });
  await page.route(`**/api/orders/${draftId}/place`, (route) => {
    placed.push(route.request().method());
    if (!draft) {
      return route.fulfill({ status: 404, json: { code: 'order_not_found', fieldErrors: {} } });
    }
    if (draft.items.length === 0) {
      return route.fulfill({ status: 400, json: { code: 'order_empty', fieldErrors: { items: 'required' } } });
    }
    if (draft.pickUpStoreId === null) {
      return route.fulfill({ status: 400, json: { code: 'store_required', fieldErrors: { storeId: 'required' } } });
    }
    draft.status = 'SUBMITTED';
    return route.fulfill({ json: order() });
  });

  return { addedItems, chosenStores, placed };
}
