import { TestBed } from '@angular/core/testing';
import { ADMIN, CLIENT, EMBROIDERY, SALES, fakeAccounts } from '../../testing/fake-auth0';
import { Account } from '../auth/account';
import { AccountService } from '../auth/account.service';
import { RoleHomePage } from './role-home-page';

describe('RoleHomePage', () => {
  function render(account: Account | null): HTMLElement {
    TestBed.configureTestingModule({
      imports: [RoleHomePage],
      providers: [{ provide: AccountService, useValue: fakeAccounts(account) }],
    });
    const fixture = TestBed.createComponent(RoleHomePage);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it.each([
    [CLIENT, 'Welcome, Julie', 'Your orders, estimates and store pickups.'],
    [SALES, 'Welcome, Marc', 'Clients, orders, estimates and billing.'],
    [EMBROIDERY, 'Welcome, Alex', 'Your embroidery jobs.'],
    [ADMIN, 'Welcome, Sophie', 'Users, stores and settings.'],
  ])('greets %s.name with the workspace of the role', (account, title, workspace) => {
    const page = render(account);

    expect(page.querySelector('h1')?.textContent).toBe(title);
    expect(page.querySelector('p')?.textContent).toBe(workspace);
  });

  it('shows nothing without an account', () => {
    expect(render(null).querySelector('[data-testid="role-home"]')).toBeNull();
  });
});
