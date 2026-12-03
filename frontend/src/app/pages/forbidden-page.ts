import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Shown when a signed-in person opens a page of another role (403). */
@Component({
  selector: 'app-forbidden-page',
  imports: [RouterLink],
  template: `
    <section class="message-page">
      <p class="message-code">403</p>
      <h1 i18n="@@forbidden.title">Access denied</h1>
      <p i18n="@@forbidden.text">Your role cannot open this page.</p>
      <a routerLink="/" i18n="@@forbidden.backHome">Back to my home</a>
    </section>
  `,
})
export class ForbiddenPage {}
