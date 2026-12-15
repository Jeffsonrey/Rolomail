import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { FakeAuth0, SALES } from '../../testing/fake-auth0';
import { LANGUAGE_STORAGE_KEY } from '../i18n/language';
import { RELOAD_PAGE } from '../i18n/language.service';
import { AccountService, SIGN_IN_PROBLEM_KEY } from './account.service';

describe('AccountService', () => {
  let auth0: FakeAuth0;
  let http: HttpTestingController;

  function createService(
    authenticated: boolean,
    language: 'en' | 'fr' = 'en',
    reload: () => void = () => {},
  ): AccountService {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    auth0 = new FakeAuth0(authenticated);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth0 },
        { provide: RELOAD_PAGE, useValue: reload },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(AccountService);
  }

  afterEach(() => {
    http.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('gives no account and asks nothing when nobody is signed in to Auth0', async () => {
    const service = createService(false);

    expect(await service.current()).toBeNull();
    expect(service.account()).toBeNull();
  });

  it('loads the account and role from /api/me, then remembers it', async () => {
    const service = createService(true);

    const loading = service.current();
    await vi.waitFor(() => http.expectOne('/api/me').flush(SALES));

    expect(await loading).toEqual(SALES);
    expect(service.account()).toEqual(SALES);
    expect(await service.current()).toEqual(SALES);
  });

  it('saves a signed-in language choice through the account API', async () => {
    const reload = vi.fn();
    const service = createService(true, 'en', reload);
    const loading = service.current();
    await vi.waitFor(() => http.expectOne('/api/me').flush(SALES));
    await loading;

    service.savePreferredLanguage('fr');
    await vi.waitFor(() =>
      http.expectOne('/api/me/language').flush({ ...SALES, preferredLanguage: 'FR' }),
    );
    await Promise.resolve();

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('fr');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('still switches the app language when saving to the account API fails', async () => {
    const reload = vi.fn();
    const service = createService(true, 'en', reload);
    const loading = service.current();
    await vi.waitFor(() => http.expectOne('/api/me').flush(SALES));
    await loading;

    service.savePreferredLanguage('fr');
    await vi.waitFor(() =>
      http.expectOne('/api/me/language').flush(null, { status: 503, statusText: 'Unavailable' }),
    );
    await Promise.resolve();

    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('fr');
    expect(reload).toHaveBeenCalledOnce();
    expect(service.account()).toEqual(SALES);
  });

  it('asks the server only once when two pages ask at the same time', async () => {
    const service = createService(true);

    const first = service.current();
    const second = service.current();
    await vi.waitFor(() => http.expectOne('/api/me').flush(SALES));

    expect(await first).toEqual(SALES);
    expect(await second).toEqual(SALES);
  });

  it('waits until Auth0 has finished loading', async () => {
    const service = createService(true);
    auth0.isLoading$.next(true);

    const loading = service.current();
    await Promise.resolve();
    http.expectNone('/api/me');

    auth0.isLoading$.next(false);
    await vi.waitFor(() => http.expectOne('/api/me').flush(SALES));
    expect(await loading).toEqual(SALES);
  });

  it('signs a deactivated account out of Auth0 and keeps the reason for the login page', async () => {
    const service = createService(true);

    const loading = service.current();
    await vi.waitFor(() =>
      http.expectOne('/api/me').flush({ code: 'ACCOUNT_DEACTIVATED' }, { status: 403, statusText: 'Forbidden' }),
    );

    expect(await loading).toBeNull();
    expect(service.signingOut).toBe(true);
    expect(service.signInProblem()).toBe('deactivated');
    expect(auth0.logoutCalls).toEqual([{ logoutParams: { returnTo: `${location.origin}/login` } }]);
  });

  it('gives no account, without signing out, when the server fails', async () => {
    const service = createService(true);

    const loading = service.current();
    await vi.waitFor(() => http.expectOne('/api/me').flush(null, { status: 500, statusText: 'Server Error' }));

    expect(await loading).toBeNull();
    expect(service.signingOut).toBe(false);
    expect(auth0.logoutCalls).toEqual([]);
    expect(service.signInProblem()).toBe('serverDown');
  });

  // ROL-86, criterion 1: the login page asks to try again later when the server does not answer.
  it('remembers that the server did not answer, and forgets it once the server answers again', async () => {
    const service = createService(true);

    const first = service.current();
    await vi.waitFor(() => http.expectOne('/api/me').error(new ProgressEvent('error'), { status: 0 }));
    expect(await first).toBeNull();
    expect(service.signInProblem()).toBe('serverDown');

    const second = service.current();
    await vi.waitFor(() => http.expectOne('/api/me').flush(SALES));
    expect(await second).toEqual(SALES);
    expect(service.signInProblem()).toBeNull();
  });

  it('does not call a refused request a server problem', async () => {
    const service = createService(true);

    const loading = service.current();
    await vi.waitFor(() => http.expectOne('/api/me').flush(null, { status: 401, statusText: 'Unauthorized' }));

    expect(await loading).toBeNull();
    expect(service.signInProblem()).toBeNull();
  });

  it('forgets the server problem when the person signs in again', async () => {
    const service = createService(true);
    const loading = service.current();
    await vi.waitFor(() => http.expectOne('/api/me').flush(null, { status: 503, statusText: 'Unavailable' }));
    await loading;

    service.signIn();

    expect(service.signInProblem()).toBeNull();
  });

  // ROL-86, criterion 2: deactivated while working.
  it('signs out once, with the deactivated reason, when access is lost', () => {
    const service = createService(true);

    service.accessLost();
    service.accessLost();

    expect(service.signingOut).toBe(true);
    expect(service.signInProblem()).toBe('deactivated');
    expect(auth0.logoutCalls).toEqual([{ logoutParams: { returnTo: `${location.origin}/login` } }]);
  });

  it('opens the Auth0 page in English and forgets the last problem', () => {
    const service = createService(false, 'en');
    sessionStorage.setItem(SIGN_IN_PROBLEM_KEY, 'deactivated');

    service.signIn();

    expect(auth0.loginCalls).toEqual([{ authorizationParams: { ui_locales: 'en' } }]);
    expect(service.signInProblem()).toBeNull();
  });

  it('opens the Auth0 page in French when the app is in French', () => {
    const service = createService(false, 'fr');

    service.signIn();

    expect(auth0.loginCalls).toEqual([{ authorizationParams: { ui_locales: 'fr-CA fr' } }]);
  });

  describe('signOut (RM-ACC-02 Log out)', () => {
    async function signedInService(): Promise<AccountService> {
      const service = createService(true);
      const loading = service.current();
      await vi.waitFor(() => http.expectOne('/api/me').flush(SALES));
      await loading;
      return service;
    }

    it('forgets the account and role, and ends the Auth0 session with a return to the login page', async () => {
      const service = await signedInService();

      service.signOut();

      expect(service.account()).toBeNull();
      expect(service.signingOut).toBe(true);
      expect(auth0.logoutCalls).toEqual([{ logoutParams: { returnTo: `${location.origin}/login` } }]);
    });

    it('clears an old sign-in problem, so the login page shows no warning', async () => {
      const service = await signedInService();
      sessionStorage.setItem(SIGN_IN_PROBLEM_KEY, 'deactivated');

      service.signOut();

      expect(service.signInProblem()).toBeNull();
    });

    it('clears an old server problem too', async () => {
      const service = createService(true);
      const loading = service.current();
      await vi.waitFor(() => http.expectOne('/api/me').flush(null, { status: 502, statusText: 'Bad Gateway' }));
      await loading;

      service.signOut();

      expect(service.signInProblem()).toBeNull();
    });

    it('keeps the person signed in and lets them try again when the Auth0 logout fails', async () => {
      const service = await signedInService();
      auth0.failLogout = true;

      service.signOut();

      expect(service.account()).toEqual(SALES);
      expect(service.signingOut).toBe(false);
      expect(service.signOutFailed()).toBe(true);

      auth0.failLogout = false;
      service.signOut();

      expect(service.signOutFailed()).toBe(false);
      expect(service.account()).toBeNull();
      expect(auth0.logoutCalls.length).toBe(2);
    });

    it('lets the login page open when a deactivated account cannot be signed out of Auth0', async () => {
      const service = createService(true);
      auth0.failLogout = true;

      const loading = service.current();
      await vi.waitFor(() =>
        http.expectOne('/api/me').flush({ code: 'ACCOUNT_DEACTIVATED' }, { status: 403, statusText: 'Forbidden' }),
      );

      expect(await loading).toBeNull();
      expect(service.account()).toBeNull();
      expect(service.signingOut).toBe(false);
      expect(service.signInProblem()).toBe('deactivated');
    });

    it('gives no account any more after logout, without asking the server again', async () => {
      const service = await signedInService();

      service.signOut();

      expect(await service.current()).toBeNull();
      http.expectNone('/api/me');
    });
  });

  it('ignores an unknown sign-in problem', () => {
    const service = createService(false);
    sessionStorage.setItem(SIGN_IN_PROBLEM_KEY, 'something-else');

    expect(service.signInProblem()).toBeNull();
  });
});
