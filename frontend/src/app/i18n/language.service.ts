import { DOCUMENT, Injectable, InjectionToken, inject } from '@angular/core';
import { LANGUAGE_STORAGE_KEY, Language, readLanguage } from './language';

/** Reloads the page. A token so tests can replace it (jsdom cannot reload). */
export const RELOAD_PAGE = new InjectionToken<() => void>('RELOAD_PAGE', {
  factory: () => {
    const window = inject(DOCUMENT).defaultView!;
    return () => window.location.reload();
  },
});

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly window = inject(DOCUMENT).defaultView!;
  private readonly reload = inject(RELOAD_PAGE);

  readonly current: Language = readLanguage(this.window.localStorage, this.window.navigator.language);

  get other(): Language {
    return this.current === 'en' ? 'fr' : 'en';
  }

  /** Saves the choice and reloads, so main.ts loads the new translation file. */
  switchTo(language: Language): void {
    if (language === this.current) {
      return;
    }
    this.window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    this.reload();
  }

  /** Applies a signed-in account preference once the account is known, overriding the browser choice. */
  applyAccountLanguage(preferred: 'EN' | 'FR' | null | undefined): void {
    if (!preferred) {
      return;
    }
    const language: Language = preferred === 'FR' ? 'fr' : 'en';
    if (language === this.current) {
      return;
    }
    this.window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    this.reload();
  }
}
