import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { OrderPickupPage } from './order-pickup-page';
import { Order, OrderService, Store } from './order.service';

const stores: Store[] = [
  { id: 4, name: 'L’Équipeur Brossard', street: '9700 boulevard Leduc, local 5', city: 'Brossard', postalCode: 'J4Y 0B3', phoneNumber: '450-926-1030' },
  { id: 2, name: 'L’Équipeur Longueuil', street: '825 rue Saint-Laurent Ouest', city: 'Longueuil', postalCode: 'J4K 2V1', phoneNumber: '450-679-3840' },
];

const draft: Order = {
  id: 12,
  status: 'DRAFT',
  companyId: 7,
  pickUpStoreId: null,
  itemCount: 0,
  items: [],
  createdAt: '2026-12-12T10:00:00Z',
  updatedAt: '2026-12-12T10:00:00Z',
};

function httpError(status: number, code?: string): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: code ? { code, fieldErrors: {} } : null });
}

describe('OrderPickupPage', () => {
  let storesCall: ReturnType<typeof vi.fn>;
  let find: ReturnType<typeof vi.fn>;
  let choosePickUpStore: ReturnType<typeof vi.fn>;
  let companyId: number | null;

  function render() {
    const fixture = TestBed.createComponent(OrderPickupPage);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const refresh = () => fixture.detectChanges();
    const radio = (name: string) =>
      [...element.querySelectorAll<HTMLLabelElement>('.store-option')]
        .find((label) => label.textContent?.includes(name))!
        .querySelector('input')!;
    const placeOrder = () => {
      element.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      refresh();
    };
    return { element, refresh, radio, placeOrder };
  }

  beforeEach(() => {
    companyId = 7;
    storesCall = vi.fn().mockReturnValue(of(stores));
    find = vi.fn().mockReturnValue(of(draft));
    choosePickUpStore = vi.fn().mockImplementation((_id: number, storeId: number) =>
      of({ ...draft, pickUpStoreId: storeId }),
    );
    TestBed.configureTestingModule({
      imports: [OrderPickupPage],
      providers: [
        { provide: OrderService, useValue: { stores: storesCall, find, choosePickUpStore } },
        { provide: AccountService, useValue: { account: () => ({ role: 'BUSINESS_CLIENT', companyId }) } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '12' }) } } },
      ],
    });
  });

  it('lists the stores of the server in its order, none chosen yet', () => {
    const { element } = render();

    expect(storesCall).toHaveBeenCalled();
    expect(find).toHaveBeenCalledWith(12);
    const names = [...element.querySelectorAll('.store-name')].map((name) => name.textContent);
    expect(names).toEqual(['L’Équipeur Brossard', 'L’Équipeur Longueuil']);
    expect(element.textContent).not.toContain('9700 boulevard Leduc');
    expect(element.querySelectorAll('input:checked')).toHaveLength(0);
    expect(element.querySelector('legend')?.textContent).toContain('Where do you pick up your order?');
  });

  it('shows the store already kept on the draft as chosen', () => {
    find.mockReturnValue(of({ ...draft, pickUpStoreId: 2 }));
    const { radio } = render();

    expect(radio('Longueuil').checked).toBe(true);
    expect(radio('Brossard').checked).toBe(false);
  });

  it('keeps the chosen store on the draft (first criterion)', () => {
    const { element, radio, placeOrder } = render();

    radio('Brossard').dispatchEvent(new Event('change'));
    placeOrder();

    expect(choosePickUpStore).toHaveBeenCalledWith(12, 4);
    const saved = element.querySelector('[data-testid="store-saved"]');
    expect(saved?.textContent).toContain('Pick-up store saved: L’Équipeur Brossard.');
    expect(saved?.textContent).toContain('Brossard. Your order is not placed yet.');
    expect(element.querySelector('[data-testid="order-error"]')).toBeNull();
  });

  it('blocks the button while saving, then clears the earlier message', () => {
    const answer = new Subject<Order>();
    choosePickUpStore.mockReturnValueOnce(throwError(() => httpError(500))).mockReturnValueOnce(answer);
    const { element, radio, placeOrder, refresh } = render();
    const button = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    radio('Brossard').dispatchEvent(new Event('change'));
    placeOrder();
    expect(element.querySelector('[data-testid="order-error"]')).not.toBeNull();

    placeOrder();
    expect(button().disabled).toBe(true);
    expect(element.querySelector('[data-testid="order-error"]')).toBeNull();

    answer.next({ ...draft, pickUpStoreId: 4 });
    refresh();
    expect(button().disabled).toBe(false);
    expect(element.querySelector('[data-testid="store-saved"]')).not.toBeNull();
  });

  it('hides the saved message once another store is chosen or the choice is refused', () => {
    const { element, radio, placeOrder, refresh } = render();
    radio('Brossard').dispatchEvent(new Event('change'));
    placeOrder();
    expect(element.querySelector('[data-testid="store-saved"]')).not.toBeNull();

    radio('Longueuil').dispatchEvent(new Event('change'));
    refresh();
    expect(element.querySelector('[data-testid="store-saved"]')).toBeNull();

    placeOrder();
    choosePickUpStore.mockReturnValue(throwError(() => httpError(400, 'store_not_found')));
    placeOrder();
    expect(element.querySelector('[data-testid="store-saved"]')).toBeNull();
  });

  it('refuses the order without a store, with a message (second criterion)', () => {
    const { element, placeOrder } = render();

    placeOrder();

    expect(choosePickUpStore).not.toHaveBeenCalled();
    const banner = element.querySelector('[data-testid="order-error"]');
    expect(banner?.getAttribute('role')).toBe('alert');
    expect(banner?.textContent).toContain('Order not placed');
    expect(banner?.textContent).toContain('Choose a store');
    const fieldset = element.querySelector('fieldset')!;
    expect(fieldset.getAttribute('aria-invalid')).toBe('true');
    expect(fieldset.getAttribute('aria-describedby')).toBe('store-error');
    expect(element.querySelector('#store-error')?.textContent).toContain('Choose a store.');
  });

  it('clears the message once a store is chosen', () => {
    const { element, radio, placeOrder, refresh } = render();
    placeOrder();

    radio('Longueuil').dispatchEvent(new Event('change'));
    refresh();

    expect(element.querySelector('[data-testid="order-error"]')).toBeNull();
    expect(element.querySelector('fieldset')!.hasAttribute('aria-invalid')).toBe(false);
  });

  it('shows the same message when the server refuses no store', () => {
    choosePickUpStore.mockReturnValue(throwError(() => httpError(400, 'store_required')));
    const { element, radio, placeOrder } = render();

    radio('Brossard').dispatchEvent(new Event('change'));
    placeOrder();

    expect(element.querySelector('[data-testid="order-error"]')?.textContent).toContain('Choose a store');
    expect(element.querySelector('[data-testid="store-saved"]')).toBeNull();
  });

  it('asks for another store when the server refuses the store', () => {
    choosePickUpStore.mockReturnValue(throwError(() => httpError(400, 'store_not_found')));
    const { element, radio, placeOrder } = render();

    radio('Brossard').dispatchEvent(new Event('change'));
    placeOrder();

    const banner = element.querySelector('[data-testid="order-error"]');
    expect(banner?.textContent).toContain('This store cannot be chosen. Choose another store.');
    expect(element.querySelector('#store-error')).toBeNull();
  });

  it('says when the store could not be saved', () => {
    choosePickUpStore.mockReturnValue(throwError(() => httpError(500)));
    const { element, radio, placeOrder } = render();

    radio('Brossard').dispatchEvent(new Event('change'));
    placeOrder();

    expect(element.querySelector('[data-testid="order-error"]')?.textContent).toContain('Could not save the store. Please try again.');
    expect(element.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
  });

  it('says when the order does not exist or belongs to another company', () => {
    find.mockReturnValue(throwError(() => httpError(404, 'order_not_found')));
    const { element } = render();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('This order cannot be found.');
    expect(element.querySelector('form')).toBeNull();
    expect(element.querySelector('button[type="submit"]')).toBeNull();
  });

  it('offers to load the stores again after an error', () => {
    storesCall.mockReturnValueOnce(throwError(() => httpError(500)));
    const { element, refresh } = render();
    expect(element.textContent).toContain('Could not load the stores.');

    element.querySelector<HTMLButtonElement>('.text-button')!.click();
    refresh();

    expect(storesCall).toHaveBeenCalledTimes(2);
    expect(element.querySelectorAll('.store-option')).toHaveLength(2);
  });

  it('tells a client without a company to contact an administrator', () => {
    companyId = null;
    const { element } = render();

    expect(element.querySelector('[data-testid="no-company"]')?.textContent).toContain('No company linked to your account');
    expect(storesCall).not.toHaveBeenCalled();
    expect(element.querySelector('form')).toBeNull();
  });
});
