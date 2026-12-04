import { signal } from '@angular/core';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { Account } from '../app/auth/account';

/** Stands in for the Auth0 SDK service in unit tests: no network, and it records what was asked. */
export class FakeAuth0 {
  readonly isLoading$ = new BehaviorSubject(false);
  readonly isAuthenticated$: Observable<boolean>;
  readonly loginCalls: unknown[] = [];
  readonly logoutCalls: unknown[] = [];

  constructor(authenticated: boolean) {
    this.isAuthenticated$ = of(authenticated);
  }

  loginWithRedirect(options: unknown): Observable<void> {
    this.loginCalls.push(options);
    return of(undefined);
  }

  logout(options: unknown): Observable<void> {
    this.logoutCalls.push(options);
    return of(undefined);
  }
}

/** Stands in for AccountService in page and guard tests. */
export function fakeAccounts(account: Account | null, signInProblem: 'deactivated' | null = null) {
  return {
    account: signal(account).asReadonly(),
    current: () => Promise.resolve(account),
    signingOut: false,
    signInCalls: 0,
    signIn() {
      this.signInCalls++;
    },
    signInProblem: () => signInProblem,
  };
}

export const SALES: Account = { name: 'Marc Tremblay', email: 'sales@rolomail.test', role: 'SALES_REPRESENTATIVE' };
export const CLIENT: Account = { name: 'Julie Tremblay', email: 'client@rolomail.test', role: 'BUSINESS_CLIENT' };
export const EMBROIDERY: Account = { name: 'Alex Gagnon', email: 'embroidery@rolomail.test', role: 'EMBROIDERY_EMPLOYEE' };
export const ADMIN: Account = { name: 'Sophie Martin', email: 'admin@rolomail.test', role: 'ADMINISTRATOR' };
