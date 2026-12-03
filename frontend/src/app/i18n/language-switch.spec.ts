import { TestBed } from '@angular/core/testing';
import { LANGUAGE_STORAGE_KEY } from './language';
import { LanguageSwitch } from './language-switch';
import { RELOAD_PAGE } from './language.service';

describe('LanguageSwitch', () => {
  let reload: ReturnType<typeof vi.fn>;

  function render(saved: 'en' | 'fr') {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, saved);
    reload = vi.fn();
    TestBed.configureTestingModule({
      imports: [LanguageSwitch],
      providers: [{ provide: RELOAD_PAGE, useValue: reload }],
    });
    const fixture = TestBed.createComponent(LanguageSwitch);
    fixture.detectChanges();
    const [en, fr] = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    return { group: fixture.nativeElement.querySelector('[role="group"]') as HTMLElement, en, fr };
  }

  afterEach(() => localStorage.clear());

  it('fills the active language', () => {
    const { group, en, fr } = render('en');

    expect(group.getAttribute('aria-label')).toBe('Change language');
    expect(en.textContent?.trim()).toBe('EN');
    expect(en.getAttribute('aria-pressed')).toBe('true');
    expect(fr.getAttribute('aria-pressed')).toBe('false');
    expect(fr.getAttribute('lang')).toBe('fr');
  });

  it('switches to French when FR is clicked', () => {
    const { fr } = render('en');

    fr.click();

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('fr');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does nothing when the active language is clicked', () => {
    const { fr } = render('fr');

    fr.click();

    expect(reload).not.toHaveBeenCalled();
  });
});
