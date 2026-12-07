import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { CLIENT, FakeAuth0, SALES, fakeAccounts } from '../../testing/fake-auth0';
import { RELOAD_PAGE } from '../i18n/language.service';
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

  // RM-ACC-02, criterion 2: after "Log out", a protected page asks to log in again.
  describe('after logout', () => {
    it('sends the person from a protected page to the login page', async () => {
      const auth0 = new FakeAuth0(true);
      const configure = () => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
          providers: [
            provideRouter([]),
            provideHttpClient(),
            provideHttpClientTesting(),
            { provide: AuthService, useValue: auth0 },
            { provide: RELOAD_PAGE, useValue: () => {} },
          ],
        });
      };
      const guard = () =>
        TestBed.runInInjectionContext(() =>
          roleGuard('SALES_REPRESENTATIVE')({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
        );

      configure();
      const opening = guard();
      await vi.waitFor(() => TestBed.inject(HttpTestingController).expectOne('/api/me').flush(SALES));
      expect(await opening).toBe(true);

      TestBed.inject(AccountService).signOut();

      // Auth0 brings the browser back to the app, which starts again from scratch.
      configure();
      const result = await guard();
      expect(result instanceof UrlTree && result.toString()).toBe('/login');
      TestBed.inject(HttpTestingController).verify();
      localStorage.clear();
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
