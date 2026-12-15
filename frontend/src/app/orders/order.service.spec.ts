import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { OrderService } from './order.service';

describe('OrderService', () => {
  let service: OrderService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(OrderService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the stores', () => {
    service.stores().subscribe();
    expect(http.expectOne('/api/stores').request.method).toBe('GET');
  });

  it('reads a draft', () => {
    service.find(12).subscribe();
    expect(http.expectOne('/api/orders/12').request.method).toBe('GET');
  });

  it('sends the chosen store, or none', () => {
    service.choosePickUpStore(12, 4).subscribe();
    const request = http.expectOne('/api/orders/12/pick-up-store');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ storeId: 4 });

    service.choosePickUpStore(12, null).subscribe();
    expect(http.expectOne('/api/orders/12/pick-up-store').request.body).toEqual({ storeId: null });
  });

  it('places the draft', () => {
    service.placeOrder(12).subscribe();
    const request = http.expectOne('/api/orders/12/place');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
  });

  it('reopens the current draft', () => {
    service.currentDraft().subscribe();
    expect(http.expectOne('/api/orders/drafts/current').request.method).toBe('GET');
  });

  it('opens the current draft without starting a new one', () => {
    let opened: unknown;
    service.openDraft().subscribe((order) => (opened = order));

    http.expectOne('/api/orders/drafts/current').flush({ id: 12 });

    expect(opened).toEqual({ id: 12 });
    http.expectNone('/api/orders/drafts');
  });

  it('starts a draft when the company has none yet', () => {
    let opened: unknown;
    service.openDraft().subscribe((order) => (opened = order));

    http.expectOne('/api/orders/drafts/current').flush({ code: 'order_not_found' }, { status: 404, statusText: 'Not Found' });
    const create = http.expectOne('/api/orders/drafts');
    expect(create.request.method).toBe('POST');
    create.flush({ id: 13 });

    expect(opened).toEqual({ id: 13 });
  });

  it('passes on other errors without starting a draft', () => {
    let failed: number | undefined;
    service.openDraft().subscribe({ error: (error) => (failed = error.status) });

    http.expectOne('/api/orders/drafts/current').flush({ code: 'company_required' }, { status: 409, statusText: 'Conflict' });

    expect(failed).toBe(409);
    http.expectNone('/api/orders/drafts');
  });

  it('adds a product without any embroidery place', () => {
    const item = { productId: 4, size: 'L', colour: 'Navy', quantity: 15, notes: null };
    service.addItem(12, item).subscribe();

    const request = http.expectOne('/api/orders/12/items');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(item);
    expect(request.request.body).not.toHaveProperty('embroideryPlace');
  });
});
