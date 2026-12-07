import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ForgotPasswordPage } from './forgot-password-page';

describe('ForgotPasswordPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPasswordPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows the same generic confirmation for a reset request', async () => {
    const fixture = TestBed.createComponent(ForgotPasswordPage);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#reset-email');
    input.value = 'unknown@example.com';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button').disabled).toBe(false);
    fixture.nativeElement.querySelector('button').click();
    const request = http.expectOne('/api/auth/password-reset');
    expect(request.request.body.email).toBe('unknown@example.com');
    request.flush({ message: 'If an account exists for that email, a password reset link has been sent.' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="reset-confirmation"]')?.textContent.trim())
      .toBe('If an account exists for that email, a password reset link has been sent.');
  });

  it('keeps the form visible and shows a generic message when the API is unavailable', async () => {
    const fixture = TestBed.createComponent(ForgotPasswordPage);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#reset-email');
    input.value = 'person@example.com';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button').click();
    const request = http.expectOne('/api/auth/password-reset');
    request.flush({}, { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.form-error')?.textContent.trim())
      .toBe('We could not process your request right now. Please try again later.');
    expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
  });
});
