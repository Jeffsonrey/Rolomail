import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountManagementService } from './account-management.service';
import { AccountListPage } from './account-list-page';

describe('AccountListPage', () => {
  let list: ReturnType<typeof vi.fn>;

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(AccountListPage);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  beforeEach(() => {
    list = vi.fn().mockReturnValue(of([
      { id: 3, name: 'Alex Gagnon', email: 'alex@rolomail.test', role: 'EMBROIDERY_EMPLOYEE', active: false, clientId: null },
      { id: 2, name: 'Marc Tremblay', email: 'marc@rolomail.test', role: 'SALES_REPRESENTATIVE', active: true, clientId: null },
    ]));
    TestBed.configureTestingModule({
      imports: [AccountListPage],
      providers: [provideRouter([]), { provide: AccountManagementService, useValue: { list } }],
    });
  });

  it('lists every account with its role and status, and links each one', () => {
    const page = render();
    const rows = page.querySelectorAll('tbody tr');

    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Alex Gagnon');
    expect(rows[0].textContent).toContain('Embroidery Employee');
    expect(rows[0].textContent).toContain('Deactivated');
    expect(rows[1].textContent).toContain('Active');
    expect(page.querySelector('a[href="/admin/accounts/2"]')?.textContent).toBe('Marc Tremblay');
    expect(page.querySelector('a[href="/admin/accounts/new"]')?.textContent).toBe('Create account');
  });

  it('offers to try again when the list cannot load', () => {
    list.mockReturnValueOnce(throwError(() => new Error('offline')));
    const page = render();

    expect(page.textContent).toContain('Could not load the accounts.');
    page.querySelector<HTMLButtonElement>('.text-button')!.click();
    expect(list).toHaveBeenCalledTimes(2);
  });
});
