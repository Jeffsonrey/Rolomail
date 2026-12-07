import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { filter, firstValueFrom, switchMap, take } from 'rxjs';
import { LanguageService } from '../i18n/language.service';
import { Account } from './account';

/** Why the last sign-in was refused. Kept in the tab's storage because the Auth0 logout leaves the app. */
export const SIGN_IN_PROBLEM_KEY = 'rolomail.signInProblem';
export type SignInProblem = 'deactivated';

/**
 * The one place that knows who is signed in.
 * Auth0 proves who the person is; GET /api/me says which RoloMail account and role they have.
 */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly auth0 = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly language = inject(LanguageService);
  private readonly window = inject(DOCUMENT).defaultView!;

  private readonly signedIn = signal<Account | null>(null);
  private pending: Promise<Account | null> | null = null;

  /** The signed-in account, or null. Shown in the top bar. */
  readonly account = this.signedIn.asReadonly();

  /** True while the person is being signed out of Auth0, so that no page opens meanwhile. */
  signingOut = false;

  private readonly logOutFailed = signal(false);

  /** True when the last "Log out" did not reach Auth0; the person is still signed in and can try again. */
  readonly signOutFailed = this.logOutFailed.asReadonly();

  /** Asks the server once, then remembers the answer. Null when nobody (allowed) is signed in. */
  current(): Promise<Account | null> {
    const known = this.signedIn();
    if (known) {
      return Promise.resolve(known);
    }
    this.pending ??= this.load().finally(() => (this.pending = null));
    return this.pending;
  }

  /** Opens the Auth0 sign-in page in the current language. */
  signIn(): void {
    this.window.sessionStorage.removeItem(SIGN_IN_PROBLEM_KEY);
    const uiLocales = this.language.current === 'fr' ? 'fr-CA fr' : 'en';
    this.auth0.loginWithRedirect({ authorizationParams: { ui_locales: uiLocales } }).subscribe();
  }

  /** The reason the last sign-in was refused, if any. */
  signInProblem(): SignInProblem | null {
    return this.window.sessionStorage.getItem(SIGN_IN_PROBLEM_KEY) === 'deactivated' ? 'deactivated' : null;
  }

  private async load(): Promise<Account | null> {
    const authenticated = await firstValueFrom(
      this.auth0.isLoading$.pipe(
        filter((loading) => !loading),
        switchMap(() => this.auth0.isAuthenticated$),
        take(1),
      ),
    );
    if (!authenticated) {
      return null;
    }
    try {
      const account = await firstValueFrom(this.http.get<Account>('/api/me'));
      this.signedIn.set(account);
      return account;
    } catch (error) {
      // 403 = deactivated, or no RoloMail account for this Auth0 user. Both get the same message.
      if (error instanceof HttpErrorResponse && error.status === 403) {
        this.signOutBecause('deactivated');
      }
      return null;
    }
  }

  /** "Log out" in the user menu. */
  signOut(): void {
    this.window.sessionStorage.removeItem(SIGN_IN_PROBLEM_KEY);
    this.endSession(this.signedIn());
  }

  private signOutBecause(problem: SignInProblem): void {
    this.window.sessionStorage.setItem(SIGN_IN_PROBLEM_KEY, problem);
    this.endSession(null);
  }

  /**
   * Forgets the account and role here. The Auth0 SDK then deletes the stored tokens and sends the browser to
   * Auth0, which ends its own session (otherwise the next "Sign in" would let the same person straight back in)
   * and comes back to the login page. The API keeps no session, so there is nothing to end there.
   * If the logout fails before leaving the app, the pages open again and `keep` stays signed in, so that
   * "Log out" can be tried again.
   */
  private endSession(keep: Account | null): void {
    this.signingOut = true;
    this.logOutFailed.set(false);
    this.signedIn.set(null);
    this.auth0.logout({ logoutParams: { returnTo: `${this.window.location.origin}/login` } }).subscribe({
      error: () => {
        this.signingOut = false;
        this.signedIn.set(keep);
        this.logOutFailed.set(true);
      },
    });
  }
}
