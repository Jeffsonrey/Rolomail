import { accounts } from '../../fixtures/accounts';
import { test, expect } from '../../fixtures/pages';

// Products are for signed-in sales representatives (ROL-12), so each test signs in first.

test('creates a cap and updates it as a boot with custom sizes and embroidery places', async ({ page, loginPage }) => {
  let product: {
    id: number;
    name: string;
    styleNumber: string;
    category: string;
    basePrice: number;
    imageUrl: string;
    embroideryPlace: string;
    sizes: { name: string; extraPrice: number }[];
    colours: string[];
    standardDiscount: number;
    active: boolean;
  } | null = null;

  await page.route('**/*', async (route) => {
    const request = route.request();
    if (!request.url().includes('/api/products')) {
      await route.continue();
      return;
    }
    if (request.url().includes('/image')) {
      await route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=',
          'base64',
        ),
      });
    } else if (request.method() === 'POST') {
      const { imageDataUrl: _imageDataUrl, ...input } = request.postDataJSON();
      product = { id: 1, active: true, ...input, imageUrl: '/api/products/1/image?v=1' };
      await route.fulfill({ status: 201, json: product });
    } else if (request.method() === 'PUT') {
      const { imageDataUrl, ...changes } = request.postDataJSON();
      product = {
        ...product!,
        ...changes,
        ...(imageDataUrl ? { imageUrl: '/api/products/1/image?v=2' } : {}),
      };
      await route.fulfill({ json: product });
    } else if (request.url().endsWith('/api/products/1')) {
      await route.fulfill({ json: product });
    } else {
      await route.fulfill({ json: product ? [product] : [] });
    }
  });

  await loginPage.signInAs(accounts.sales);
  await loginPage.assertSignedInAs(accounts.sales);
  await page.goto('/products');
  await page.getByRole('link', { name: 'Add product' }).click();
  await page.locator('#name').fill('Baseball cap');
  await expect(page.locator('#name')).toHaveValue('Baseball cap');
  await page.getByLabel('Style number').fill('CAP-101');
  await page.getByLabel('Category').selectOption('ACCESSORIES');
  await page.getByLabel('Base price (CAD)').fill('24.00');
  await page.locator('#custom-size').fill('One size');
  await page.getByRole('button', { name: 'Add size' }).click();
  await page.getByLabel('Colours').fill('Black');
  await page.getByLabel(/Extra price/).fill('0');
  await page.getByLabel('Standard discount (%)').fill('10');
  await page.getByLabel('Embroidery place').selectOption('BIG_FRONT');
  await page.locator('#image').setInputFiles({
    name: 'shirt.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.locator('.image-preview img')).toBeVisible();
  await page.getByRole('button', { name: 'Save product' }).click();

  await expect(page.getByRole('heading', { name: 'Catalog' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Baseball cap/ })).toBeVisible();
  await expect(page.locator('.product-thumbnail')).toBeVisible();
  await expect(page.locator('.product-thumbnail')).toHaveAttribute('src', /^blob:/);
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await expect(page.locator('.image-preview img')).toBeVisible();
  await expect(page.locator('.image-preview img')).toHaveAttribute('src', /^blob:/);
  await page.locator('#name').fill('Work boot');
  await page.getByLabel('Category').selectOption('FOOTWEAR');
  await page.locator('[data-size="One size"]').click();
  await page.locator('#custom-size').fill('10');
  await page.getByRole('button', { name: 'Add size' }).click();
  await page.getByLabel(/Extra price for 10/).fill('4.00');
  await page.getByLabel('Embroidery place').selectOption('BIG_BACK');
  await page.getByRole('button', { name: 'Save product' }).click();

  await expect(page.getByRole('link', { name: /Work boot/ })).toBeVisible();
  expect(product?.sizes).toEqual([
    { name: '10', extraPrice: 4 },
  ]);
  expect(product?.embroideryPlace).toBe('BIG_BACK');
});

test('shows a conflict when creating a duplicate style number', async ({ page, loginPage }) => {
  await page.route('**/api/products**', async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 409,
        json: { code: 'duplicate_style_number', fieldErrors: {} },
      });
    } else {
      await route.fulfill({ json: [] });
    }
  });

  await loginPage.signInAs(accounts.sales);
  await loginPage.assertSignedInAs(accounts.sales);
  await page.goto('/products');
  await page.getByRole('link', { name: 'Add product' }).click();
  await page.locator('#name').fill('Polo shirt');
  await expect(page.locator('#name')).toHaveValue('Polo shirt');
  await page.getByLabel('Style number').fill('PS-101');
  await page.getByLabel('Category').selectOption('TOPS');
  await page.getByLabel('Base price (CAD)').fill('24.00');
  await page.locator('[data-size="M"]').click();
  await page.getByLabel('Colours').fill('Blue');
  await page.getByLabel(/Extra price/).fill('0');
  await page.getByLabel('Standard discount (%)').fill('10');
  await page.getByLabel('Embroidery place').selectOption('FRONT_TOP_LEFT');
  await page.locator('#image').setInputFiles({
    name: 'shirt.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=', 'base64'),
  });
  await page.getByRole('button', { name: 'Save product' }).click();

  await expect(page.getByText('this product already exists.')).toBeVisible();
});

test('deactivates and reactivates a product', async ({ page, loginPage }) => {
  let product = {
    id: 1,
    name: 'Polo shirt',
    styleNumber: 'PS-101',
    category: 'TOPS',
    basePrice: 24,
    imageUrl: '/api/products/1/image?v=1',
    embroideryPlace: 'FRONT_TOP_LEFT',
    sizes: [{ name: 'M', extraPrice: 0 }],
    colours: ['Blue'],
    standardDiscount: 10,
    active: true,
  };

  await page.route('**/api/products**', async (route) => {
    if (route.request().url().includes('/image')) {
      await route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=',
          'base64',
        ),
      });
      return;
    }
    if (route.request().method() === 'PATCH') {
      product = { ...product, ...route.request().postDataJSON() };
      await route.fulfill({ json: product });
    } else if (route.request().method() === 'GET') {
      await route.fulfill({ json: [product] });
    } else {
      await route.fulfill({ json: product });
    }
  });

  await loginPage.signInAs(accounts.sales);
  await loginPage.assertSignedInAs(accounts.sales);
  await page.goto('/products');
  const availabilitySwitch = page.getByRole('switch', { name: 'Availability for Polo shirt' });
  await availabilitySwitch.uncheck();
  await expect(availabilitySwitch).not.toBeChecked();
  await availabilitySwitch.check();
  await expect(availabilitySwitch).toBeChecked();
});

test('searches and filters products and shows an empty search result', async ({ page, loginPage }) => {
  await page.route('**/api/products/*/image**', async (route) => {
    await route.fulfill({
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jC1sAAAAASUVORK5CYII=',
        'base64',
      ),
    });
  });
  await page.route('**/api/products/search**', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const matches = params.get('name')?.toLowerCase().includes('hood')
      && params.get('category') === 'OUTERWEAR'
      && params.get('active') === 'false';
    await route.fulfill({
      json: matches ? [{
        id: 2,
        name: 'Hooded jacket',
        styleNumber: 'HJ-202',
        category: 'OUTERWEAR',
        basePrice: 79,
        imageUrl: '/api/products/2/image?v=1',
        embroideryPlace: 'NONE',
        sizes: [],
        colours: [],
        standardDiscount: 0,
        active: false,
      }] : [],
    });
  });

  await loginPage.signInAs(accounts.sales);
  await loginPage.assertSignedInAs(accounts.sales);
  await page.goto('/products');
  await page.getByPlaceholder('Search by name').fill('hood');
  await page.locator('#catalog-filter-category').selectOption('OUTERWEAR');
  await page.locator('#catalog-filter-availability').selectOption('UNAVAILABLE');

  await expect(page.getByText('Hooded jacket')).toBeVisible();
  await expect(page.getByText('HJ-202')).toBeVisible();
  await expect(page.getByText('$79.00')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Availability for Hooded jacket' })).not.toBeChecked();

  await page.getByPlaceholder('Search by name').fill('no match');
  await expect(page.getByText('No product found')).toBeVisible();
});
