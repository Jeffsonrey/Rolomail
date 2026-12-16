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
    expect(harness.routeNativeElement!.querySelector('.client-orders')!.textContent).toContain('9 déc. 2026');
    expect(harness.routeNativeElement!.querySelector('.client-orders')!.textContent).toContain('10 déc. 2026');
  });

  it.each([
    ['en', '2026-12-11T00:30:00Z', '2026-12-11T01:30:00Z', 'ORD-2026-001', 'Dec 10, 2026', 'Dec 10, 2026'],
    ['fr', '2026-12-11T00:30:00Z', '2026-12-11T01:30:00Z', 'ORD-2026-001', '10 déc. 2026', '10 déc. 2026'],
    ['en', '2027-01-01T01:30:00Z', '2027-01-01T04:30:00Z', 'ORD-2026-999', 'Dec 31, 2026', 'Dec 31, 2026'],
    ['fr', '2027-01-01T01:30:00Z', '2027-01-01T04:30:00Z', 'ORD-2026-999', '31 déc. 2026', '31 déc. 2026'],
    ['en', '2027-01-01T04:30:00Z', '2027-01-01T05:00:00Z', 'ORD-2027-001', 'Dec 31, 2026', 'Jan 1, 2027'],
    ['fr', '2027-01-01T04:30:00Z', '2027-01-01T05:00:00Z', 'ORD-2027-001', '31 déc. 2026', '1 janv. 2027'],
    ['en', '2027-07-02T03:30:00Z', '2027-07-02T04:30:00Z', 'ORD-2027-100', 'Jul 1, 2027', 'Jul 2, 2027'],
    ['fr', '2027-07-02T03:30:00Z', '2027-07-02T04:30:00Z', 'ORD-2027-100', '1 juill. 2027', '2 juill. 2027'],
  ])('uses the Toronto calendar in %s for an order created at %s', async (locale, createdAt, submittedAt, orderNumber, createdDate, submittedDate) => {
    language.current = locale;
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush({ ...client(8), orders: [{
      id: 1, status: 'SUBMITTED', orderNumber, createdAt, submittedAt,
    }] });
    http.expectOne('/api/clients/8/users').flush([]);
    harness.fixture.detectChanges();
    const row = harness.routeNativeElement!.querySelector('.client-orders tbody tr')!;
    expect(row.querySelector('th')!.textContent!.trim()).toBe(orderNumber);
    const cells = row.querySelectorAll('td');
    expect(cells[0].textContent!.trim()).toBe(createdDate);
    expect(cells[1].textContent!.trim()).toBe(submittedDate);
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

  async function pricingDialog(priceLevel: Client['priceLevel'] = 'STANDARD', approvedCredit: number | null = 0, saved = false) {
    const harness = await RouterTestingHarness.create(`/clients/8${saved ? '?saved=1' : ''}`);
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
    const heading = harness.routeNativeElement!.querySelector('#client-load-error')!;
    expect(heading.tagName).toBe('H2');
    expect(heading.getAttribute('role')).toBeNull();
    expect(heading.parentElement!.getAttribute('role')).toBe('alert');
    expect(harness.routeNativeElement!.querySelector('.panel[aria-labelledby="client-load-error"] a')!.getAttribute('href')).toBe('/clients');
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

  it('starts with an empty, quiet form and the complete province and territory list', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    const root = harness.routeNativeElement!;
    expect(root.querySelector('h1')!.textContent).toBe('Add client');
    for (const field of ['companyName', 'contactName', 'email', 'phoneNumber', 'street', 'city', 'postalCode', 'description', 'approvedCredit']) {
      expect(root.querySelector<HTMLInputElement>(`#${field}`)!.value).toBe('');
    }
    expect(Array.from(root.querySelectorAll<HTMLOptionElement>('#province option')).map(option => option.value))
      .toEqual(['', 'AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT']);
    expect(root.querySelector('.notice, .field-error')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });

  it.each(['companyName', 'contactName', 'email', 'phoneNumber', 'street', 'city', 'province', 'postalCode'])(
    'refuses an empty %s and shows the error at that field', async (field) => {
      const harness = await RouterTestingHarness.create('/clients/new');
      setFields(harness, { [field]: '' });
      submit(harness);
      expect(harness.routeNativeElement!.querySelector(`#${field} + .field-error`)!.textContent)
        .toBe(field === 'companyName' ? 'Company name is required.' : 'This field is required.');
      http.expectNone('/api/clients');
    },
  );

  it.each([
    ['companyName', 150], ['contactName', 150], ['email', 254], ['phoneNumber', 20],
    ['street', 150], ['city', 100], ['description', 2000],
  ] as const)('accepts the maximum %s length and refuses the next character', async (field, limit) => {
    const harness = await RouterTestingHarness.create('/clients/new');
    // A valid email whose total length is exactly the application limit, including domain labels.
    const atLimit = field === 'email' ? `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}` : 'x'.repeat(limit);
    setFields(harness, { [field]: atLimit });
    submit(harness);
    const valid = http.expectOne('/api/clients');
    expect(valid.request.body[field]).toBe(atLimit);
    expect(harness.routeNativeElement!.querySelectorAll('.field-error')).toHaveLength(0);
    valid.flush({}, { status: 503, statusText: 'Unavailable' });
    setFields(harness, { [field]: field === 'email' ? `a${atLimit}` : `${atLimit}x` });
    submit(harness);
    expect(harness.routeNativeElement!.querySelector(`#${field} + .field-error`)!.textContent)
      .toBe(field === 'email' ? 'Enter a valid email address.' : 'This value is too long.');
    http.expectNone('/api/clients');
  });

  it.each(['J4K2V1', 'j4k 2v1', 'J4K-2V1'])('accepts Canadian postal code %s', async (postalCode) => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness, { postalCode });
    submit(harness);
    http.expectOne('/api/clients').flush({}, { status: 503, statusText: 'Unavailable' });
    expect(harness.routeNativeElement!.querySelector('#postalCode + .field-error')).toBeNull();
  });

  it.each(['!J4K2V1', 'J4K2V1!', 'J4K  2V1', '123456'])('refuses malformed postal code %s', async (postalCode) => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness, { postalCode });
    submit(harness);
    expect(harness.routeNativeElement!.querySelector('#postalCode + .field-error')!.textContent)
      .toBe('Enter a valid Canadian postal code.');
    http.expectNone('/api/clients');
  });

  it.each([
    ['', null], ['0', 0], ['125', 125], ['12.5', 12.5], ['12,50', 12.5], ['125.50', 125.5],
  ])('sends approved credit %s as %s', async (input, amount) => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness, { approvedCredit: input as string, description: '  Workwear account  ' });
    submit(harness);
    const request = http.expectOne('/api/clients');
    expect(request.request.body.approvedCredit).toBe(amount);
    expect(request.request.body.description).toBe('Workwear account');
    expect(harness.routeNativeElement!.querySelectorAll('.field-error')).toHaveLength(0);
    request.flush({}, { status: 503, statusText: 'Unavailable' });
  });

  it.each(['', '   '])('sends a blank description as null (%j)', async (description) => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness, { description });
    submit(harness);
    const request = http.expectOne('/api/clients');
    expect(request.request.body.description).toBeNull();
    request.flush({}, { status: 503, statusText: 'Unavailable' });
  });

  it('shows loading states and faithfully loads saved contact fields and optional values', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    const root = harness.routeNativeElement!;
    expect(root.querySelector('[role="status"]')!.textContent).toBe('Loading clients…');
    expect(root.querySelector('form')).toBeNull();
    http.expectOne('/api/clients/8').flush({ ...client(8), province: 'on', description: null, approvedCredit: null, orders: undefined });
    await harness.fixture.whenStable();
    expect(root.querySelector('h1')!.textContent).toBe('Edit client');
    const expected = { companyName: 'Acme Construction', contactName: 'Jordan Lee', email: 'jordan@acme.ca',
      phoneNumber: '450-555-0123', street: '100 Main Street', city: 'Longueuil', province: 'ON',
      postalCode: 'J4K 2V1', description: '', approvedCredit: '' };
    for (const [field, value] of Object.entries(expected)) {
      expect(root.querySelector<HTMLInputElement>(`#${field}`)!.value).toBe(value);
    }
    expect(root.querySelector('.company-people [role="status"]')!.textContent).toBe('Loading company people.');
    expect(root.querySelector('.client-orders')!.textContent).toContain('No orders yet.');
    http.expectOne('/api/clients/8/users').flush([]);
  });

  it('leaves an unrecognized saved province unselected instead of silently changing it', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush({ ...client(8), province: 'ZZ' });
    http.expectOne('/api/clients/8/users').flush([]);
    harness.fixture.detectChanges();
    expect(harness.routeNativeElement!.querySelector<HTMLSelectElement>('#province')!.value).toBe('');
    submit(harness);
    expect(harness.routeNativeElement!.querySelector('#province + .field-error')!.textContent).toBe('This field is required.');
    http.expectNone('/api/clients/8');
  });

  it('loads a saved description and fractional credit without losing either on update', async () => {
    const harness = await RouterTestingHarness.create('/clients/8');
    http.expectOne('/api/clients/8').flush({ ...client(8), description: 'Special instructions', approvedCredit: 125.5 });
    http.expectOne('/api/clients/8/users').flush([]);
    harness.fixture.detectChanges();
    submit(harness);
    const request = http.expectOne('/api/clients/8');
    expect(request.request.body).toEqual({
      companyName: 'Acme Construction', contactName: 'Jordan Lee', email: 'jordan@acme.ca',
      phoneNumber: '450-555-0123', street: '100 Main Street', city: 'Longueuil', province: 'QC',
      postalCode: 'J4K 2V1', description: 'Special instructions', approvedCredit: 125.5,
    });
    request.flush(client(8));
    await harness.fixture.whenStable();
  });

  it('sends only one save while pending, clears errors on retry, and re-enables saving after success', async () => {
    const harness = await RouterTestingHarness.create('/clients/8?saved=1');
    http.expectOne('/api/clients/8').flush(client(8));
    http.expectOne('/api/clients/8/users').flush([]);
    harness.fixture.detectChanges();
    const root = harness.routeNativeElement!;
    expect(root.textContent).toContain('Client saved successfully.');
    submit(harness);
    const request = http.expectOne('/api/clients/8');
    const save = root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(save.disabled).toBe(true);
    expect(save.textContent).toContain('Saving…');
    expect(root.textContent).not.toContain('Client saved successfully.');
    submit(harness);
    http.expectNone('/api/clients/8');
    request.flush({}, { status: 503, statusText: 'Unavailable' });
    await harness.fixture.whenStable();
    expect(save.disabled).toBe(false);
    expect(root.querySelector('form')).not.toBeNull();
    expect(root.textContent).toContain('Client could not be saved.');
    submit(harness);
    expect(root.textContent).not.toContain('Client could not be saved.');
    http.expectOne('/api/clients/8').flush({ ...client(8), companyName: 'Renamed Company', approvedCredit: 45.6 });
    await harness.fixture.whenStable();
    expect(save.disabled).toBe(false);
    expect(root.querySelector<HTMLInputElement>('#approvedCredit')!.value).toBe('45.60');
    expect(root.querySelector('#newPriceLevel')).toBeNull();
    submit(harness);
    const nextSave = http.expectOne('/api/clients/8');
    expect(nextSave.request.method).toBe('PUT');
    expect(nextSave.request.body.priceLevel).toBeUndefined();
    nextSave.flush(client(8));
    await harness.fixture.whenStable();
  });

  it.each([
    ['companyName', 'required', 'Company name is required.'],
    ['companyName', 'maxlength', 'This value is too long.'],
    ['contactName', 'required', 'This field is required.'],
    ['email', 'invalidEmail', 'Enter a valid email address.'],
    ['province', 'invalidProvince', 'Select a valid Canadian province or territory.'],
    ['postalCode', 'invalidPostalCode', 'Enter a valid Canadian postal code.'],
    ['approvedCredit', 'creditNonNegative', 'Enter an amount of 0 or more.'],
    ['approvedCredit', 'invalidCredit', 'Enter an amount with up to two decimal places.'],
    ['description', 'maxlength', 'This value is too long.'],
  ])('shows server validation for %s/%s and clears it after editing', async (field, code, message) => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness);
    submit(harness);
    http.expectOne('/api/clients').flush({ code: 'validationFailed', fieldErrors: { [field]: code } }, { status: 400, statusText: 'Bad request' });
    await harness.fixture.whenStable();
    const root = harness.routeNativeElement!;
    expect(root.querySelector(`#${field} ~ .field-error`)!.textContent).toBe(message);
    setFields(harness);
    expect(root.querySelector(`#${field} ~ .field-error`)).toBeNull();
  });

  it.each([
    [409, { code: 'conflict' }], [409, null], [503, { code: 'duplicateEmail' }], [400, null], [503, null],
    [503, { fieldErrors: { companyName: 'required' } }],
  ])('shows the generic save error for status %s with body %j', async (status, body) => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness);
    submit(harness);
    http.expectOne('/api/clients').flush(body, { status: status as number, statusText: 'Request failed' });
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement!.querySelector('[role="alert"]')!.textContent).toBe('Client could not be saved. Please try again.');
    expect(harness.routeNativeElement!.querySelector('.field-error')).toBeNull();
  });

  it.each([null, 27.4])('reflects saved price-level credit %s and clears the old saved banner while pending', async (approvedCredit) => {
    const { harness, root, save } = await pricingDialog('STANDARD', 125, true);
    expect(root.textContent).toContain('Client saved successfully.');
    save.click();
    harness.fixture.detectChanges();
    expect(root.textContent).not.toContain('Client saved successfully.');
    http.expectOne('/api/clients/8/price-level').flush({ ...client(8), approvedCredit });
    await harness.fixture.whenStable();
    expect(root.querySelector<HTMLInputElement>('#approvedCredit')!.value).toBe(approvedCredit === null ? '' : '27.40');
    expect(root.textContent).toContain('Client saved successfully.');
  });

  it.each(['obsoleteField', 'constructor', 'toString'])(
    'keeps the form usable and shows a generic error for unknown server field %s', async (field) => {
      const harness = await RouterTestingHarness.create('/clients/new');
      setFields(harness);
      submit(harness);
      http.expectOne('/api/clients').flush({ fieldErrors: { [field]: 'required' } }, { status: 400, statusText: 'Bad request' });
      await harness.fixture.whenStable();
      expect(harness.routeNativeElement!.querySelector('[role="alert"]')!.textContent)
        .toBe('Client could not be saved. Please try again.');
      expect(harness.routeNativeElement!.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
    },
  );

  it('displays known validation errors even when the server also sends an unknown field', async () => {
    const harness = await RouterTestingHarness.create('/clients/new');
    setFields(harness);
    submit(harness);
    http.expectOne('/api/clients').flush({ fieldErrors: { obsoleteField: 'required', city: 'required' } }, { status: 400, statusText: 'Bad request' });
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement!.querySelector('#city + .field-error')!.textContent).toBe('This field is required.');
    expect(harness.routeNativeElement!.querySelector('[role="alert"]')).toBeNull();
  });

  it('clears a saved credit edit so a later price-level change can show the new server credit', async () => {
    const { harness, root, dialog, open, choose, save } = await pricingDialog();
    dialog.querySelector<HTMLButtonElement>('.picker-actions .secondary')!.click();
    setFields(harness, { approvedCredit: '' });
    submit(harness);
    http.expectOne('/api/clients/8').flush({ ...client(8), approvedCredit: null });
    await harness.fixture.whenStable();
    expect(root.querySelector<HTMLInputElement>('#approvedCredit')!.value).toBe('');
    open();
    choose('NEGOTIATED');
    save.click();
    http.expectOne('/api/clients/8/price-level').flush({ ...client(8), priceLevel: 'NEGOTIATED', approvedCredit: 0 });
    loadPrices(harness);
    expect(root.querySelector<HTMLInputElement>('#approvedCredit')!.value).toBe('0.00');
  });

  it('updates the price-save result asynchronously while preserving an unsaved credit edit', async () => {
    const { harness, root, save } = await pricingDialog('STANDARD', 125);
    setFields(harness, { approvedCredit: '130.00' });
    save.click();
    await harness.fixture.whenStable();
    const request = http.expectOne('/api/clients/8/price-level');
    expect(save.disabled).toBe(true);
    expect(root.textContent).not.toContain('Client saved successfully.');
    request.flush({ ...client(8), approvedCredit: 125 });
    await harness.fixture.whenStable();
    expect(save.disabled).toBe(false);
    expect(root.querySelector<HTMLInputElement>('#approvedCredit')!.value).toBe('130.00');
    expect(root.textContent).toContain('Client saved successfully.');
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
