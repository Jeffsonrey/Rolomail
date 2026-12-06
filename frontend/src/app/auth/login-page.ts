import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountService } from './account.service';

/**
 * Figma "Login" (381:2). The email and password are typed on the Auth0 page, which also shows
 * "Wrong password". This page shows the "Account deactivated" banner when RoloMail refused the account.
 */
@Component({
  selector: 'app-login-page',
  imports: [RouterLink],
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
