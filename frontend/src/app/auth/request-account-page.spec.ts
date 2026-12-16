import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RequestAccountPage } from './request-account-page';

describe('RequestAccountPage', () => {
  const valid = { companyName: 'ABC', contactName: 'Julie', email: 'julie@example.ca', phone: '450 555 0123', address: '123 Main' };
  const url = '/api/account-requests';

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(RequestAccountPage);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    function submit(values: Record<string, string>) {
      for (const [key, value] of Object.entries(values)) {
        const input = page.querySelector<HTMLInputElement>('#' + key)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    }
    return { fixture, page, submit, http: TestBed.inject(HttpTestingController) };
  }

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('focuses the missing field and prevents submission if a control is disabled', () => {
    const { page, submit, http } = setup();
    page.querySelector<HTMLInputElement>('#address')!.disabled = true;
    submit({ ...valid, contactName: ' ' });
    http.expectNone(url);
    expect(document.activeElement).toBe(page.querySelector('#contactName'));
    expect(page.querySelector('#address-error')?.textContent).toContain('Address is required.');
  });

  it('shows localized server errors in form order and clears only the edited field', () => {
    const { page, fixture, submit, http } = setup();
    submit({ ...valid, companyName: 'ABC <West>', email: 'a..b@example.ca' });
    http.expectOne(url).flush({
      code: 'invalid_request', fieldErrors: { email: 'backend email', companyName: 'backend pattern' },
    }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(document.activeElement).toBe(page.querySelector('#companyName'));
    expect(page.querySelector('#companyName-error')?.textContent).toContain('Remove angle brackets');
    expect(page.textContent).not.toContain('backend');
    page.querySelector('#companyName')!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(page.querySelector('#companyName-error')).toBeNull();
    expect(page.querySelector('#email-error')?.textContent).toContain('Enter a valid email.');
  });

  it('keeps the generic failure when no server field matches the form', () => {
    const { page, fixture, submit, http } = setup();
    submit(valid);
    http.expectOne(url).flush({
      code: 'invalid_request', fieldErrors: { unknown: 'invalid' },
    }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Please try again later.');
  });

  it('keeps the duplicate warning until the email changes', () => {
    const { page, fixture, submit, http } = setup();
    submit(valid);
    http.expectOne(url).flush({}, { status: 409, statusText: 'Conflict' });
    page.querySelector('#phone')!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(page.querySelector('#email-error')?.textContent).toContain('This email is already used.');
    page.querySelector('#email')!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]')).toBeNull();
  });

  it('clears a transient failure after editing and accepts a successful empty response', () => {
    const { page, fixture, submit, http } = setup();
    submit(valid);
    http.expectOne(url).error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Please try again later.');
    const phone = page.querySelector<HTMLInputElement>('#phone')!;
    phone.value = '(450) 555-1234';
    phone.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]')).toBeNull();
    submit({});
    const retry = http.expectOne(url);
    expect(retry.request.body.phone).toBe(phone.value);
    retry.flush(null, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
    expect(page.querySelector('h1')?.textContent).toBe('Request sent');
    expect(page.querySelector('.warning')).toBeNull();
  });

  it('shows required messages under all five fields and rejects invalid formats', () => {
    const { page, submit } = setup();
    submit({ companyName: '  ' });
    expect(page.querySelectorAll('.fields small')).toHaveLength(5);
    expect(page.querySelector('#companyName-error')?.textContent).toContain('Company name is required.');
    submit({ ...valid, email: 'julie@abc', phone: '450 555 01' });
    expect(page.querySelector('#email-error')?.textContent).toContain('Enter a valid email.');
    expect(page.querySelector('#phone-error')?.textContent).toContain('Enter 10 digits.');
  });

  it('posts trimmed details once and confirms only after success', () => {
    const { page, fixture, http, submit } = setup();
    submit({ ...valid, companyName: ' ABC ' });
    submit(valid);
    const request = http.expectOne({ method: 'POST', url });
    expect(request.request.body).toEqual(valid);
    expect(page.querySelector('button')?.disabled).toBe(true);
    request.flush({ geocodingWarning: false }, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
    expect(page.querySelector('h1')?.textContent).toBe('Request sent');
    expect(page.querySelector('.warning')).toBeNull();
  });

  it('keeps the original address and confirms a save without coordinates', () => {
    const { page, fixture, http, submit } = setup();
    const address = ' 825 rue Saint-Laurent Ouest, local 71, Montréal, qc h1a1a1 ';
    submit({ ...valid, address });
    const request = http.expectOne(url);
    expect(request.request.body.address).toBe(address);
    request.flush({ geocodingWarning: true }, { status: 201, statusText: 'Created' });
    fixture.detectChanges();
    expect(page.querySelector('h1')?.textContent).toBe('Request sent');
    expect(page.querySelector('.warning')?.textContent).toContain('Your request was saved');
    expect(page.querySelector('form')).toBeNull();
  });

  it('preserves details after BR-18 and allows a retry with another email', () => {
    const { page, fixture, http, submit } = setup();
    submit(valid);
    http.expectOne(url).flush({}, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Request not sent – This email already has an account or a pending request.');
    expect(page.querySelector('#email-error')?.textContent).toContain('This email is already used.');
    submit({ email: 'other@example.ca' });
    const retry = http.expectOne(url);
    expect(retry.request.body.companyName).toBe('ABC');
    retry.flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(page.textContent).toContain('Please try again later.');
  });
});
