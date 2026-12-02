import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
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
};

describe('ProductCatalogPage', () => {
  let list: ReturnType<typeof vi.fn>;

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(ProductCatalogPage);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  beforeEach(() => {
    list = vi.fn().mockReturnValue(of([]));
    TestBed.configureTestingModule({
      imports: [ProductCatalogPage],
      providers: [provideRouter([]), { provide: ProductService, useValue: { list } }],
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
    expect(page.querySelector('img')?.getAttribute('src')).toBe(product.imageDataUrl);
  });

  it('offers retry when products cannot be loaded', () => {
    list.mockReturnValue(throwError(() => new Error('offline')));
    const page = render();

    expect(page.textContent).toContain('Could not load products.');
    page.querySelector('button')?.click();
    expect(list).toHaveBeenCalledTimes(2);
  });
});
