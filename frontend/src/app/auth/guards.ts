import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ALL_ROLES, HOME_BY_ROLE, Role } from './account';
import { AccountService } from './account.service';

/**
 * Opens the page only for the given roles.
 * Not signed in: the login page. Signed in with another role: the 403 page.
 */
export function roleGuard(...roles: Role[]): CanActivateFn {
  return async () => {
    const accounts = inject(AccountService);
    const router = inject(Router);
    const account = await accounts.current();
    if (accounts.signingOut) {
      return false;
    }
    if (!account) {
      return router.parseUrl('/login');
    }
    return roles.includes(account.role) || router.parseUrl('/forbidden');
  };
}

/** Any signed-in role. */
export const signedInGuard = roleGuard(...ALL_ROLES);

/** "/" sends each role to its own home, and everyone else to the login page. */
export const homeGuard: CanActivateFn = async () => {
  const accounts = inject(AccountService);
  const router = inject(Router);
  const account = await accounts.current();
  if (accounts.signingOut) {
    return false;
  }
  return router.parseUrl(account ? HOME_BY_ROLE[account.role] : '/login');
};

/** The login page is for signed-out people; a signed-in person goes to their home. */
export const signedOutGuard: CanActivateFn = async () => {
  const accounts = inject(AccountService);
  const router = inject(Router);
  const account = await accounts.current();
  if (accounts.signingOut) {
    return false;
  }
  return account ? router.parseUrl(HOME_BY_ROLE[account.role]) : true;
};
