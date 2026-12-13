import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { ProductCatalogPage } from './product-catalog-page';
import { Product, ProductService } from './product.service';

const product: Product = {
  id: 1,
  name: 'Polo shirt',
  description: 'Soft cotton blend',
  styleNumber: 'PS-101',
  category: 'TOPS',
  basePrice: 24,
  imageUrl: '/api/products/1/image',
  embroideryPlace: 'FRONT_TOP_LEFT',
  sizes: [{ name: 'M', extraPrice: 0, standardClientPrice: 21.6 }],
  colours: ['Blue'],
  standardDiscount: 10,
  active: true,
};

describe('ProductCatalogPage', () => {
  let list: ReturnType<typeof vi.fn>;
  let listActive: ReturnType<typeof vi.fn>;
  let search: ReturnType<typeof vi.fn>;
  let setActive: ReturnType<typeof vi.fn>;
  let getImage: ReturnType<typeof vi.fn>;
  let role: 'BUSINESS_CLIENT' | 'SALES_REPRESENTATIVE';
  let companyId: number | null;
  let originalCreateObjectURL: PropertyDescriptor | undefined;
  let originalRevokeObjectURL: PropertyDescriptor | undefined;

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(ProductCatalogPage);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  beforeEach(() => {
    role = 'SALES_REPRESENTATIVE';
    companyId = 7;
    list = vi.fn().mockReturnValue(of([]));
    listActive = vi.fn().mockReturnValue(of([]));
    search = vi.fn().mockReturnValue(of([]));
    getImage = vi.fn().mockReturnValue(of(new Blob(['image'])));
    originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn().mockReturnValue('blob:product-image'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    setActive = vi.fn().mockImplementation((_id: number, active: boolean) =>
      of({ ...product, active }),
    );
    TestBed.configureTestingModule({
      imports: [ProductCatalogPage],
      providers: [
        provideRouter([]),
        { provide: ProductService, useValue: { list, listActive, search, setActive, getImage } },
        { provide: AccountService, useValue: { account: () => ({ role, companyId }) } },
      ],
    });
  });

  afterEach(() => {
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL');
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('tells a business client without a company to contact an administrator', () => {
    role = 'BUSINESS_CLIENT';
    companyId = null;
    const page = render();

    const banner = page.querySelector('[data-testid="no-company"]');
    expect(banner?.getAttribute('role')).toBe('alert');
    expect(banner?.textContent).toContain('No company linked to your account');
    expect(banner?.textContent).toContain('Contact an administrator');
    expect(page.querySelector('.catalog-card')).toBeNull();
    expect(listActive).not.toHaveBeenCalled();
  });

  it('shows the catalog to a business client linked to a company', () => {
    role = 'BUSINESS_CLIENT';
    listActive.mockReturnValue(of([product]));
    const page = render();

    expect(page.querySelector('[data-testid="no-company"]')).toBeNull();
    expect(page.textContent).toContain('Polo shirt');
  });

  it('never shows the company message to a sales representative', () => {
    companyId = null;
    const page = render();

    expect(page.querySelector('[data-testid="no-company"]')).toBeNull();
    expect(search).toHaveBeenCalled();
  });

  it('shows an empty state when the catalog has no products', () => {
    const page = render();

    expect(page.textContent).toContain('Your catalog is empty');
    expect(page.querySelector('a[href="/products/new"]')).not.toBeNull();
  });

  it('shows a client empty state without the add-product action', () => {
    role = 'BUSINESS_CLIENT';
    const page = render();

    expect(page.textContent).toContain('No products available yet');
    expect(page.querySelector('a[href="/products/new"]')).toBeNull();
  });

  it('shows product details and a localized category label', () => {
    search.mockReturnValue(of([product]));
    const page = render();

    expect(page.textContent).toContain('Polo shirt');
    expect(page.textContent).toContain('Tops');
    expect(page.textContent).toContain('Search, filter by category or switch availability.');
    expect(page.textContent).toContain('PS-101');
    expect(page.textContent).toContain('Soft cotton blend');
    expect(page.querySelector('.product-link')?.textContent).not.toContain('Soft cotton blend');
    expect(page.querySelector('.product-description')?.textContent).toContain('Soft cotton blend');
    expect(page.textContent).toContain('$24.00');
    expect(page.textContent).not.toContain('$21.60');
    expect(page.querySelector('img')?.getAttribute('src')).toBe('blob:product-image');
    expect(getImage).toHaveBeenCalledWith(product.imageUrl);
  });

  it('shows discounted per-size prices and only active products to business clients', () => {
    role = 'BUSINESS_CLIENT';
    listActive.mockReturnValue(of([product]));
    const page = render();

    expect(listActive).toHaveBeenCalledOnce();
    expect(list).not.toHaveBeenCalled();
    expect(page.textContent).toContain('Standard client price by size (CAD)');
    expect(page.textContent).toContain('M: $21.60');
    expect(page.textContent).toContain('Products that clients can order.');
    expect(page.textContent).not.toContain('Search, filter by category or switch availability.');
    expect(page.querySelector('a[href="/products/new"]')).toBeNull();
    expect(page.querySelector('input[role="switch"]')).toBeNull();
    expect(page.querySelector('a[href="/products/1/edit"]')).toBeNull();
  });

  it('shows the base price for legacy products without sizes', () => {
    role = 'BUSINESS_CLIENT';
    listActive.mockReturnValue(of([{ ...product, sizes: [] }]));

    const page = render();

    expect(page.textContent).toContain('$24.00');
    expect(page.textContent).not.toContain('M:');
  });

  it('searches and filters the catalog and shows the no-match state', async () => {
    search.mockImplementation((name: string, category: string, active: boolean | null) =>
      of(name === 'Polo' && category === 'TOPS' && active === true ? [product] : []),
    );
    const page = render();
    const searchInput = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    const selects = page.querySelectorAll<HTMLSelectElement>('select');

    searchInput.value = 'Polo';
    searchInput.dispatchEvent(new Event('input'));
    selects[0]!.value = 'TOPS';
    selects[0]!.dispatchEvent(new Event('change'));
    selects[1]!.value = 'AVAILABLE';
    selects[1]!.dispatchEvent(new Event('change'));

    await vi.waitFor(() => expect(page.textContent).toContain('Polo shirt'));
    expect(search).toHaveBeenLastCalledWith('Polo', 'TOPS', true);

    searchInput.value = 'No match';
    searchInput.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(page.textContent).toContain('No product found'));
    expect(page.textContent).toContain('Try adjusting your search or filters.');

    search.mockReturnValueOnce(of([product]));
    page.querySelector<HTMLButtonElement>('button')!.click();
    await vi.waitFor(() => expect(search).toHaveBeenLastCalledWith('', '', null));
    await vi.waitFor(() => expect(page.textContent).toContain('Polo shirt'));
    expect(searchInput.value).toBe('');
    expect(selects[0]!.value).toBe('');
    expect(selects[1]!.value).toBe('ALL');
  });

  it('keeps the existing results visible while a debounced search is pending', async () => {
    const pendingResults = new Subject<Product[]>();
    search.mockReturnValueOnce(of([product])).mockReturnValueOnce(pendingResults);
    const page = render();
    const searchInput = page.querySelector<HTMLInputElement>('input[type="search"]')!;

    searchInput.value = 'Polo';
    searchInput.dispatchEvent(new Event('input'));

    expect(page.textContent).toContain('Polo shirt');
    expect(page.textContent).not.toContain('Loading products...');
    await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(2));
    expect(page.textContent).toContain('Polo shirt');
    expect(page.textContent).not.toContain('Loading products...');

    pendingResults.next([]);
    await vi.waitFor(() => expect(page.textContent).toContain('No product found'));
  });

  it('reuses loaded image URLs when search results contain unchanged products', async () => {
    search.mockReturnValue(of([product]));
    const page = render();
    const imageSource = page.querySelector('img')?.getAttribute('src');
    const searchInput = page.querySelector<HTMLInputElement>('input[type="search"]')!;

    searchInput.value = 'Polo';
    searchInput.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(search).toHaveBeenCalledTimes(2));

    expect(getImage).toHaveBeenCalledOnce();
    expect(page.querySelector('img')?.getAttribute('src')).toBe(imageSource);
  });

  it('offers retry when products cannot be loaded', () => {
    search.mockReturnValue(throwError(() => new Error('offline')));
    const page = render();

    expect(page.textContent).toContain('Could not load products.');
    page.querySelector('button')?.click();
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('deactivates and reactivates a product', () => {
    search.mockReturnValue(of([{ ...product }]));
    const page = render();

    const switchInput = page.querySelector<HTMLInputElement>('input[role="switch"]');
    expect(switchInput?.checked).toBe(true);
    expect(switchInput?.getAttribute('aria-label')).toBe('Availability for Polo shirt');
    switchInput!.checked = false;
    switchInput!.dispatchEvent(new Event('change'));
    expect(setActive).toHaveBeenCalledWith(1, false);
  });

  it('restores the switch state when changing availability fails', () => {
    search.mockReturnValue(of([{ ...product }]));
    setActive.mockReturnValue(throwError(() => new Error('offline')));
    const page = render();

    const switchInput = page.querySelector<HTMLInputElement>('input[role="switch"]');
    expect(switchInput?.checked).toBe(true);
    switchInput!.checked = false;
    switchInput!.dispatchEvent(new Event('change'));

    expect(setActive).toHaveBeenCalledWith(1, false);
    expect(switchInput!.checked).toBe(true);
  });
});
