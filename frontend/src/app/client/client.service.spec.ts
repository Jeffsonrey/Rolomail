import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ClientService } from './client.service';

describe('ClientService', () => {
  let service: ClientService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ClientService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('searches by company name', () => {
    service.search('Acme').subscribe((clients) => expect(clients).toEqual([]));
    const request = http.expectOne('http://localhost:8080/clients?search=Acme');
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('loads a client by id', () => {
    service.get(12).subscribe((client) => expect(client.id).toBe(12));
    const request = http.expectOne('http://localhost:8080/clients/12');
    expect(request.request.method).toBe('GET');
    request.flush({ id: 12 });
  });

  it('creates and updates clients', () => {
    const requestBody = {
      companyName: 'Acme', contactName: 'Jordan Lee', email: 'jordan@acme.ca', phoneNumber: '450-555-0123',
      street: '100 Main Street', city: 'Longueuil', province: 'QC', postalCode: 'J4K 2V1',
      description: null, approvedCredit: 0,
    };
    service.create(requestBody).subscribe((client) => expect(client.id).toBe(1));
    const create = http.expectOne('http://localhost:8080/clients');
    expect(create.request.method).toBe('POST');
    create.flush({ id: 1 });

    service.update(1, requestBody).subscribe((client) => expect(client.id).toBe(1));
    const update = http.expectOne('http://localhost:8080/clients/1');
    expect(update.request.method).toBe('PUT');
    update.flush({ id: 1 });
  });
});
