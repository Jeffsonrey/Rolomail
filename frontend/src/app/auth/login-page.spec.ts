import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { fakeAccounts } from '../../testing/fake-auth0';
import { AccountService } from './account.service';
import { LoginPage } from './login-page';

describe('LoginPage', () => {
  function render(problem: 'deactivated' | 'serverDown' | null = null) {
    const accounts = fakeAccounts(null, problem);
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideRouter([]), { provide: AccountService, useValue: accounts }],
    });
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    return { page: fixture.nativeElement as HTMLElement, accounts };
  }

  it('shows the Figma texts and no banner', () => {
    const { page } = render();

    expect(page.querySelector('h1')?.textContent).toBe('Sign in');
    expect(page.textContent).toContain('One login for everyone. You land in the workspace of your role.');
    expect(page.textContent).toContain('From request to pickup, in one place.');
    expect(page.querySelector('[data-testid="sign-in-problem"]')).toBeNull();
  });

  it('opens Auth0 when "Sign in" is clicked', () => {
    const { page, accounts } = render();

    page.querySelector<HTMLButtonElement>('button.sign-in')!.click();

    expect(accounts.signInCalls).toBe(1);
  });

  it('shows the deactivated banner after a refused sign-in', () => {
    const { page } = render('deactivated');

    const banner = page.querySelector('[data-testid="sign-in-problem"]')!;
    expect(banner.getAttribute('role')).toBe('alert');
    expect(banner.textContent).toContain('Account deactivated');
    expect(banner.textContent).toContain('This account cannot sign in. Contact an administrator.');
  });

  it('asks to try again later when the server did not answer after the sign-in (ROL-86)', () => {
    const { page } = render('serverDown');

    const banner = page.querySelector('[data-testid="sign-in-problem"]')!;
    expect(banner.getAttribute('role')).toBe('alert');
    expect(banner.textContent).toContain('RoloMail is not answering');
    expect(banner.textContent).toContain('Please try again in a few minutes.');
    expect(banner.textContent).not.toContain('Account deactivated');
  });

  it('links to the account request page', () => {
    const { page } = render();

    expect(page.querySelector('a[href="/request-account"]')?.textContent).toBe('Request an account');
  });
});
