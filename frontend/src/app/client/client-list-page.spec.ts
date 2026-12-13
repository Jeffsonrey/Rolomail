import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { AccountService } from '../auth/account.service';
import { LanguageService } from '../i18n/language.service';
import { Client } from './client.model';

describe('ClientListPage', () => {
  let http: HttpTestingController;
  let currentLanguage: string;

  beforeEach(() => {
    currentLanguage = 'en';
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LanguageService, useValue: { get current() { return currentLanguage; } } },
        { provide: AccountService, useValue: { current: async () => ({ role: 'SALES_REPRESENTATIVE' }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows clients returned by the search endpoint', async () => {
    const harness = await RouterTestingHarness.create('/clients');
    const request = http.expectOne('/api/clients?search=');
    request.flush([client()]);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Acme Construction');
    expect(harness.routeNativeElement?.textContent).toContain('Standard');
  });

  it('shows the empty state and the saved confirmation', async () => {
    const harness = await RouterTestingHarness.create('/clients?saved=1');
    http.expectOne('/api/clients?search=').flush([]);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Client saved successfully.');
    expect(harness.routeNativeElement?.textContent).toContain('No clients match your search.');
  });

  it.each([
    ['en', '$0.00', '$1,234.50'],
    ['fr', '0,00\u00a0$', '1\u00a0234,50\u00a0$'],
  ])('renders blank, zero, and positive CAD credit in %s', async (language, zero, positive) => {
    currentLanguage = language;
    const harness = await RouterTestingHarness.create('/clients');
    http.expectOne('/api/clients?search=').flush([
      client(),
      { ...client(), id: 2, approvedCredit: 0 },
      { ...client(), id: 3, approvedCredit: 1234.50 },
    ]);
    harness.fixture.detectChanges();

    const amounts = Array.from(harness.routeNativeElement!.querySelectorAll('.credit-amount'),
      (cell) => cell.textContent!.trim());
    expect(amounts).toEqual(['', zero, positive]);
  });

  it('shows a recoverable message when listing clients fails', async () => {
    const harness = await RouterTestingHarness.create('/clients');
    http.expectOne('/api/clients?search=').flush({}, { status: 500, statusText: 'Server error' });
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Clients could not be loaded');
  });

  it('debounces partial searches and cancels the previous request as soon as the query changes', async () => {
    const harness = await RouterTestingHarness.create('/clients');
    http.expectOne('/api/clients?search=').flush([]);
    await harness.fixture.whenStable();
    const input = harness.routeNativeElement?.querySelector<HTMLInputElement>('#client-search');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      type('Ac');
      http.expectNone('/api/clients?search=Ac');
      vi.advanceTimersByTime(250);
      const previous = http.expectOne('/api/clients?search=Ac');

      type('Acm');
      expect(previous.cancelled).toBe(true);
      type('Acme');
      vi.advanceTimersByTime(250);
      http.expectNone('/api/clients?search=Acm');
      http.expectOne('/api/clients?search=Acme').flush([client()]);
    } finally {
      vi.useRealTimers();
    }
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Acme Construction');

    function type(value: string): void {
      input!.value = value;
      input!.dispatchEvent(new Event('input'));
    }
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
