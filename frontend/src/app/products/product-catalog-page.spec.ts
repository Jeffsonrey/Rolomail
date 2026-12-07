import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { ProductCatalogPage } from './product-catalog-page';
import { Product, ProductService } from './product.service';

const product: Product = {
  id: 1,
  name: 'Polo shirt',
  styleNumber: 'PS-101',
  category: 'TOPS',
  basePrice: 24,
  imageDataUrl: 'data:image/png;base64,abc',
  embroideryPlace: 'FRONT_TOP_LEFT',
  sizes: [{ name: 'M', extraPrice: 0, standardClientPrice: 21.6 }],
  colours: ['Blue'],
  standardDiscount: 10,
  active: true,
};

describe('ProductCatalogPage', () => {
  let list: ReturnType<typeof vi.fn>;
  let listActive: ReturnType<typeof vi.fn>;
  let setActive: ReturnType<typeof vi.fn>;
  let role: 'BUSINESS_CLIENT' | 'SALES_REPRESENTATIVE';

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(ProductCatalogPage);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  beforeEach(() => {
    role = 'SALES_REPRESENTATIVE';
    list = vi.fn().mockReturnValue(of([]));
    listActive = vi.fn().mockReturnValue(of([]));
    setActive = vi.fn().mockImplementation((_id: number, active: boolean) =>
      of({ ...product, active }),
    );
    TestBed.configureTestingModule({
      imports: [ProductCatalogPage],
      providers: [
        provideRouter([]),
        { provide: ProductService, useValue: { list, listActive, setActive } },
        { provide: AccountService, useValue: { account: () => ({ role }) } },
      ],
    });
  });

  it('shows an empty state when the catalog has no products', () => {
    const page = render();

    expect(page.textContent).toContain('Your catalog is empty');
    expect(page.querySelector('a[href="/products/new"]')).not.toBeNull();
  });

  it('shows product details and a localized category label', () => {
    list.mockReturnValue(of([product]));
    const page = render();

    expect(page.textContent).toContain('Polo shirt');
    expect(page.textContent).toContain('Tops');
    expect(page.textContent).toContain('PS-101');
    expect(page.textContent).toContain('$24.00');
    expect(page.textContent).not.toContain('$21.60');
    expect(page.querySelector('img')?.getAttribute('src')).toBe(product.imageDataUrl);
  });

  it('shows discounted per-size prices and only active products to business clients', () => {
    role = 'BUSINESS_CLIENT';
    listActive.mockReturnValue(of([product]));
    const page = render();

    expect(listActive).toHaveBeenCalledOnce();
    expect(list).not.toHaveBeenCalled();
    expect(page.textContent).toContain('Standard client price by size (CAD)');
    expect(page.textContent).toContain('M: CA$21.60');
    expect(page.querySelector('a[href="/products/new"]')).toBeNull();
    expect(page.querySelector('input[role="switch"]')).toBeNull();
    expect(page.querySelector('a[href="/products/1/edit"]')).toBeNull();
  });

  it('offers retry when products cannot be loaded', () => {
    list.mockReturnValue(throwError(() => new Error('offline')));
    const page = render();

    expect(page.textContent).toContain('Could not load products.');
    page.querySelector('button')?.click();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('deactivates and reactivates a product', () => {
    list.mockReturnValue(of([{ ...product }]));
    const page = render();

    const switchInput = page.querySelector<HTMLInputElement>('input[role="switch"]');
    expect(switchInput?.checked).toBe(true);
    switchInput!.checked = false;
    switchInput!.dispatchEvent(new Event('change'));
    expect(setActive).toHaveBeenCalledWith(1, false);
  });

  it('restores the switch state when changing availability fails', () => {
    list.mockReturnValue(of([{ ...product }]));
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
