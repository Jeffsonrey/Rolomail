import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  template: `
    <h1 i18n="@@home.title">Welcome to RoloMail</h1>
    <a routerLink="/forgot-password" i18n="@@auth.reset.link">Forgot password?</a>
  `,
})
export class HomePage {}
