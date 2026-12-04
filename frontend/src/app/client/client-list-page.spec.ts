import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Client } from './client.model';

describe('ClientListPage', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows clients returned by the search endpoint', async () => {
    const harness = await RouterTestingHarness.create('/clients');
    const request = http.expectOne('http://localhost:8080/clients?search=');
    request.flush([client()]);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Acme Construction');
    expect(harness.routeNativeElement?.textContent).toContain('Standard');
  });

  it('shows the empty state and the saved confirmation', async () => {
    const harness = await RouterTestingHarness.create('/clients?saved=1');
    http.expectOne('http://localhost:8080/clients?search=').flush([]);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Client saved successfully.');
    expect(harness.routeNativeElement?.textContent).toContain('No clients match your search.');
  });

  it('shows a recoverable message when listing clients fails', async () => {
    const harness = await RouterTestingHarness.create('/clients');
    http.expectOne('http://localhost:8080/clients?search=').flush({}, { status: 500, statusText: 'Server error' });
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Clients could not be loaded');
  });

  it('sends partial company-name searches', async () => {
    const harness = await RouterTestingHarness.create('/clients');
    http.expectOne('http://localhost:8080/clients?search=').flush([]);
    await harness.fixture.whenStable();
    const input = harness.routeNativeElement?.querySelector<HTMLInputElement>('#client-search');
    input!.value = 'Acme';
    input!.dispatchEvent(new Event('input'));
    harness.fixture.detectChanges();
    http.expectOne('http://localhost:8080/clients?search=Acme').flush([client()]);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Acme Construction');
  });

  function client(): Client {
    return {
      id: 1,
      companyName: 'Acme Construction',
      contactName: 'Jordan Lee',
      email: 'jordan@acme.ca',
      phoneNumber: '450-555-0123',
      street: '100 Main Street',
      city: 'Longueuil',
      province: 'QC',
      postalCode: 'J4K 2V1',
      description: null,
      priceLevel: 'STANDARD',
      approvedCredit: null,
      latitude: 45.5,
      longitude: -73.5,
      geocodingWarning: false,
    };
  }
});
