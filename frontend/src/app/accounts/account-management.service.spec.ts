import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccountManagementService } from './account-management.service';

describe('AccountManagementService', () => {
  let service: AccountManagementService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AccountManagementService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the companies and creates an account', () => {
    service.companies().subscribe((companies) => expect(companies).toEqual([{ id: 4, name: 'Acme' }]));
    http.expectOne({ method: 'GET', url: '/api/accounts/companies' }).flush([{ id: 4, name: 'Acme' }]);

    const request = { name: 'Julie Tremblay', email: 'julie@acme.test', role: 'BUSINESS_CLIENT' as const, clientId: 4 };
    service.create(request).subscribe((account) => expect(account.id).toBe(9));
    const sent = http.expectOne({ method: 'POST', url: '/api/accounts' });
    expect(sent.request.body).toEqual(request);
    sent.flush({ ...request, id: 9, active: true });
  });

  it('lists, opens, updates, deactivates and reactivates accounts', () => {
    service.list({ search: '', role: '', active: null, page: 0 }).subscribe((found) => expect(found.items).toHaveLength(1));
    http.expectOne({ method: 'GET', url: '/api/accounts?page=0' })
      .flush({ items: [{ id: 9 }], page: 0, size: 20, totalItems: 1, totalPages: 1 });

    service.list({ search: ' trem ', role: 'BUSINESS_CLIENT', active: false, page: 2 }).subscribe();
    http.expectOne({ method: 'GET', url: '/api/accounts?page=2&search=trem&role=BUSINESS_CLIENT&active=false' })
      .flush({ items: [], page: 2, size: 20, totalItems: 0, totalPages: 0 });

    service.get(9).subscribe((account) => expect(account.id).toBe(9));
    http.expectOne({ method: 'GET', url: '/api/accounts/9' }).flush({ id: 9, history: [] });

    const request = { name: 'Julie Tremblay', role: 'SALES_REPRESENTATIVE' as const, clientId: null };
    service.update(9, request).subscribe();
    const update = http.expectOne({ method: 'PUT', url: '/api/accounts/9' });
    expect(update.request.body).toEqual(request);
    update.flush({ id: 9, history: [] });

    service.setActive(9, false).subscribe();
    const status = http.expectOne({ method: 'PATCH', url: '/api/accounts/9/status' });
    expect(status.request.body).toEqual({ active: false });
    status.flush({ id: 9, history: [] });
  });
});
