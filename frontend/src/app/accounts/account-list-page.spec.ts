import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountFilters, AccountManagementService, AccountPage, CreatedAccount } from './account-management.service';
import { AccountListPage } from './account-list-page';

const alex: CreatedAccount = { id: 3, name: 'Alex Gagnon', email: 'alex@rolomail.test', role: 'EMBROIDERY_EMPLOYEE', active: false, clientId: null };
const marc: CreatedAccount = { id: 2, name: 'Marc Tremblay', email: 'marc@rolomail.test', role: 'SALES_REPRESENTATIVE', active: true, clientId: null };

function page(items: CreatedAccount[], extra: Partial<AccountPage> = {}): AccountPage {
  return { items, page: 0, size: 20, totalItems: items.length, totalPages: items.length ? 1 : 0, ...extra };
}

describe('AccountListPage', () => {
  let list: ReturnType<typeof vi.fn>;

  function render() {
    const fixture = TestBed.createComponent(AccountListPage);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  function lastFilters(): AccountFilters {
    return list.mock.lastCall![0];
  }

  function choose(element: HTMLElement, selector: string, value: string): void {
    const select = element.querySelector<HTMLSelectElement>(selector)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
  }

  beforeEach(() => {
    list = vi.fn().mockReturnValue(of(page([alex, marc])));
    TestBed.configureTestingModule({
      imports: [AccountListPage],
      providers: [provideRouter([]), { provide: AccountManagementService, useValue: { list } }],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('lists every account with its role and status, and links each one', () => {
    const { element } = render();
    const rows = element.querySelectorAll('tbody tr');

    expect(lastFilters()).toEqual({ search: '', role: '', active: null, page: 0 });
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Alex Gagnon');
    expect(rows[0].textContent).toContain('Embroidery Employee');
    expect(rows[0].textContent).toContain('Deactivated');
    expect(rows[1].textContent).toContain('Active');
    expect(element.querySelector('a[href="/admin/accounts/2"]')?.textContent).toBe('Marc Tremblay');
    expect(element.querySelector('a[href="/admin/accounts/new"]')?.textContent).toBe('Create account');
    expect(element.querySelector('nav.pages')).toBeNull();
  });

  it('searches after a short pause, from the first page', async () => {
    vi.useFakeTimers();
    const { fixture, element } = render();
    const search = element.querySelector<HTMLInputElement>('#account-search')!;

    search.value = 'trem';
    search.dispatchEvent(new Event('input'));
    search.value = 'tremblay';
    search.dispatchEvent(new Event('input'));
    expect(list).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(250);
    fixture.detectChanges();

    expect(list).toHaveBeenCalledTimes(2);
    expect(lastFilters()).toEqual({ search: 'tremblay', role: '', active: null, page: 0 });
  });

  it('filters by role and by status', () => {
    const { element } = render();

    choose(element, '#account-filter-role', 'SALES_REPRESENTATIVE');
    expect(lastFilters()).toEqual({ search: '', role: 'SALES_REPRESENTATIVE', active: null, page: 0 });
    choose(element, '#account-filter-status', 'DEACTIVATED');
    expect(lastFilters()).toEqual({ search: '', role: 'SALES_REPRESENTATIVE', active: false, page: 0 });
    choose(element, '#account-filter-status', 'ACTIVE');
    expect(lastFilters().active).toBe(true);
    choose(element, '#account-filter-status', 'ALL');
    expect(lastFilters().active).toBeNull();
    expect(element.querySelectorAll('#account-filter-role option')).toHaveLength(5);
  });

  it('explains a search that matches nothing and clears the filters', () => {
    const { fixture, element } = render();
    list.mockReturnValueOnce(of(page([])));

    choose(element, '#account-filter-status', 'DEACTIVATED');
    fixture.detectChanges();

    const empty = element.querySelector('[data-testid="accounts-empty"]')!;
    expect(empty.textContent).toContain('No account matches your search.');
    expect(element.querySelector('table')).toBeNull();

    empty.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(lastFilters()).toEqual({ search: '', role: '', active: null, page: 0 });
    expect(element.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('says there are no accounts yet when nothing is filtered', () => {
    list.mockReturnValue(of(page([])));
    const { element } = render();

    expect(element.textContent).toContain('No accounts yet.');
    expect(element.querySelector('[data-testid="accounts-empty"] button')).toBeNull();
  });

  it('moves between pages', () => {
    list.mockReturnValue(of(page([alex], { totalItems: 45, totalPages: 3 })));
    const { fixture, element } = render();
    const [previous, next] = Array.from(element.querySelectorAll<HTMLButtonElement>('nav.pages button'));

    expect(element.querySelector('[data-testid="accounts-page"]')?.textContent).toBe('Page 1 of 3');
    expect(previous.disabled).toBe(true);

    list.mockReturnValueOnce(of(page([marc], { page: 1, totalItems: 45, totalPages: 3 })));
    next.click();
    fixture.detectChanges();

    expect(lastFilters().page).toBe(1);
    expect(element.querySelector('[data-testid="accounts-page"]')?.textContent).toBe('Page 2 of 3');
    expect(element.querySelector('tbody')?.textContent).toContain('Marc Tremblay');
    expect(previous.disabled).toBe(false);
  });

  it('offers to try again when the list cannot load', () => {
    list.mockReturnValueOnce(throwError(() => new Error('offline')));
    const { fixture, element } = render();

    expect(element.textContent).toContain('Could not load the accounts.');
    element.querySelector<HTMLButtonElement>('.text-button')!.click();
    fixture.detectChanges();
    expect(list).toHaveBeenCalledTimes(2);
    expect(element.textContent).not.toContain('Could not load the accounts.');
    expect(element.querySelectorAll('tbody tr')).toHaveLength(2);
  });
});
