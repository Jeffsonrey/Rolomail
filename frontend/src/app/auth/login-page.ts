import { AuthHero } from './auth-hero';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountService } from './account.service';

/**
 * Figma "Login" (381:2). The email and password are typed on the Auth0 page, which also shows
 * "Wrong password". This page shows the "Account deactivated" banner when RoloMail refused the account, and asks
 * to try again later when the server did not answer after the sign-in (ROL-86).
 */
@Component({
  selector: 'app-login-page',
  imports: [RouterLink, AuthHero],
  templateUrl: './login-page.html',
  styleUrl: './login-page.css',
})
export class LoginPage {
  private readonly accounts = inject(AccountService);

  protected readonly problem = this.accounts.signInProblem();

  protected signIn(): void {
    this.accounts.signIn();
  }
}
