import { Page } from '@playwright/test';
import { TestAccount, accounts } from '../fixtures/accounts';

/**
 * The pages the accessibility audit checks (ROL-95). To audit a new page, add one line here,
 * and if the page calls a new API, add its sample answer to fakeApi below.
 * Not built yet: the other order steps (place order, ROL-29).
 */
export type AuditedPage = { name: string; path: string; account?: TestAccount };

export const auditedPages: AuditedPage[] = [
  { name: 'Login', path: '/login' },
  { name: 'Request an account', path: '/request-account' },
  { name: 'Forgot password', path: '/forgot-password' },
  { name: 'Job board', path: '/embroidery/jobs', account: accounts.embroidery },
  { name: 'Sales home', path: '/sales', account: accounts.sales },
  { name: 'Company information', path: '/business-client/company', account: accounts.client },
  { name: 'Product catalog', path: '/products', account: accounts.sales },
  { name: 'Product form (new)', path: '/products/new', account: accounts.sales },
  { name: 'Product form (edit)', path: '/products/1/edit', account: accounts.sales },
  { name: 'Client list', path: '/clients', account: accounts.sales },
  { name: 'Client form (new)', path: '/clients/new', account: accounts.sales },
  { name: 'Client form (edit)', path: '/clients/1', account: accounts.sales },
  { name: 'Account list', path: '/admin/accounts', account: accounts.admin },
  { name: 'Create account', path: '/admin/accounts/new', account: accounts.admin },
  { name: 'Account detail', path: '/admin/accounts/1', account: accounts.admin },
  { name: 'Estimate', path: '/orders/1/estimate', account: accounts.sales },
  { name: 'Pick-up store', path: '/orders/1/pickup', account: accounts.client },
  { name: 'New order', path: '/orders/new', account: accounts.client },
  { name: 'Needs sheet', path: '/orders/draft', account: accounts.client },
  { name: 'Order placed', path: '/orders/2/placed', account: accounts.client },
];

const product = {
  id: 1, name: 'Work jacket', styleNumber: 'WJ-100', category: 'Jackets', basePrice: 89.99,
  imageUrl: '/api/products/1/image', embroideryPlace: 'Left chest',
  sizes: [{ name: 'M', extraPrice: 0, standardClientPrice: 89.99 }, { name: 'XL', extraPrice: 5, standardClientPrice: 94.99 }],
  colours: ['Navy', 'Black'], standardDiscount: 10, active: true,
};

const client = {
  id: 1, companyName: 'Construction Rive-Sud', contactName: 'Luc Martin', email: 'luc@rivesud.test',
  phoneNumber: '450-555-0100', street: '100 Rue Principale', city: 'Longueuil', province: 'QC',
  postalCode: 'J4H 1A1', description: 'Yearly uniform order', priceLevel: 'STANDARD', approvedCredit: 5000,
  latitude: 45.53, longitude: -73.51, geocodingWarning: false,
};

const account = {
  id: 1, name: 'Marc Tremblay', email: 'sales@rolomail.test', role: 'SALES_REPRESENTATIVE', active: true,
  clientId: null, companyName: null,
  history: [{ occurredAt: '2026-12-01T14:00:00Z', actorEmail: 'admin@rolomail.test', action: 'ACCOUNT_CREATED', details: null }],
};

export const embroideryJobs = [{
  id: 1042, client: 'ABC Construction', product: 'Polo', quantity: 30, size: 'L',
  status: 'PENDING', receivedAt: '2026-11-03T15:00:00Z', place: 'FRONT_TOP_LEFT',
  stitchText: 'ABC', logoPreview: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32"%3E%3Ctext y="22"%3EABC%3C/text%3E%3C/svg%3E',
}];
const estimate = {
  id: 1, orderId: 1, companyName: 'Construction Rive-Sud', status: 'DRAFT',
  lines: [
    { id: 1, type: 'PRODUCT', description: 'Work jacket (M)', quantity: 10, unitPrice: 89.99, discountPercent: 10, lineTotal: 899.9 },
    { id: 2, type: 'EMBROIDERY', description: 'Embroidery', quantity: 10, unitPrice: 0, discountPercent: 10, lineTotal: 0 },
  ],
  subtotal: 899.9, productDiscountPercent: 10, productDiscountAmount: 89.99, embroideryDiscountPercent: 10,
  embroideryDiscountAmount: 0, subtotalAfterDiscounts: 809.91, gstAmount: 40.5, qstAmount: 80.79, totalAmount: 931.2,
  createdAt: '2026-12-13T15:00:00Z',
};

const draft = {
  id: 1, status: 'DRAFT', companyId: 1, pickUpStoreId: null, itemCount: 1,
  items: [{
    id: 1, productId: 1, productName: 'Work jacket', category: 'OUTERWEAR', imageUrl: '/api/products/1/image',
    size: 'M', colour: 'Navy', quantity: 10, notes: 'Logo 8 cm wide', embroideryPlace: 'FRONT_TOP_LEFT',
  }],
  createdAt: '2026-12-12T10:00:00Z', updatedAt: '2026-12-12T10:00:00Z',
};

const placedOrder = {
  ...draft, id: 2, status: 'SUBMITTED', orderNumber: 'ORD-2026-037', pickUpStoreId: 2,
  submittedAt: '2026-12-15T15:00:00Z',
};

/** One sample answer per API the audited pages call, so each page shows real content. */
const answers: [RegExp, unknown][] = [
  [/^\/api\/embroidery\/jobs$/, embroideryJobs],
  [/^\/api\/products\/\d+\/image$/, 'image'],
  [/^\/api\/products(\/active|\/search)?$/, [product, { ...product, id: 2, name: 'Safety vest', active: false }]],
  [/^\/api\/products\/\d+$/, product],
  [/^\/api\/clients\/\d+\/users$/, [{ name: 'Julie Tremblay', email: 'client@rolomail.test' }]],
  [/^\/api\/clients$/, [client, { ...client, id: 2, companyName: 'Police de Brossard' }]],
  [/^\/api\/clients\/\d+$/, client],
  [/^\/api\/clients\/me\/contact$/, {
    id: client.id, version: '0:0', companyName: client.companyName, contactName: client.contactName,
    email: client.email, phoneNumber: client.phoneNumber, street: client.street, city: client.city,
    province: client.province, postalCode: client.postalCode, geocodingWarning: false,
  }],
  [/^\/api\/accounts\/companies$/, [{ id: 1, name: 'Construction Rive-Sud' }]],
  [/^\/api\/accounts$/, [account, { ...account, id: 2, name: 'Julie Tremblay', email: 'client@rolomail.test', role: 'BUSINESS_CLIENT', clientId: 1 }]],
  [/^\/api\/accounts\/\d+$/, account],
  [/^\/api\/orders\/\d+\/estimate$/, estimate],
  [/^\/api\/stores$/, [
    { id: 1, name: 'L\'Équipeur Brossard', street: '9700 boulevard Leduc, local 5', city: 'Brossard', postalCode: 'J4Y 0B3', phoneNumber: '450-926-1030' },
    { id: 2, name: 'L\'Équipeur Longueuil', street: '825 rue Saint-Laurent Ouest, local 71', city: 'Longueuil', postalCode: 'J4K 2V1', phoneNumber: '450-679-3840' },
  ]],
  [/^\/api\/orders\/2$/, placedOrder],
  [/^\/api\/orders\/(\d+|drafts\/current)$/, draft],
];

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=',
  'base64',
);

/**
 * Answers the API calls with the samples above. Call it before signing in, so /api/me stays the fake Auth0's.
 * Returns the calls it had no sample for, so the test can make sure the page showed real content.
 */
export async function fakeApi(page: Page): Promise<string[]> {
  const unanswered: string[] = [];
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const answer = answers.find(([pattern]) => pattern.test(path));
    if (!answer) {
      unanswered.push(`${route.request().method()} ${path}`);
      await route.fulfill({ status: 404, json: {} });
    } else if (answer[1] === 'image') {
      await route.fulfill({ contentType: 'image/png', body: onePixelPng });
    } else {
      await route.fulfill({ json: answer[1] });
    }
  });
  return unanswered;
}
