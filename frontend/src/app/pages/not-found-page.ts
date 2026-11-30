import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  template: `
    <h1 i18n="@@notFound.title">Page not found</h1>
    <a routerLink="/" i18n="@@notFound.backHome">Back to the home page</a>
  `,
})
export class NotFoundPage {}
