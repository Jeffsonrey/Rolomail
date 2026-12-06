import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Figma "Request account" (381:267). Only the address for now; the form is a later ticket. */
@Component({
  selector: 'app-request-account-page',
  imports: [RouterLink],
  template: `
    <section class="message-page">
      <h1 i18n="@@requestAccount.title">Request an account</h1>
      <p i18n="@@requestAccount.soon">Account requests open soon.</p>
      <a routerLink="/login" i18n="@@requestAccount.back">Back to sign in</a>
    </section>
  `,
})
export class RequestAccountPage {}
