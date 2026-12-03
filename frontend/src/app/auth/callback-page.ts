import { Component, DOCUMENT, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';

/**
 * Where Auth0 sends the person back after signing in.
 * Creating the Auth0 service is enough: it reads the code in the address, gets the tokens, then opens "/".
 */
@Component({
  selector: 'app-callback-page',
  template: `<p class="status-page" role="status" i18n="@@callback.signingIn">Signing you in…</p>`,
})
export class CallbackPage {
  constructor() {
    inject(AuthService);
    // Opened by hand, without an Auth0 answer: nothing to finish.
    const search = inject(DOCUMENT).defaultView!.location.search;
    if (!new URLSearchParams(search).has('state')) {
      inject(Router).navigateByUrl('/');
    }
  }
}
