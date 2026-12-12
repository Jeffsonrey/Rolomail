import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { AccountDetails, AccountManagementService } from './account-management.service';
import { AccountDetailPage } from './account-detail-page';

const marc: AccountDetails = {
  id: 2, name: 'Marc Tremblay', email: 'marc@rolomail.test', role: 'SALES_REPRESENTATIVE', active: true,
  clientId: null, companyName: null,
  history: [{
    occurredAt: '2026-12-01T15:00:00Z', actorEmail: 'admin@rolomail.test', action: 'ACCOUNT_CREATED',
    details: 'role=SALES_REPRESENTATIVE', changes: [{ field: 'role', from: null, to: 'SALES_REPRESENTATIVE' }],
  }],
};

describe('AccountDetailPage', () => {
  let api: { companies: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; setActive: ReturnType<typeof vi.fn> };
  let signedInEmail: string;

  function render(): ComponentFixture<AccountDetailPage> {
    const fixture = TestBed.createComponent(AccountDetailPage);
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: ComponentFixture<AccountDetailPage>): string => fixture.nativeElement.textContent;
  const button = (fixture: ComponentFixture<AccountDetailPage>, label: string): HTMLButtonElement =>
    [...fixture.nativeElement.querySelectorAll('button')].find((b: HTMLButtonElement) => b.textContent?.trim() === label);

  function fill(fixture: ComponentFixture<AccountDetailPage>, values: Record<string, string>): void {
    for (const [id, value] of Object.entries(values)) {
      const field = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement | HTMLSelectElement;
      field.value = value;
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
      fixture.detectChanges();
    }
  }

  function submit(fixture: ComponentFixture<AccountDetailPage>): void {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    signedInEmail = 'admin@rolomail.test';
    api = {
      companies: vi.fn().mockReturnValue(of([{ id: 4, name: 'Acme Construction' }])),
      get: vi.fn().mockReturnValue(of(marc)),
      update: vi.fn(),
      setActive: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [AccountDetailPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '2' }) } } },
        { provide: AccountManagementService, useValue: api },
        { provide: AccountService, useValue: { account: () => ({ name: 'Sophie', email: signedInEmail, role: 'ADMINISTRATOR' }) } },
      ],
    });
  });

  it('shows the account, its status and its history', () => {
    const fixture = render();

    expect(api.get).toHaveBeenCalledWith(2);
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Marc Tremblay');
    expect(text(fixture)).toContain('marc@rolomail.test · Sales Representative');
    expect(text(fixture)).toContain('Active');
    expect(text(fixture)).toContain('Account created');
    expect(text(fixture)).toContain('admin@rolomail.test');
    expect((fixture.nativeElement.querySelector('#name') as HTMLInputElement).value).toBe('Marc Tremblay');
  });

  it('shows each change in plain words, with role and company names', () => {
    api.get.mockReturnValue(of({
      ...marc,
      history: [
        ...marc.history,
        {
          occurredAt: '2026-12-02T15:00:00Z', actorEmail: 'admin@rolomail.test', action: 'ACCOUNT_UPDATED',
          details: 'role: SALES_REPRESENTATIVE -> BUSINESS_CLIENT, clientId: null -> 3',
          changes: [
            { field: 'role', from: 'SALES_REPRESENTATIVE', to: 'BUSINESS_CLIENT' },
            { field: 'company', from: null, to: 'Acme Construction' },
          ],
        },
        { occurredAt: '2026-12-03T15:00:00Z', actorEmail: 'admin@rolomail.test', action: 'ACCOUNT_UPDATED', details: 'odd text', changes: [] },
      ],
    }));
    const fixture = render();
    const lines = Array.from(fixture.nativeElement.querySelectorAll('.history > li') as NodeListOf<HTMLElement>)
      .map((line) => line.textContent!.replace(/\s+/g, ' '));

    expect(lines[0]).toContain('Role: Sales Representative');
    expect(lines[0]).not.toContain('→');
    expect(lines[1]).toContain('Role: Sales Representative → Business Client');
    expect(lines[1]).toContain('Company: none → Acme Construction');
    expect(lines[1]).not.toContain('clientId');
    expect(lines[2]).toContain('odd text');
  });

  it('saves a new name and role and shows the change at once', () => {
    api.update.mockReturnValue(of({
      ...marc, name: 'Marc Tremblay-Roy', role: 'EMBROIDERY_EMPLOYEE',
      history: [...marc.history, {
        occurredAt: '2026-12-02T15:00:00Z', actorEmail: 'admin@rolomail.test', action: 'ACCOUNT_UPDATED',
        details: 'name: Marc Tremblay -> Marc Tremblay-Roy', changes: [{ field: 'name', from: 'Marc Tremblay', to: 'Marc Tremblay-Roy' }],
      }],
    }));
    const fixture = render();
    fill(fixture, { name: ' Marc Tremblay-Roy ', role: 'EMBROIDERY_EMPLOYEE' });

    submit(fixture);

    expect(api.update).toHaveBeenCalledWith(2, { name: 'Marc Tremblay-Roy', role: 'EMBROIDERY_EMPLOYEE', clientId: null });
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Marc Tremblay-Roy');
    expect(text(fixture)).toContain('Changes saved.');
    expect(text(fixture)).toContain('Account updated');
  });

  it('asks for a company before making the account a Business Client', () => {
    api.update.mockImplementation((_id, request) => of({ ...marc, ...request, companyName: 'Acme Construction' }));
    const fixture = render();
    fill(fixture, { role: 'BUSINESS_CLIENT' });

    submit(fixture);
    expect(text(fixture)).toContain('Choose a company.');
    expect(api.update).not.toHaveBeenCalled();

    fill(fixture, { company: '4' });
    submit(fixture);
    expect(api.update).toHaveBeenCalledWith(2, expect.objectContaining({ role: 'BUSINESS_CLIENT', clientId: 4 }));
  });

  it('refuses an empty name', () => {
    const fixture = render();
    fill(fixture, { name: '  ' });

    submit(fixture);

    expect(text(fixture)).toContain('Name is required.');
    expect(api.update).not.toHaveBeenCalled();
  });

  it('asks for confirmation, then deactivates and offers to reactivate', () => {
    api.setActive.mockImplementation((_id, active) => of({ ...marc, active }));
    const fixture = render();

    button(fixture, 'Deactivate account').click();
    fixture.detectChanges();
    expect(api.setActive).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Nothing is deleted');

    button(fixture, 'Yes, deactivate').click();
    fixture.detectChanges();
    expect(api.setActive).toHaveBeenCalledWith(2, false);
    expect(text(fixture)).toContain('Account deactivated. This person can no longer sign in.');
    expect(fixture.nativeElement.querySelector('[data-testid="account-deactivated-badge"]')).not.toBeNull();

    button(fixture, 'Reactivate account').click();
    fixture.detectChanges();
    expect(api.setActive).toHaveBeenLastCalledWith(2, true);
    expect(text(fixture)).toContain('Account reactivated.');
  });

  it('protects the administrator’s own account', () => {
    signedInEmail = 'MARC@rolomail.test';
    const fixture = render();

    expect((fixture.nativeElement.querySelector('#role') as HTMLSelectElement).disabled).toBe(true);
    expect(text(fixture)).toContain('You cannot change your own role.');
    expect(button(fixture, 'Deactivate account')).toBeUndefined();
  });

  it('explains the errors from the server', () => {
    api.update.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'own_account' } })));
    const fixture = render();
    submit(fixture);
    expect(text(fixture)).toContain('You cannot deactivate your own account or change your own role.');

    api.update.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    submit(fixture);
    expect(text(fixture)).toContain('Could not save the changes. Please try again.');
  });

  it('says when the account does not exist or cannot load', () => {
    api.get.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 404 })));
    expect(text(render())).toContain('This account does not exist.');

    api.get.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    expect(text(render())).toContain('Could not load the account. Please try again.');
  });
});
