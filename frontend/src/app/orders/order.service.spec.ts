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
});
