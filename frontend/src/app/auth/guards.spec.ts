import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { CLIENT, SALES, fakeAccounts } from '../../testing/fake-auth0';
import { Account } from './account';
import { AccountService } from './account.service';
import { homeGuard, roleGuard, signedInGuard, signedOutGuard } from './guards';

describe('route guards', () => {
  async function run(guard: CanActivateFn, account: Account | null, signingOut = false) {
    const accounts = { ...fakeAccounts(account), signingOut };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AccountService, useValue: accounts }],
    });
    const result = await TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
    return result instanceof UrlTree ? result.toString() : result;
  }

  describe('roleGuard', () => {
    it('opens the page for an allowed role', async () => {
      expect(await run(roleGuard('BUSINESS_CLIENT', 'SALES_REPRESENTATIVE'), CLIENT)).toBe(true);
    });

    it('sends another role to the 403 page', async () => {
      expect(await run(roleGuard('SALES_REPRESENTATIVE'), CLIENT)).toBe('/forbidden');
    });

    it('sends a signed-out person to the login page', async () => {
      expect(await run(roleGuard('SALES_REPRESENTATIVE'), null)).toBe('/login');
    });

    it('opens nothing while a refused account is being signed out', async () => {
      expect(await run(roleGuard('SALES_REPRESENTATIVE'), null, true)).toBe(false);
    });

    it('lets every role through signedInGuard', async () => {
      expect(await run(signedInGuard, SALES)).toBe(true);
    });
  });

  describe('homeGuard', () => {
    it('sends each role to its own home', async () => {
      expect(await run(homeGuard, SALES)).toBe('/sales');
      TestBed.resetTestingModule();
      expect(await run(homeGuard, CLIENT)).toBe('/business-client');
    });

    it('sends a signed-out person to the login page', async () => {
      expect(await run(homeGuard, null)).toBe('/login');
    });

    it('opens nothing while signing out', async () => {
      expect(await run(homeGuard, null, true)).toBe(false);
    });
  });

  describe('signedOutGuard', () => {
    it('shows the login page to a signed-out person', async () => {
      expect(await run(signedOutGuard, null)).toBe(true);
    });

    it('sends a signed-in person to their home', async () => {
      expect(await run(signedOutGuard, SALES)).toBe('/sales');
    });

    it('opens nothing while signing out', async () => {
      expect(await run(signedOutGuard, null, true)).toBe(false);
    });
  });
});
