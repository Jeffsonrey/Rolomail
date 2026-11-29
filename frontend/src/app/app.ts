import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { LanguageService } from './i18n/language.service';

/** Empty shell: header with the language switch, then the routed page. Styling comes from Figma (ROL-12+). */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './app.html',
})
export class App {
  protected readonly language = inject(LanguageService);

  /** Each language is named in itself, so this label is the same in EN and FR. */
  protected readonly languageNames = { en: 'English', fr: 'Français' } as const;
}
