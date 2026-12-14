import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { filter, firstValueFrom, switchMap, take } from 'rxjs';
import { LanguageService } from '../i18n/language.service';
import { Language } from '../i18n/language';
import { Account } from './account';

/** Why the last sign-in was refused. Kept in the tab's storage because the Auth0 logout leaves the app. */
export const SIGN_IN_PROBLEM_KEY = 'rolomail.signInProblem';

/**
 * Why the login page opened (ROL-86): the account was deactivated (now or while working), or the server did not
 * answer after the Auth0 sign-in. Only "deactivated" needs the tab's storage: the server error keeps the Auth0
 * session, so the app never leaves.
 */
export type SignInProblem = 'deactivated' | 'serverDown';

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

  /** The last /api/me call got no answer (or a server error), so nobody could be signed in to RoloMail. */
  private serverDown = false;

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
    this.serverDown = false;
    const uiLocales = this.language.current === 'fr' ? 'fr-CA fr' : 'en';
    this.auth0.loginWithRedirect({ authorizationParams: { ui_locales: uiLocales } }).subscribe();
  }

  /** Saves a signed-in person's language choice, then reloads the app in that language. */
  savePreferredLanguage(language: Language): void {
    const preferredLanguage = language === 'fr' ? 'FR' : 'EN';
    firstValueFrom(this.http.put<Account>('/api/me/language', { language: preferredLanguage }))
      .then((account) => {
        this.signedIn.set(account);
        this.language.switchTo(language);
      })
      .catch(() => {
        // Still switch locally if the API is temporarily unavailable; the next switch can retry saving.
        this.language.switchTo(language);
      });
  }

  /** The reason the last sign-in was refused, if any. */
  signInProblem(): SignInProblem | null {
    if (this.window.sessionStorage.getItem(SIGN_IN_PROBLEM_KEY) === 'deactivated') {
      return 'deactivated';
    }
    return this.serverDown ? 'serverDown' : null;
  }

  /**
   * An API call answered ACCOUNT_DEACTIVATED while the person was working (ROL-86): sign them out, and the login
   * page explains why. Called by the access lost interceptor; a second call while signing out does nothing.
   */
  accessLost(): void {
    if (!this.signingOut) {
      this.signOutBecause('deactivated');
    }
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
      this.serverDown = false;
      this.signedIn.set(account);
      this.language.applyAccountLanguage(account.preferredLanguage);
      return account;
    } catch (error) {
      // 403 = deactivated, or no RoloMail account for this Auth0 user. Both get the same message.
      if (error instanceof HttpErrorResponse && error.status === 403) {
        this.accessLost();
      } else if (error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500)) {
        // No answer, or the proxy could not reach the server: the login page asks to try again later.
        this.serverDown = true;
      }
      return null;
    }
  }

  /** "Log out" in the user menu. */
  signOut(): void {
    this.window.sessionStorage.removeItem(SIGN_IN_PROBLEM_KEY);
    this.serverDown = false;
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
