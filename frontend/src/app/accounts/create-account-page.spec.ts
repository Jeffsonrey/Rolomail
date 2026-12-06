import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountManagementService } from './account-management.service';
import { CreateAccountPage } from './create-account-page';

describe('CreateAccountPage', () => {
  let api: { companies: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };

  function render(): ComponentFixture<CreateAccountPage> {
    const fixture = TestBed.createComponent(CreateAccountPage);
    fixture.detectChanges();
    return fixture;
  }

  function fill(fixture: ComponentFixture<CreateAccountPage>, values: Record<string, string>): void {
    for (const [id, value] of Object.entries(values)) {
      const field: HTMLInputElement | HTMLSelectElement = fixture.nativeElement.querySelector(`#${id}`);
      field.value = value;
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
      fixture.detectChanges();
    }
  }

  function submit(fixture: ComponentFixture<CreateAccountPage>): void {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  const text = (fixture: ComponentFixture<CreateAccountPage>): string => fixture.nativeElement.textContent;

  beforeEach(() => {
    api = {
      companies: vi.fn().mockReturnValue(of([{ id: 4, name: 'Acme Construction' }])),
      create: vi.fn().mockImplementation((request) => of({ ...request, id: 9, active: true })),
    };
    TestBed.configureTestingModule({
      imports: [CreateAccountPage],
      providers: [provideRouter([]), { provide: AccountManagementService, useValue: api }],
    });
  });

  it('shows the required messages and sends nothing when the form is empty', () => {
    const fixture = render();

    submit(fixture);

    expect(text(fixture)).toContain('Name is required.');
    expect(text(fixture)).toContain('Email is required.');
    expect(text(fixture)).toContain('Choose a role.');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('refuses an invalid email', () => {
    const fixture = render();
    fill(fixture, { name: 'Marc Tremblay', email: 'not-an-email', role: 'SALES_REPRESENTATIVE' });

    submit(fixture);

    expect(text(fixture)).toContain('Enter a valid email.');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('creates a staff account without a company', () => {
    const fixture = render();
    fill(fixture, { name: ' Marc Tremblay ', email: 'marc@rolomail.test', role: 'SALES_REPRESENTATIVE' });

    expect(fixture.nativeElement.querySelector('#company')).toBeNull();
    submit(fixture);

    expect(api.create).toHaveBeenCalledWith({
      name: 'Marc Tremblay', email: 'marc@rolomail.test', role: 'SALES_REPRESENTATIVE', clientId: null,
    });
    expect(text(fixture)).toContain('Account created for marc@rolomail.test');
    expect((fixture.nativeElement.querySelector('#name') as HTMLInputElement).value).toBe('');
  });

  it('asks for a company for a Business Client and links the account to it', () => {
    const fixture = render();
    fill(fixture, { name: 'Julie Tremblay', email: 'julie@acme.test', role: 'BUSINESS_CLIENT' });

    expect(text(fixture)).toContain('Acme Construction');
    submit(fixture);
    expect(text(fixture)).toContain('Choose a company.');
    expect(api.create).not.toHaveBeenCalled();

    fill(fixture, { company: '4' });
    submit(fixture);
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ role: 'BUSINESS_CLIENT', clientId: 4 }));
  });

  it('forgets the company when the role changes', () => {
    const fixture = render();
    fill(fixture, { name: 'Julie Tremblay', email: 'julie@acme.test', role: 'BUSINESS_CLIENT', company: '4' });
    fill(fixture, { role: 'EMBROIDERY_EMPLOYEE' });

    submit(fixture);

    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ role: 'EMBROIDERY_EMPLOYEE', clientId: null }));
  });

  it('explains when there is no company yet or the list cannot load', () => {
    api.companies.mockReturnValue(of([]));
    const fixture = render();
    fill(fixture, { role: 'BUSINESS_CLIENT' });
    expect(text(fixture)).toContain('No company yet.');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [CreateAccountPage],
      providers: [provideRouter([]), { provide: AccountManagementService, useValue: api }],
    });
    api.companies.mockReturnValue(throwError(() => new Error('offline')));
    const failing = render();
    fill(failing, { role: 'BUSINESS_CLIENT' });
    expect(text(failing)).toContain('Could not load the companies.');
  });

  it('shows the duplicate email message next to the email', () => {
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'duplicate_email' } })));
    const fixture = render();
    fill(fixture, { name: 'Marc Tremblay', email: 'admin@rolomail.test', role: 'SALES_REPRESENTATIVE' });

    submit(fixture);

    expect(text(fixture)).toContain('This email is already used by another account.');
    fill(fixture, { email: 'marc@rolomail.test' });
    expect(text(fixture)).not.toContain('This email is already used by another account.');
  });

  it('asks again for a company the server no longer knows', () => {
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 400, error: { code: 'invalid_request', fieldErrors: { clientId: 'Choose a company.' } },
    })));
    const fixture = render();
    fill(fixture, { name: 'Julie Tremblay', email: 'julie@acme.test', role: 'BUSINESS_CLIENT', company: '4' });

    submit(fixture);

    expect(text(fixture)).toContain('Choose a company.');
  });

  it('explains an Auth0 failure and any other error', () => {
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 502, error: { code: 'auth0_unavailable' } })));
    const fixture = render();
    fill(fixture, { name: 'Marc Tremblay', email: 'marc@rolomail.test', role: 'SALES_REPRESENTATIVE' });
    submit(fixture);
    expect(text(fixture)).toContain('The sign-in could not be created. Nothing was saved.');

    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    submit(fixture);
    expect(text(fixture)).toContain('Could not create the account. Please try again.');
  });
});
