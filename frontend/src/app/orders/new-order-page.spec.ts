import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { Product, ProductService } from '../products/product.service';
import { NewOrderPage } from './new-order-page';
import { Order, OrderService } from './order.service';

const product = (id: number, name: string, category: string, embroideryPlace: string): Product => ({
  id, name, category, embroideryPlace, description: null, styleNumber: `S-${id}`, basePrice: 20,
  imageUrl: `/api/products/${id}/image?v=1`, colours: [], standardDiscount: 0, active: true,
  sizes: [{ name: 'L', extraPrice: 0, standardClientPrice: 24 }, { name: 'M', extraPrice: 0, standardClientPrice: 22 }],
});
const products = [product(4, 'Polo shirt', 'TOPS', 'FRONT_TOP_LEFT'), product(6, 'Work boots', 'FOOTWEAR', 'NONE')];

const draft: Order = {
  id: 12, status: 'DRAFT', orderNumber: null, submittedAt: null, companyId: 7, pickUpStoreId: null, itemCount: 2, items: [],
  createdAt: '2026-12-14T10:00:00Z', updatedAt: '2026-12-14T10:00:00Z',
};

describe('NewOrderPage', () => {
  let listActive: ReturnType<typeof vi.fn>;
  let currentDraft: ReturnType<typeof vi.fn>;
  let companyId: number | null;

  function render() {
    const fixture = TestBed.createComponent(NewOrderPage);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const refresh = () => fixture.detectChanges();
    const names = () => [...element.querySelectorAll('[data-testid="product-card"] h2')].map((name) => name.textContent);
    return { fixture, element, refresh, names };
  }

  beforeEach(() => {
    companyId = 7;
    listActive = vi.fn().mockReturnValue(of(products));
    currentDraft = vi.fn().mockReturnValue(of(draft));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:picture');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      imports: [NewOrderPage],
      providers: [
        provideRouter([]),
        { provide: ProductService, useValue: { listActive, getImage: () => of(new Blob()) } },
        { provide: OrderService, useValue: { currentDraft, openDraft: () => of(draft), addItem: () => of(draft) } },
        { provide: AccountService, useValue: { account: () => ({ role: 'BUSINESS_CLIENT', companyId }) } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('lists only the active products with their price and embroidery place', () => {
    const { element, names } = render();

    expect(listActive).toHaveBeenCalled();
    expect(names()).toEqual(['Polo shirt', 'Work boots']);
    const polo = element.querySelector('[data-testid="product-card"]')!;
    expect(polo.textContent).toContain('$22.00');
    expect(polo.textContent).toContain("Front top left, set by L'Équipeur");
    expect(polo.querySelector('img')?.getAttribute('src')).toBe('blob:picture');
    expect(element.textContent).toContain('No embroidery');
  });

  it('shows how many lines the needs sheet already has', () => {
    const { element } = render();

    expect(element.querySelector('[data-testid="review-needs-sheet"]')?.textContent).toContain('Review needs sheet (2)');
  });

  it('counts 0 when the company has no draft yet', () => {
    currentDraft.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const { element } = render();

    expect(element.querySelector('[data-testid="review-needs-sheet"]')?.textContent).toContain('(0)');
  });

  it('filters the products by category', () => {
    const { element, refresh, names } = render();
    const tab = (label: string) =>
      [...element.querySelectorAll<HTMLButtonElement>('.tab')].find((button) => button.textContent?.trim() === label)!;

    tab('Footwear').click();
    refresh();
    expect(names()).toEqual(['Work boots']);
    expect(tab('Footwear').getAttribute('aria-pressed')).toBe('true');

    tab('Outerwear').click();
    refresh();
    expect(element.textContent).toContain('No products available yet');

    tab('All').click();
    refresh();
    expect(names()).toHaveLength(2);
  });

  it('opens the Add product window and updates the count once the product is added', () => {
    const { element, refresh } = render();

    element.querySelector<HTMLButtonElement>('[data-testid="product-card"] .add')!.click();
    refresh();
    const dialog = element.querySelector('app-add-product-dialog');
    expect(dialog?.querySelector('h2')?.textContent).toContain('Add Polo shirt');
    const size = dialog!.querySelector<HTMLSelectElement>('#item-size')!;
    size.value = 'L';
    size.dispatchEvent(new Event('change'));
    // The product has no colours in this test.
    dialog!.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    refresh();

    expect(element.querySelector('app-add-product-dialog')).toBeNull();
    expect(element.querySelector('[data-testid="item-added"]')?.textContent).toContain('Polo shirt was added to your needs sheet.');
  });

  it('offers to try again when the products cannot be loaded', () => {
    listActive.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    const { element, refresh, names } = render();

    expect(element.textContent).toContain('Could not load products.');
    element.querySelector<HTMLButtonElement>('.text-button')!.click();
    refresh();
    expect(names()).toHaveLength(2);
  });

  it('tells a client without a company to contact an administrator', () => {
    companyId = null;
    const { element } = render();

    expect(element.querySelector('[data-testid="no-company"]')).not.toBeNull();
    expect(listActive).not.toHaveBeenCalled();
    expect(currentDraft).not.toHaveBeenCalled();
  });
});
