import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';
import { LANGUAGE_STORAGE_KEY } from './i18n/language';
import { RELOAD_PAGE } from './i18n/language.service';

describe('App shell', () => {
  let reload: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    reload = vi.fn();
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), { provide: RELOAD_PAGE, useValue: reload }],
    });
  });

  afterEach(() => localStorage.clear());

  it('offers French when the page is in English', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="language-switch"]');

    expect(button.textContent?.trim()).toBe('Français');
    expect(button.getAttribute('aria-label')).toBe('Change language');
  });

  it('switches to French when the button is clicked', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    fixture.nativeElement.querySelector('[data-testid="language-switch"]').click();

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('fr');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('shows the home page at /', async () => {
    const harness = await RouterTestingHarness.create('/');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Welcome to RoloMail');
    expect(harness.routeNativeElement?.querySelector('a')?.textContent.trim()).toBe('Forgot password?');
  });

  it('opens the password reset form at /forgot-password', async () => {
    const harness = await RouterTestingHarness.create('/forgot-password');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Forgot your password?');
    expect(harness.routeNativeElement?.querySelector('#reset-email')).not.toBeNull();
  });

  it('shows the not-found page for an unknown address', async () => {
    const harness = await RouterTestingHarness.create('/does-not-exist');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Page not found');
  });
});
