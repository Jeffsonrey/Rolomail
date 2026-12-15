import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { OrderPlacedPage } from './order-placed-page';
import { Order, OrderItem, OrderService, Store } from './order.service';

const stores: Store[] = [
  { id: 4, name: 'L’Équipeur Brossard', street: '9700 boulevard Leduc', city: 'Brossard', postalCode: 'J4Y 0B3', phoneNumber: '450-926-1030' },
  { id: 2, name: 'L’Équipeur Longueuil', street: '825 rue Saint-Laurent Ouest', city: 'Longueuil', postalCode: 'J4K 2V1', phoneNumber: '450-679-3840' },
];

function item(id: number, productName: string, quantity: number): OrderItem {
  return {
    id, productId: id, productName, category: 'TOPS', imageUrl: '', size: 'L', colour: null, quantity,
    notes: null, embroideryPlace: 'FRONT_TOP_LEFT',
  };
}

const placed: Order = {
  id: 12,
  status: 'SUBMITTED',
  orderNumber: 'ORD-2026-037',
  companyId: 7,
  pickUpStoreId: 2,
  itemCount: 2,
  items: [item(1, 'Cap', 25), item(2, 'Polo shirt', 15)],
  createdAt: '2026-12-12T10:00:00Z',
  updatedAt: '2026-12-15T15:00:00Z',
  submittedAt: '2026-12-15T15:00:00Z',
};

describe('OrderPlacedPage', () => {
  let find: ReturnType<typeof vi.fn>;
  let storesCall: ReturnType<typeof vi.fn>;

  function render() {
    const fixture = TestBed.createComponent(OrderPlacedPage);
    fixture.detectChanges();
    return { element: fixture.nativeElement as HTMLElement, refresh: () => fixture.detectChanges() };
  }

  beforeEach(() => {
    find = vi.fn().mockReturnValue(of(placed));
    storesCall = vi.fn().mockReturnValue(of(stores));
    TestBed.configureTestingModule({
      imports: [OrderPlacedPage],
      providers: [
        provideRouter([]),
        { provide: OrderService, useValue: { find, stores: storesCall } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '12' }) } } },
      ],
    });
  });

  it('shows the order number in the confirmation (third criterion)', () => {
    const { element } = render();

    expect(find).toHaveBeenCalledWith(12);
    expect(element.querySelector('h1')?.textContent).toContain('Order ORD-2026-037 placed');
    expect(element.textContent).toContain('Your needs sheet is now order ORD-2026-037.');
    const notice = element.querySelector('[data-testid="order-placed"]');
    expect(notice?.getAttribute('role')).toBe('status');
    expect(notice?.textContent).toContain('Order submitted');
    expect(notice?.textContent).toContain('ORD-2026-037 is Submitted and can no longer be changed.');
    expect(notice?.querySelector('img')?.getAttribute('src')).toBe('/icons/check-circle.svg');
    expect(element.textContent).not.toContain('emailed');
  });

  it('sums up the items and the pick-up store', () => {
    const { element } = render();

    expect(element.querySelector('[data-testid="placed-items"]')?.textContent?.replace(/\s+/g, ' ').trim())
      .toBe('25 × Cap · 15 × Polo shirt');
    expect(element.textContent).toContain('Pickup at the store');
    expect(element.querySelector('[data-testid="placed-store"]')?.textContent).toBe('L’Équipeur Longueuil');
  });

  it('shows the status at Submitted, with the seven steps of a pickup order', () => {
    const { element } = render();

    expect(element.querySelector('#order-status-title')?.textContent).toBe('Status');
    const steps = [...element.querySelectorAll('app-order-tracker li')];
    expect(steps.map((step) => step.textContent?.trim())).toEqual([
      'Submitted', 'Reviewed', 'Estimate sent', 'Approved', 'In production', 'Ready', 'Picked up',
    ]);
    expect(element.querySelector('[aria-current="step"]')?.textContent?.trim()).toBe('Submitted');
  });

  it('offers to start another order, and no tracking link yet (ROL-53)', () => {
    const { element } = render();

    const links = [...element.querySelectorAll('a')];
    const link = links.find((a) => a.textContent?.includes('Start another order'));
    expect(link?.getAttribute('href')).toBe('/orders/new');
    expect(link?.classList).toContain('button-secondary');
    expect(links.some((a) => a.textContent?.includes('Track my order'))).toBe(false);
  });

  it('shows a dash when the store is no longer in the list', () => {
    storesCall.mockReturnValue(of([]));
    const { element } = render();

    expect(element.querySelector('[data-testid="placed-store"]')?.textContent).toBe('—');
  });

  it('sends a draft back to the pick-up step', () => {
    find.mockReturnValue(of({ ...placed, status: 'DRAFT', orderNumber: null, submittedAt: null }));
    const { element } = render();

    expect(element.querySelector('h1')).toBeNull();
    expect(element.textContent).toContain('Your order is not placed yet.');
    expect(element.querySelector('a')?.getAttribute('href')).toBe('/orders/12/pickup');
  });

  it('treats an order past Submitted without a number as placed, so pickup and confirmation never loop', () => {
    find.mockReturnValue(of({ ...placed, status: 'REVIEWED', orderNumber: null, submittedAt: null }));
    const { element } = render();

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Order placed');
    expect(element.textContent).not.toContain('Your order is not placed yet.');
    expect(element.querySelector('a[href="/orders/12/pickup"]')).toBeNull();
    expect(element.querySelector('[data-testid="order-placed"]')).toBeNull();
    expect(element.querySelector('[aria-current="step"]')?.textContent?.trim()).toBe('Reviewed');
    expect(element.querySelector('[data-testid="placed-store"]')?.textContent).toBe('L’Équipeur Longueuil');
  });

  it('shows the step of an order further along', () => {
    find.mockReturnValue(of({ ...placed, status: 'IN_PRODUCTION' }));
    const { element } = render();

    expect(element.querySelector('h1')?.textContent).toContain('Order ORD-2026-037 placed');
    expect(element.querySelector('[aria-current="step"]')?.textContent?.trim()).toBe('In production');
  });

  it('says when the order does not exist or belongs to another company', () => {
    find.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const { element } = render();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('This order cannot be found.');
  });

  it('offers to load the order again after an error', () => {
    find.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    const { element, refresh } = render();
    expect(element.textContent).toContain('Could not load your order.');

    element.querySelector<HTMLButtonElement>('.text-button')!.click();
    refresh();

    expect(find).toHaveBeenCalledTimes(2);
    expect(element.querySelector('h1')?.textContent).toContain('ORD-2026-037');
  });

  it('says it is loading first', () => {
    storesCall.mockReturnValue(NEVER);
    const { element } = render();

    expect(element.querySelector('[role="status"]')?.textContent).toContain('Loading your order...');
  });
});
