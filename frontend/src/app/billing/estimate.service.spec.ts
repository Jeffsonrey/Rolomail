import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EstimateService } from './estimate.service';

describe('EstimateService', () => {
  let service: EstimateService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(EstimateService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the latest estimate of an order and generates one', () => {
    service.latest(7).subscribe((estimate) => expect(estimate.id).toBe(3));
    http.expectOne({ method: 'GET', url: '/api/orders/7/estimate' }).flush({ id: 3 });

    service.generate(7).subscribe((estimate) => expect(estimate.id).toBe(4));
    const sent = http.expectOne({ method: 'POST', url: '/api/orders/7/estimate' });
    expect(sent.request.body).toBeNull();
    sent.flush({ id: 4 });
  });
});
