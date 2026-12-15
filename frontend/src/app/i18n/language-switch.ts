import { Component, inject } from '@angular/core';
import { Language } from './language';
import { LanguageService } from './language.service';
import { AccountService } from '../auth/account.service';

/** The EN / FR pill of the Figma top bar. The active language is filled. */
@Component({
  selector: 'app-language-switch',
  template: `
    <div class="switch" role="group" data-testid="language-switch" i18n-aria-label="@@app.switchLanguage" aria-label="Change language">
      @for (option of options; track option) {
        <button
          type="button"
          [attr.lang]="option"
          [attr.aria-pressed]="option === language.current"
          (click)="switchTo(option)"
        >
          {{ option.toUpperCase() }}
        </button>
      }
    </div>
  `,
  styles: `
    .switch { background: var(--bg-surface); border-radius: 999px; display: inline-flex; gap: 2px; padding: 4px; }
    button {
      background: transparent;
      border: 0;
      border-radius: 999px;
      color: var(--text-secondary);
      cursor: pointer;
      font: inherit;
      font-size: 12px;
      font-weight: 700;
      min-height: 32px;
      min-width: 40px;
    }
    button[aria-pressed='true'] { background: var(--bg-accent); color: var(--text-on-accent); cursor: default; }
  `,
})
export class LanguageSwitch {
  protected readonly language = inject(LanguageService);
  private readonly accounts = inject(AccountService);
  protected readonly options: Language[] = ['en', 'fr'];

  protected switchTo(language: Language): void {
    const account = this.accounts.account();
    if (!account) {
      this.language.switchTo(language);
      return;
    }
    this.accounts.savePreferredLanguage(language);
  }
}
