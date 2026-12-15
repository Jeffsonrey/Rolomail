import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { AccountService } from '../auth/account.service';

const contact = {
  contactName: 'Jordan Lee', email: 'jordan@example.ca', phoneNumber: '450-555-0123',
  street: '100 Main Street, Unit 2', city: 'Longueuil', province: 'QC', postalCode: 'J4K 2V1',
};
const company = { ...contact, id: 8, version: '0:0', companyName: 'Own Company', geocodingWarning: false };

describe('CompanyInformationPage', () => {
  let http: HttpTestingController;
  let role: string;
  beforeEach(() => {
    role = 'BUSINESS_CLIENT';
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(),
      { provide: AccountService, useValue: { current: async () => ({ role }) } },
    ] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  async function open() {
    const harness = await RouterTestingHarness.create('/business-client/company');
    http.expectOne('/api/clients/me/contact').flush(company);
    harness.detectChanges();
    return harness;
  }
  function fill(harness: RouterTestingHarness, field: string, value: string) {
    const input = harness.routeNativeElement!.querySelector<HTMLInputElement>(`#${field}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();
  }
  function submit(harness: RouterTestingHarness) {
    harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    harness.detectChanges();
  }

  it('loads only own contact, saves only editable fields, and shows the normalized response immediately', async () => {
    const harness = await open();
    expect(harness.routeNativeElement!.textContent).toContain('Own Company');
    expect(harness.routeNativeElement!.querySelector('#approvedCredit')).toBeNull();
    expect(harness.routeNativeElement!.querySelector('#companyName')).toBeNull();
    fill(harness, 'street', '200 Main Street, Unit 4');
    fill(harness, 'postalCode', 'j4k2v1');
    submit(harness);
    const request = http.expectOne('/api/clients/me/contact');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ ...contact, expectedCompanyId: 8, expectedVersion: '0:0', street: '200 Main Street, Unit 4', postalCode: 'J4K2V1' });
    expect(harness.routeNativeElement!.querySelector('fieldset')!.disabled).toBe(true);
    submit(harness);
    http.expectNone('/api/clients/me/contact');
    request.flush({ ...company, street: '200 Main Street, Unit 4', geocodingWarning: true });
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Company information saved successfully.');
    expect(harness.routeNativeElement!.textContent).toContain('Your company information was saved, but');
    expect(harness.routeNativeElement!.textContent).toContain('could not find coordinates');
    expect(harness.routeNativeElement!.querySelector<HTMLInputElement>('#postalCode')!.value).toBe('J4K 2V1');
    fill(harness, 'contactName', 'Updated Contact');
    expect(harness.routeNativeElement!.textContent).not.toContain('Company information saved successfully.');
  });

  it('validates required fields, email and postal code before sending a request', async () => {
    const harness = await open();
    fill(harness, 'contactName', '   ');
    fill(harness, 'email', 'invalid');
    fill(harness, 'postalCode', 'bad');
    submit(harness);
    http.expectNone('/api/clients/me/contact');
    expect(harness.routeNativeElement!.textContent).toContain('This field is required.');
    expect(harness.routeNativeElement!.textContent).toContain('Enter a valid email address.');
    expect(harness.routeNativeElement!.textContent).toContain('Enter a valid Canadian postal code.');
    expect(harness.routeNativeElement!.querySelector('#email')!.getAttribute('aria-describedby')).toBe('email-error');
  });

  it('shows duplicate-email and server validation errors, preserves edits on failure and allows retry', async () => {
    const harness = await open();
    fill(harness, 'email', 'taken@example.ca');
    submit(harness);
    http.expectOne('/api/clients/me/contact').flush({ code: 'duplicateEmail', fieldErrors: { email: 'duplicateEmail' } }, { status: 409, statusText: 'Conflict' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('This email is already used by another client.');
    fill(harness, 'email', 'available@example.ca');
    submit(harness);
    http.expectOne('/api/clients/me/contact').flush({ fieldErrors: { province: 'invalidProvince' } }, { status: 400, statusText: 'Bad request' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Select a valid Canadian province or territory.');
    submit(harness);
    http.expectOne('/api/clients/me/contact').flush({}, { status: 500, statusText: 'Server error' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Company information could not be saved.');
    expect(harness.routeNativeElement!.querySelector<HTMLInputElement>('#email')!.value).toBe('available@example.ca');
    submit(harness);
    http.expectOne('/api/clients/me/contact').flush({ ...company, email: 'available@example.ca' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Company information saved successfully.');
  });

  it.each([409, 500])('hides the form after a load failure (%s) and allows retry', async (status) => {
    const harness = await RouterTestingHarness.create('/business-client/company');
    http.expectOne('/api/clients/me/contact').flush({ code: status === 409 ? 'company_required' : 'error' }, { status, statusText: 'Error' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('form')).toBeNull();
    expect(harness.routeNativeElement!.textContent).toContain(status === 409 ? 'Contact an administrator' : 'Company information could not be loaded.');
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button')!.click();
    http.expectOne('/api/clients/me/contact').flush(company);
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('form')).not.toBeNull();
  });

  it('refuses the company page to staff', async () => {
    role = 'SALES_REPRESENTATIVE';
    const harness = await RouterTestingHarness.create('/business-client/company');
    expect(harness.routeNativeElement!.textContent).toContain('Access denied');
    http.expectNone('/api/clients/me/contact');
  });

  it('requires an explicit reload after a company or version conflict and submits the fresh identifiers', async () => {
    const harness = await open();
    fill(harness, 'phoneNumber', '450-555-0999');
    submit(harness);
    http.expectOne('/api/clients/me/contact').flush({ code: 'companyContactChanged', fieldErrors: {} }, { status: 409, statusText: 'Conflict' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Reload the latest information before saving again.');
    expect(harness.routeNativeElement!.querySelector('fieldset')!.disabled).toBe(true);
    expect(harness.routeNativeElement!.querySelector<HTMLInputElement>('#phoneNumber')!.value).toBe('450-555-0999');
    submit(harness);
    http.expectNone('/api/clients/me/contact');
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button.secondary')!.click();
    http.expectOne('/api/clients/me/contact').flush({ ...company, id: 12, version: '1:2', companyName: 'Reassigned Company' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Reassigned Company');
    submit(harness);
    const request = http.expectOne('/api/clients/me/contact');
    expect(request.request.body.expectedCompanyId).toBe(12);
    expect(request.request.body.expectedVersion).toBe('1:2');
    request.flush({ ...company, id: 12, version: '1:3' });
    harness.detectChanges();
    submit(harness);
    const next = http.expectOne('/api/clients/me/contact');
    expect(next.request.body.expectedVersion).toBe('1:3');
    next.flush({ ...company, id: 12, version: '1:3' });
  });
});
