import { TestBed } from '@angular/core/testing';
import { LANGUAGE_STORAGE_KEY } from './language';
import { LanguageService, RELOAD_PAGE } from './language.service';

describe('LanguageService', () => {
  let reload: ReturnType<typeof vi.fn>;

  function createService(saved: 'en' | 'fr'): LanguageService {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, saved);
    reload = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: RELOAD_PAGE, useValue: reload }] });
    return TestBed.inject(LanguageService);
  }

  afterEach(() => localStorage.clear());

  it('starts with the saved language and offers the other one', () => {
    const service = createService('fr');

    expect(service.current).toBe('fr');
    expect(service.other).toBe('en');
  });

  it('saves the new language and reloads the page', () => {
    const service = createService('en');

    service.switchTo('fr');

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('fr');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does nothing when the language is already active', () => {
    const service = createService('en');

    service.switchTo('en');

    expect(reload).not.toHaveBeenCalled();
  });

  it('applies an account preference and reloads when it differs from the browser choice', () => {
    const service = createService('en');

    service.applyAccountLanguage('FR');

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('fr');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('keeps the existing browser choice when the account has no preference', () => {
    const service = createService('fr');

    service.applyAccountLanguage(null);

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('fr');
    expect(reload).not.toHaveBeenCalled();
  });
});
