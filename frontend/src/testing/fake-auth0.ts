import { signal } from '@angular/core';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { Account } from '../app/auth/account';

/** Stands in for the Auth0 SDK service in unit tests: no network, and it records what was asked. */
export class FakeAuth0 {
  readonly isLoading$ = new BehaviorSubject(false);
  readonly isAuthenticated$: BehaviorSubject<boolean>;
  readonly loginCalls: unknown[] = [];
  readonly logoutCalls: unknown[] = [];
  /** Set to true to make the next logouts fail before leaving the app. */
  failLogout = false;

  constructor(authenticated: boolean) {
    this.isAuthenticated$ = new BehaviorSubject(authenticated);
  }

  loginWithRedirect(options: unknown): Observable<void> {
    this.loginCalls.push(options);
    return of(undefined);
  }

  /** Like Auth0: afterwards, nobody is signed in any more. */
  logout(options: unknown): Observable<void> {
    this.logoutCalls.push(options);
    if (this.failLogout) {
      return throwError(() => new Error('Auth0 could not be reached'));
    }
    this.isAuthenticated$.next(false);
    return of(undefined);
  }
}

/** Stands in for AccountService in page and guard tests. */
export function fakeAccounts(account: Account | null, signInProblem: 'deactivated' | 'serverDown' | null = null) {
  return {
    account: signal(account).asReadonly(),
    current: () => Promise.resolve(account),
    signingOut: false,
    signInCalls: 0,
    signIn() {
      this.signInCalls++;
    },
    signOutFailed: signal(false),
    signOutCalls: 0,
    signOut() {
      this.signOutCalls++;
    },
    signInProblem: () => signInProblem,
  };
}

export const SALES: Account = { name: 'Marc Tremblay', email: 'sales@rolomail.test', role: 'SALES_REPRESENTATIVE' };
export const CLIENT: Account = { name: 'Julie Tremblay', email: 'client@rolomail.test', role: 'BUSINESS_CLIENT' };
export const EMBROIDERY: Account = { name: 'Alex Gagnon', email: 'embroidery@rolomail.test', role: 'EMBROIDERY_EMPLOYEE' };
export const ADMIN: Account = { name: 'Sophie Martin', email: 'admin@rolomail.test', role: 'ADMINISTRATOR' };
