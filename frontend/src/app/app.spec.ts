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
  let accounts: ReturnType<typeof fakeAccounts>;

  function setUp(account: Account | null) {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    accounts = fakeAccounts(account);
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        { provide: RELOAD_PAGE, useValue: () => {} },
        { provide: AccountService, useValue: accounts },
        { provide: ProductService, useValue: { list: () => of([]), listActive: () => of([]) } },
        {
          provide: AccountManagementService,
          useValue: { companies: () => of([]), list: () => of({ items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 }) },
        },
      ],
    });
  }

  async function renderShell(account: Account | null): Promise<HTMLElement> {
    return (await createShell(account)).nativeElement;
  }

  async function createShell(account: Account | null) {
    setUp(account);
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    return fixture;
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

    it('links a new order for business clients only (ROL-74)', async () => {
      const client = await renderShell(CLIENT);
      expect(client.querySelector('nav a[href="/orders/new"]')?.textContent).toBe('New order');

      TestBed.resetTestingModule();
      const sales = await renderShell(SALES);
      expect(sales.querySelector('nav a[href="/orders/new"]')).toBeNull();
    });

    it('links the accounts for the administrator only', async () => {
      const admin = await renderShell(ADMIN);
      expect(admin.querySelector('nav a[href="/admin/accounts"]')?.textContent).toBe('Accounts');

      TestBed.resetTestingModule();
      const sales = await renderShell(SALES);
      expect(sales.querySelector('nav a[href="/admin/accounts"]')).toBeNull();
    });
  });

  // RM-ACC-02 Log out, criterion 1: "Log out" in the user menu ends the session.
  describe('user menu', () => {
    async function openMenu() {
      const fixture = await createShell(SALES);
      const shell: HTMLElement = fixture.nativeElement;
      document.body.appendChild(shell);
      const button = shell.querySelector<HTMLButtonElement>('[data-testid="signed-in-person"]')!;
      button.click();
      await fixture.whenStable();
      return { fixture, shell, button };
    }

    // The shell is put in the page so that focus can be checked; take it out again.
    afterEach(() => document.body.replaceChildren());

    it('starts closed, as a button that says it opens a menu', async () => {
      const shell = await renderShell(SALES);

      const button = shell.querySelector('[data-testid="signed-in-person"]')!;
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('aria-haspopup')).toBe('menu');
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(button.querySelector<HTMLImageElement>('.chevron')?.getAttribute('src')).toBe('/icons/chevron-down.svg');
      expect(shell.querySelector('[role="menu"]')).toBeNull();
    });

    it('opens with "Log out" and puts the keyboard on it', async () => {
      const { shell, button } = await openMenu();

      const item = shell.querySelector<HTMLButtonElement>('[data-testid="log-out"]')!;
      expect(button.getAttribute('aria-expanded')).toBe('true');
      expect(button.querySelector('.chevron')?.getAttribute('src')).toBe('/icons/chevron-up.svg');
      expect(item.getAttribute('role')).toBe('menuitem');
      expect(item.textContent?.trim()).toBe('Log out');
      expect(document.activeElement).toBe(item);
    });

    it('ends the session when "Log out" is chosen', async () => {
      const { fixture, shell } = await openMenu();

      shell.querySelector<HTMLButtonElement>('[data-testid="log-out"]')!.click();
      await fixture.whenStable();

      expect(accounts.signOutCalls).toBe(1);
      expect(shell.querySelector('[role="menu"]')).toBeNull();
    });

    it('closes again with a second click on the button', async () => {
      const { fixture, shell, button } = await openMenu();

      button.click();
      await fixture.whenStable();

      expect(shell.querySelector('[role="menu"]')).toBeNull();
      expect(accounts.signOutCalls).toBe(0);
    });

    it('closes with Escape and gives the keyboard back to the button', async () => {
      const { fixture, shell, button } = await openMenu();

      shell.querySelector('[data-testid="log-out"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(shell.querySelector('[role="menu"]')).toBeNull();
      expect(document.activeElement).toBe(button);
    });

    it('ignores Escape when the menu is closed', async () => {
      const fixture = await createShell(SALES);
      const shell: HTMLElement = fixture.nativeElement;
      const button = shell.querySelector<HTMLButtonElement>('[data-testid="signed-in-person"]')!;

      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await fixture.whenStable();

      expect(button.getAttribute('aria-expanded')).toBe('false');
    });

    it('closes when the keyboard focus leaves the menu (Tab)', async () => {
      const { fixture, shell } = await openMenu();
      const item = shell.querySelector<HTMLButtonElement>('[data-testid="log-out"]')!;
      const outside = shell.querySelector<HTMLElement>('.brand')!;

      item.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }));
      await fixture.whenStable();

      expect(shell.querySelector('[role="menu"]')).toBeNull();
    });

    it('closes when Tab or Shift+Tab is pressed in the menu', async () => {
      for (const shiftKey of [false, true]) {
        const { fixture, shell } = await openMenu();

        shell
          .querySelector('[data-testid="log-out"]')!
          .dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true }));
        await fixture.whenStable();

        expect(shell.querySelector('[role="menu"]')).toBeNull();
        document.body.replaceChildren();
        TestBed.resetTestingModule();
      }
    });

    it('stays open when the keyboard focus moves inside the menu', async () => {
      const { fixture, shell, button } = await openMenu();
      const item = shell.querySelector<HTMLButtonElement>('[data-testid="log-out"]')!;

      item.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: button }));
      await fixture.whenStable();

      expect(shell.querySelector('[role="menu"]')).not.toBeNull();
    });

    it('stays open when focus goes nowhere, so that a tap on "Log out" in Safari still counts', async () => {
      const { fixture, shell } = await openMenu();
      const item = shell.querySelector<HTMLButtonElement>('[data-testid="log-out"]')!;

      item.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
      await fixture.whenStable();

      expect(shell.querySelector('[role="menu"]')).not.toBeNull();
    });

    it('shows a message with "Try again" when the logout failed', async () => {
      const fixture = await createShell(SALES);
      const shell: HTMLElement = fixture.nativeElement;
      expect(shell.querySelector('[data-testid="sign-out-failed"]')).toBeNull();

      accounts.signOutFailed.set(true);
      await fixture.whenStable();

      const message = shell.querySelector('[data-testid="sign-out-failed"]')!;
      expect(message.getAttribute('role')).toBe('alert');
      expect(message.textContent).toContain('Log out did not work.');
      message.querySelector('button')!.click();
      expect(accounts.signOutCalls).toBe(1);
    });

    it('closes with a click anywhere else on the page', async () => {
      const { fixture, shell } = await openMenu();

      shell.querySelector<HTMLElement>('.brand')!.click();
      await fixture.whenStable();

      expect(shell.querySelector('[role="menu"]')).toBeNull();
    });

    it('stays open with a click inside the menu', async () => {
      const { fixture, shell } = await openMenu();

      shell.querySelector<HTMLElement>('[role="menu"]')!.click();
      await fixture.whenStable();

      expect(shell.querySelector('[role="menu"]')).not.toBeNull();
    });

    it('has the logout texts in English and French', async () => {
      const english = await import('../locale/messages.json');
      const french = await import('../../public/i18n/fr.json');

      expect(english.translations['userMenu.logOut']).toBe('Log out');
      expect(french.translations['userMenu.logOut']).toBe('Se déconnecter');
      expect(french.translations['userMenu.logOutFailed']).toContain('La déconnexion');
      expect(french.translations['userMenu.tryAgain']).toBe('Réessayer');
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

    for (const account of [CLIENT, ADMIN]) {
      it(`refuses job board access for ${account.role}`, async () => {
        expect((await open('/embroidery/jobs', account)).heading).toBe('Access denied');
      });
    }

    it('shows 403 when an embroidery employee opens the catalog', async () => {
      expect((await open('/products', EMBROIDERY)).heading).toBe('Access denied');
    });

    it('opens the catalog for a business client', async () => {
      const { heading } = await open('/products', CLIENT);
      expect(heading).toBe('Catalog');
      expect(document.title).toBe('Catalog');
    });

    it('sets a localized title on every routed page', () => {
      for (const route of routes.filter((candidate) => candidate.loadComponent)) {
        expect(route.title).toBeTruthy();
      }
    });

    it('lets only the administrator create accounts', async () => {
      expect((await open('/admin/accounts/new', ADMIN)).heading).toBe('Create account');
      TestBed.resetTestingModule();
      expect((await open('/admin/accounts/new', SALES)).heading).toBe('Access denied');
    });

    it('lets only the administrator list and open accounts', async () => {
      expect((await open('/admin/accounts', ADMIN)).heading).toBe('Accounts');
      TestBed.resetTestingModule();
      expect((await open('/admin/accounts', SALES)).heading).toBe('Access denied');
      TestBed.resetTestingModule();
      expect((await open('/admin/accounts/1', EMBROIDERY)).heading).toBe('Access denied');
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
