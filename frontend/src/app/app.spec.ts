import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { ADMIN, CLIENT, EMBROIDERY, SALES, fakeAccounts } from '../testing/fake-auth0';
import { AccountManagementService } from './accounts/account-management.service';
import { App } from './app';
import { routes } from './app.routes';
import { Account } from './auth/account';
import { AccountService } from './auth/account.service';
import { LANGUAGE_STORAGE_KEY } from './i18n/language';
import { RELOAD_PAGE } from './i18n/language.service';
import { ProductService } from './products/product.service';

describe('App shell', () => {
  function setUp(account: Account | null) {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        { provide: RELOAD_PAGE, useValue: () => {} },
        { provide: AccountService, useValue: fakeAccounts(account) },
        { provide: ProductService, useValue: { list: () => of([]) } },
        { provide: AccountManagementService, useValue: { companies: () => of([]) } },
      ],
    });
  }

  async function renderShell(account: Account | null): Promise<HTMLElement> {
    setUp(account);
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return fixture.nativeElement;
  }

  async function open(address: string, account: Account | null) {
    setUp(account);
    const harness = await RouterTestingHarness.create(address);
    return { heading: harness.routeNativeElement?.querySelector('h1')?.textContent, harness };
  }

  afterEach(() => localStorage.clear());

  describe('top bar', () => {
    it('shows only the brand and the language switch when signed out', async () => {
      const shell = await renderShell(null);

      expect(shell.querySelector('.brand')?.textContent).toBe('RoloMail');
      expect(shell.querySelector('[data-testid="language-switch"]')).not.toBeNull();
      expect(shell.querySelector('nav')).toBeNull();
      expect(shell.querySelector('[data-testid="signed-in-person"]')).toBeNull();
    });

    it('shows the name, initials and role of the signed-in person', async () => {
      const shell = await renderShell(SALES);

      const person = shell.querySelector('[data-testid="signed-in-person"]')!;
      expect(person.querySelector('.person-name')?.textContent).toBe('Marc Tremblay');
      expect(person.querySelector('.person-role')?.textContent).toBe('Sales Representative');
      expect(person.querySelector('.avatar')?.textContent).toBe('MT');
    });

    it('links the catalog for clients and sales representatives only', async () => {
      const sales = await renderShell(SALES);
      expect(sales.querySelector('nav a[href="/products"]')).not.toBeNull();
      expect(sales.querySelector('nav a[href="/sales"]')?.textContent).toBe('Home');

      TestBed.resetTestingModule();
      const embroidery = await renderShell(EMBROIDERY);
      expect(embroidery.querySelector('nav a[href="/products"]')).toBeNull();
    });

    it('links account creation for the administrator only', async () => {
      const admin = await renderShell(ADMIN);
      expect(admin.querySelector('nav a[href="/admin/accounts/new"]')?.textContent).toBe('Create account');

      TestBed.resetTestingModule();
      const sales = await renderShell(SALES);
      expect(sales.querySelector('nav a[href="/admin/accounts/new"]')).toBeNull();
    });
  });

  describe('pages', () => {
    it('shows the login page to a signed-out person at "/"', async () => {
      const { heading, harness } = await open('/', null);

      expect(heading).toBe('Sign in');
      expect(harness.routeNativeElement?.querySelector('a[href="/forgot-password"]')).not.toBeNull();
      expect(harness.routeNativeElement?.textContent).toContain('Request an account');
    });

    it('sends a signed-out person from a role page to the login page', async () => {
      expect((await open('/admin', null)).heading).toBe('Sign in');
    });

    it('opens the password reset page when signed out', async () => {
      expect((await open('/forgot-password', null)).heading).toBe('Forgot your password?');
    });

    it('opens the account request page when signed out', async () => {
      expect((await open('/request-account', null)).heading).toBe('Request an account');
    });

    it('opens the home of the role at "/"', async () => {
      expect((await open('/', ADMIN)).heading).toBe('Welcome, Sophie');
    });

    it('shows 403 for a page of another role', async () => {
      expect((await open('/admin', CLIENT)).heading).toBe('Access denied');
    });

    it('shows 403 when an embroidery employee opens the catalog', async () => {
      expect((await open('/products', EMBROIDERY)).heading).toBe('Access denied');
    });

    it('opens the catalog for a business client', async () => {
      expect((await open('/products', CLIENT)).heading).toBe('Catalog');
    });

    it('lets only the administrator create accounts', async () => {
      expect((await open('/admin/accounts/new', ADMIN)).heading).toBe('Create account');
      TestBed.resetTestingModule();
      expect((await open('/admin/accounts/new', SALES)).heading).toBe('Access denied');
    });

    it('lets only sales representatives add products', async () => {
      expect((await open('/products/new', CLIENT)).heading).toBe('Access denied');
    });

    it('loads the code of every page', async () => {
      for (const route of routes.filter((r) => r.loadComponent)) {
        expect(await route.loadComponent!()).toBeTruthy();
      }
    });

    it('shows the not-found page for an unknown address', async () => {
      expect((await open('/does-not-exist', null)).heading).toBe('Page not found');
    });
  });
});
