import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { AccountService } from '../auth/account.service';
import { Client, ClientDetail, ClientRequest } from './client.model';
import { LanguageService } from '../i18n/language.service';

describe('ClientFormPage', () => {
  let http: HttpTestingController;
  const language = { current: 'en' };

  beforeEach(() => {
    language.current = 'en';
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LanguageService, useValue: language },
        { provide: AccountService, useValue: { current: async () => ({ role: 'SALES_REPRESENTATIVE' }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows contact, pricing, credit, people and the complete order history together', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    const statuses = ['DRAFT', 'SUBMITTED', 'REVIEWED', 'APPROVED', 'IN_PRODUCTION', 'READY'] as const;
    http.expectOne('/api/clients/8').flush({
      ...client(8), approvedCredit: 125.50,
      orders: statuses.map((status, index) => ({
        id: index + 1, status, orderNumber: index && index !== 2 ? `ORD-2026-00${index}` : null,
        createdAt: '2026-12-10T12:00:00Z', submittedAt: index ? '2026-12-11T12:00:00Z' : null,
      })),
    });
    http.expectOne('/api/clients/8/users').flush([{ name: 'Casey Roy', email: 'casey@example.ca' }]);
    harness.fixture.detectChanges();
    const root = harness.routeNativeElement!;
    expect(root.querySelector<HTMLInputElement>('#contactName')!.value).toBe('Jordan Lee');
    expect(root.querySelector<HTMLInputElement>('#email')!.value).toBe('jordan@acme.ca');
    expect(root.querySelector<HTMLInputElement>('#approvedCredit')!.value).toBe('125.5');
    expect(root.querySelector('.price-level')!.textContent).toContain('Standard');
    expect(root.querySelector('.company-people')!.textContent).toContain('Casey Roy');
    const rows = Array.from(root.querySelectorAll('.client-orders tbody tr'));
    expect(rows).toHaveLength(6);
    expect(rows[0].textContent).toContain('Not numbered');
    expect(rows[2].textContent).toContain('Not numbered');
    expect(rows[0].textContent).toContain('Not submitted');
    expect(rows[0].textContent).toContain('Dec 10, 2026');
    expect(rows[1].textContent).toContain('ORD-2026-001');
    expect(rows[1].textContent).toContain('Dec 11, 2026');
    const labels = rows.map(row => row.querySelector('td:last-child')!.textContent!.trim());
    expect(labels).toEqual(['Draft', 'Submitted', 'Reviewed', 'Approved', 'In production', 'Ready']);
    expect(root.textContent).not.toContain('No orders yet.');
  });

  it('shows an explicit empty history for a client with no orders', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush(client(8));
    http.expectOne('/api/clients/8/users').flush([]);
    harness.fixture.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.client-orders')!.textContent).toContain('No orders yet.');
    expect(harness.routeNativeElement!.querySelector('.client-orders table')).toBeNull();
  });

  it('formats history dates in the selected French locale', async () => {
    language.current = 'fr';
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush({ ...client(8), orders: [{
      id: 1, status: 'SUBMITTED', orderNumber: 'ORD-2026-001',
      createdAt: '2026-12-10T00:00:00Z', submittedAt: '2026-12-11T00:00:00Z',
    }] });
    http.expectOne('/api/clients/8/users').flush([]);
    harness.fixture.detectChanges();
    expect(harness.routeNativeElement!.querySelector('.client-orders')!.textContent).toContain('10 déc. 2026');
    expect(harness.routeNativeElement!.querySelector('.client-orders')!.textContent).toContain('11 déc. 2026');
  });

  it('does not show order history when adding a client', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    expect(harness.routeNativeElement!.querySelector('.client-orders')).toBeNull();
    http.expectNone('/api/clients');
  });

  it('lets a new client select Negotiated before the first save and keeps the choice on failure', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    const selector = harness.routeNativeElement!.querySelector<HTMLSelectElement>('#newPriceLevel')!;
    expect(selector.value).toBe('STANDARD');
    setFields(harness, { newPriceLevel: 'NEGOTIATED' });
    submit(harness);
    const request = http.expectOne('/api/clients');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.priceLevel).toBe('NEGOTIATED');
    expect(request.request.body.approvedCredit).toBeNull();
    request.flush({}, { status: 500, statusText: 'Error' });
    harness.fixture.detectChanges();
    expect(selector.value).toBe('NEGOTIATED');
    expect(harness.routeNativeElement!.textContent).toContain('Client could not be saved.');
  });

  function loadPrices(harness: RouterTestingHarness): void {
    harness.fixture.detectChanges();
    http.expectOne('/api/products').flush([]);
    http.expectOne('/api/clients/8/negotiated-prices').flush([]);
    harness.fixture.detectChanges();
  }

  async function pricingDialog(priceLevel: Client['priceLevel'] = 'STANDARD', approvedCredit: number | null = 0) {
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush({ ...client(8), priceLevel, approvedCredit });
    http.expectOne('/api/clients/8/users').flush([]);
    if (priceLevel === 'NEGOTIATED') loadPrices(harness);
    else harness.fixture.detectChanges();
    const root = harness.routeNativeElement!;
    const dialog = root.querySelector<HTMLDialogElement>('dialog')!;
    // jsdom does not implement the native modal methods.
    const showModal = vi.fn(() => dialog.setAttribute('open', ''));
    const close = vi.fn(() => dialog.removeAttribute('open'));
    Object.defineProperties(dialog, {
      showModal: { value: showModal },
      close: { value: close },
    });
    const open = () => {
      root.querySelector<HTMLButtonElement>('.price-level > button')!.click();
      harness.fixture.detectChanges();
    };
    const choose = (value: Client['priceLevel']) => {
      root.querySelector<HTMLInputElement>(`input[name="priceLevel"][value="${value}"]`)!.click();
      harness.fixture.detectChanges();
    };
    const save = dialog.querySelector<HTMLButtonElement>('.picker-actions .primary')!;
    open();
    return { harness, root, dialog, showModal, close, open, choose, save };
  }

  it('shows the saved zero credit immediately when switching a client with blank credit to Negotiated', async () => {
    const { harness, root, choose, save } = await pricingDialog('STANDARD', null);
    const credit = root.querySelector<HTMLInputElement>('#approvedCredit')!;
    expect(credit.value).toBe('');
    choose('NEGOTIATED');
    save.click();
    http.expectOne('/api/clients/8/price-level').flush({ ...client(8), priceLevel: 'NEGOTIATED', approvedCredit: 0 });
    loadPrices(harness);
    expect(credit.value).toBe('0.00');
    // Saving the rest of the form must retain the default instead of clearing it again.
    submit(harness);
    const update = http.expectOne('/api/clients/8');
    expect(update.request.body.approvedCredit).toBe(0);
    expect(update.request.body.priceLevel).toBeUndefined();
    update.flush({ ...client(8), priceLevel: 'NEGOTIATED', approvedCredit: 0 });
    await harness.fixture.whenStable();
  });

  it('preserves an unsaved credit edit when a price-level save completes', async () => {
    const { harness, root, choose, save } = await pricingDialog('STANDARD', null);
    choose('NEGOTIATED');
    save.click();
    const request = http.expectOne('/api/clients/8/price-level');
    const credit = root.querySelector<HTMLInputElement>('#approvedCredit')!;
    credit.value = '125.50';
    credit.dispatchEvent(new Event('input'));
    request.flush({ ...client(8), priceLevel: 'NEGOTIATED', approvedCredit: 0 });
    loadPrices(harness);
    expect(credit.value).toBe('125.50');
  });

  it.each(['STANDARD', 'NEGOTIATED'] as const)(
    'saves a change from %s and uses the saved selection when reopened', async (initial) => {
      const { harness, root, dialog, showModal, close, open, choose, save } = await pricingDialog(initial);
      const next = initial === 'STANDARD' ? 'NEGOTIATED' : 'STANDARD';
      expect(showModal).toHaveBeenCalledOnce();
      expect(dialog.querySelector('h2')?.textContent).toBe('Price level for Acme Construction');
      expect(dialog.querySelector<HTMLInputElement>(`input[value="${initial}"]`)!.checked).toBe(true);
      choose(next);
      save.click();
      harness.fixture.detectChanges();
      const request = http.expectOne('/api/clients/8/price-level');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ priceLevel: next });
      expect(save.disabled).toBe(true);
      expect(dialog.querySelector<HTMLFieldSetElement>('fieldset')!.disabled).toBe(true);
      // Repeated clicks must not submit a second request while the first is pending.
      save.dispatchEvent(new MouseEvent('click'));
      http.expectNone('/api/clients/8/price-level');
      const cancel = new Event('cancel', { cancelable: true });
      dialog.dispatchEvent(cancel);
      expect(cancel.defaultPrevented).toBe(true);
      request.flush({ ...client(8), priceLevel: next });
      if (next === 'NEGOTIATED') loadPrices(harness);
      else harness.fixture.detectChanges();
      expect(close).toHaveBeenCalledOnce();
      expect(save.disabled).toBe(false);
      expect(root.querySelector('.price-level > p')?.textContent?.trim()).toBe(
        next === 'STANDARD' ? 'Standard' : 'Negotiated',
      );
      expect(root.textContent).toContain('Client saved successfully.');
      open();
      expect(dialog.querySelector<HTMLInputElement>(`input[value="${next}"]`)!.checked).toBe(true);
    },
  );

  it('keeps the saved level after a failed change and allows retrying', async () => {
    const { harness, root, dialog, close, choose, save } = await pricingDialog();
    choose('NEGOTIATED');
    save.click();
    http.expectOne('/api/clients/8/price-level').flush({}, { status: 500, statusText: 'Server error' });
    harness.fixture.detectChanges();
    expect(close).not.toHaveBeenCalled();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Price level could not be saved.');
    expect(root.querySelector('.price-level > p')?.textContent?.trim()).toBe('Standard');
    expect(save.disabled).toBe(false);
    save.click();
    harness.fixture.detectChanges();
    expect(dialog.querySelector('[role="alert"]')).toBeNull();
    http.expectOne('/api/clients/8/price-level').flush({ ...client(8), priceLevel: 'NEGOTIATED' });
    loadPrices(harness);
    expect(close).toHaveBeenCalledOnce();
    expect(root.querySelector('.price-level > p')?.textContent?.trim()).toBe('Negotiated');
  });

  it('discards an unsaved selection on cancel and resets the selection and error on reopening', async () => {
    const { harness, root, dialog, close, open, choose, save } = await pricingDialog();
    choose('NEGOTIATED');
    save.click();
    http.expectOne('/api/clients/8/price-level').flush({}, { status: 500, statusText: 'Server error' });
    harness.fixture.detectChanges();
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(false);
    dialog.querySelector<HTMLButtonElement>('.picker-actions .secondary')!.click();
    expect(close).toHaveBeenCalledOnce();
    open();
    expect(dialog.querySelector('[role="alert"]')).toBeNull();
    expect(dialog.querySelector<HTMLInputElement>('input[value="STANDARD"]')!.checked).toBe(true);
    expect(root.querySelector('.price-level > p')?.textContent?.trim()).toBe('Standard');
    http.expectNone('/api/clients/8/price-level');
  });

  it('selects QC for a new client and loads the saved province for an existing client', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    const province = () => harness.routeNativeElement!.querySelector<HTMLSelectElement>('#province')!;
    expect(province().value).toBe('QC');

    await harness.navigateByUrl('/clients/8');
    http.expectOne('/api/clients/8').flush({ ...client(8), province: 'ON' });
    http.expectOne('/api/clients/8/users').flush([]);
    harness.fixture.detectChanges();
    expect(province().value).toBe('ON');
  });

  it('requires company name and rejects negative approved credit before submitting', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness, { companyName: '', approvedCredit: '-1' });
    submit(harness);

    expect(harness.routeNativeElement?.textContent).toContain('Company name is required.');
    expect(harness.routeNativeElement?.textContent).toContain('Enter an amount of 0 or more.');
    http.expectNone('/api/clients');
  });

  it('requires a province or territory and validates the other form fields', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness, {
      email: 'not-an-email',
      province: '',
      postalCode: '12345',
      approvedCredit: '1.234',
      description: 'x'.repeat(2001),
    });
    submit(harness);

    expect(harness.routeNativeElement?.textContent).toContain('Enter a valid email address.');
    expect(harness.routeNativeElement?.querySelector('#province option[value="YT"]')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('#province option[value="ZZ"]')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('#province + small')?.textContent).toContain('This field is required.');
    expect(harness.routeNativeElement?.textContent).toContain('Enter a valid Canadian postal code.');
    expect(harness.routeNativeElement?.textContent).toContain('Enter an amount with up to two decimal places.');
    expect(harness.routeNativeElement?.textContent).toContain('This value is too long.');
    http.expectNone('/api/clients');
  });

  it('creates a client and shows the geocoding warning when no coordinates were found', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness, { approvedCredit: '0.00' });
    submit(harness);
    const request = http.expectOne('/api/clients');
    expect(request.request.method).toBe('POST');
    const body = request.request.body as ClientRequest;
    expect(body.companyName).toBe('Acme Construction');
    expect(body.province).toBe('QC');
    expect(body.postalCode).toBe('J4K 2V1');
    expect(body.approvedCredit).toBe(0);
    expect(body.priceLevel).toBe('STANDARD');
    request.flush({ ...client(), id: 7, geocodingWarning: true }, { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();
    http.expectOne('/api/clients/7').flush({ ...client(), id: 7, geocodingWarning: true });
    http.expectOne('/api/clients/7/users').flush([]);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Client saved successfully.');
    expect(harness.routeNativeElement?.textContent).toContain('could not find coordinates');
  });

  it('shows the duplicate-email message returned by the API', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness);
    submit(harness);
    http.expectOne('/api/clients').flush(
      { code: 'duplicateEmail', fieldErrors: { email: 'duplicateEmail' } },
      { status: 409, statusText: 'Conflict' },
    );
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('This email is already used by another client.');
  });

  it('displays field validation returned by the API and a generic save error', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness);
    submit(harness);
    http.expectOne('/api/clients').flush(
      { code: 'validationFailed', fieldErrors: { companyName: 'required' } },
      { status: 400, statusText: 'Bad request' },
    );
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Company name is required.');

    setFields(harness, { companyName: 'Acme Updated' });
    submit(harness);
    http.expectOne('/api/clients').flush({}, { status: 500, statusText: 'Server error' });
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Client could not be saved. Please try again.');
  });

  it('loads and updates an existing client while retaining its standard price level', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush(client(8));
    http.expectOne('/api/clients/8/users').flush([]);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    setFields(harness, { companyName: 'Acme Updated' });
    submit(harness);
    const request = http.expectOne('/api/clients/8');
    expect(request.request.method).toBe('PUT');
    expect((request.request.body as ClientRequest).companyName).toBe('Acme Updated');
    request.flush({ ...client(8), companyName: 'Acme Updated' });
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Client saved successfully.');
  });

  it('shows the linked people by name and email', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush(client(8));
    http.expectOne('/api/clients/8/users').flush([{ name: 'Casey Roy', email: 'casey@example.ca' }]);
    harness.fixture.detectChanges();

    const people = harness.routeNativeElement?.querySelector('.company-people');
    expect(people?.textContent).toContain('Casey Roy');
    expect(people?.textContent).toContain('casey@example.ca');
    expect(people?.textContent).not.toContain('No account yet');
  });

  it('shows the empty state and leaves the client editable when there are no linked accounts', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush(client(8));
    http.expectOne('/api/clients/8/users').flush([]);
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('No account yet');
    expect(harness.routeNativeElement?.querySelector<HTMLInputElement>('#companyName')?.disabled).toBe(false);
  });

  it('shows a People error and keeps the client form available when the lookup fails', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush(client(8));
    http.expectOne('/api/clients/8/users').flush({}, { status: 500, statusText: 'Server error' });
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Company people could not be loaded.');
    expect(harness.routeNativeElement?.textContent).not.toContain('No account yet');
    expect(harness.routeNativeElement?.querySelector('form')).not.toBeNull();
  });

  it('shows a not-found message for an unknown client', async () => {
    const harness = await RouterTestingHarness.create('/clients/999');
    http.expectOne('/api/clients/999').flush({}, { status: 404, statusText: 'Not found' });
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('This client could not be found.');
    expect(harness.routeNativeElement!.querySelector('[role="alert"]')!.textContent).toContain('This client could not be found.');
    expect(harness.routeNativeElement!.querySelector('form, .company-people, .client-orders')).toBeNull();
    expect(harness.routeNativeElement!.querySelector('#client-load-error + a')!.getAttribute('href')).toBe('/clients');
    http.expectNone('/api/clients/999/users');
  });

  it('shows a load error and hides the edit form when client details fail to load', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush({}, { status: 500, statusText: 'Server error' });
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Client details could not be loaded.');
    expect(harness.routeNativeElement?.querySelector('form')).toBeNull();
  });

  function setFields(harness: RouterTestingHarness, overrides: Partial<Record<string, string>> = {}): void {
    const values: Record<string, string> = {
      companyName: 'Acme Construction',
      contactName: 'Jordan Lee',
      email: 'jordan@acme.ca',
      phoneNumber: '450-555-0123',
      street: '100 Main Street',
      city: 'Longueuil',
      province: 'QC',
      postalCode: 'j4k 2v1',
      description: 'Workwear account',
      approvedCredit: '',
      ...overrides,
    };
    for (const [name, value] of Object.entries(values)) {
      const input = harness.routeNativeElement?.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`#${name}`);
      if (!input) continue;
      input.value = value;
      input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
    }
    harness.fixture.detectChanges();
  }

  function submit(harness: RouterTestingHarness): void {
    const form = harness.routeNativeElement?.querySelector('form');
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    harness.fixture.detectChanges();
  }

  function client(id = 1): ClientDetail {
    return {
      id,
      companyName: 'Acme Construction',
      contactName: 'Jordan Lee',
      email: 'jordan@acme.ca',
      phoneNumber: '450-555-0123',
      street: '100 Main Street',
      city: 'Longueuil',
      province: 'QC',
      postalCode: 'J4K 2V1',
      description: 'Workwear account',
      priceLevel: 'STANDARD',
      approvedCredit: 0,
      latitude: 45.5,
      longitude: -73.5,
      geocodingWarning: false,
      orders: [],
    };
  }
});
