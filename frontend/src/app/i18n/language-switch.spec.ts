import { TestBed } from '@angular/core/testing';
import { AccountService } from '../auth/account.service';
import { SALES } from '../../testing/fake-auth0';
import { LANGUAGE_STORAGE_KEY } from './language';
import { LanguageSwitch } from './language-switch';
import { RELOAD_PAGE } from './language.service';

describe('LanguageSwitch', () => {
  let reload: ReturnType<typeof vi.fn>;

  function render(saved: 'en' | 'fr', signedIn = false) {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, saved);
    reload = vi.fn();
    const accounts = {
      account: vi.fn().mockReturnValue(signedIn ? SALES : null),
      savePreferredLanguage: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [LanguageSwitch],
      providers: [
        { provide: RELOAD_PAGE, useValue: reload },
        { provide: AccountService, useValue: accounts },
      ],
    });
    const fixture = TestBed.createComponent(LanguageSwitch);
    fixture.detectChanges();
    const [en, fr] = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    return { group: fixture.nativeElement.querySelector('[role="group"]') as HTMLElement, en, fr, accounts };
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
    const { fr, accounts } = render('en');

    fr.click();

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('fr');
    expect(reload).toHaveBeenCalledOnce();
    expect(accounts.savePreferredLanguage).not.toHaveBeenCalled();
  });

  it('does nothing when the active language is clicked', () => {
    const { fr } = render('fr');

    fr.click();

    expect(reload).not.toHaveBeenCalled();
  });

  it('saves the selected language for a signed-in account', () => {
    const { fr, accounts } = render('en', true);

    fr.click();

    expect(accounts.savePreferredLanguage).toHaveBeenCalledWith('fr');
    expect(reload).not.toHaveBeenCalled();
  });
});
