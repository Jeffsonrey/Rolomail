import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ALL_ROLES, Role, roleLabel } from '../auth/account';
import { AccountService } from '../auth/account.service';
import { LanguageService } from '../i18n/language.service';
import {
  AccountDetails,
  AccountManagementService,
  CompanyOption,
  HistoryChange,
  HistoryLine,
} from './account-management.service';

type Notice = 'saved' | 'deactivated' | 'reactivated' | null;
type ServerError = 'ownAccount' | 'notFound' | 'loadFailed' | 'saveFailed' | null;

/** One account: change its name or role, deactivate or reactivate it, and read its history (ROL-16, ROL-49). */
@Component({
  selector: 'app-account-detail-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './account-detail-page.html',
  styleUrl: './account-detail-page.css',
})
export class AccountDetailPage implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly accounts = inject(AccountManagementService);
  private readonly signedIn = inject(AccountService);
  private readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly dateFormat = new Intl.DateTimeFormat(this.language.current === 'fr' ? 'fr-CA' : 'en-CA', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  protected readonly form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    role: ['' as Role | '', Validators.required],
    clientId: [''],
  });
  protected account: AccountDetails | null = null;
  protected companies: CompanyOption[] = [];
  protected companiesError = false;
  protected loading = true;
  protected submitted = false;
  protected saving = false;
  protected confirmingDeactivation = false;
  protected notice: Notice = null;
  protected serverError: ServerError = null;
  protected readonly roleLabel = roleLabel;
  private id = 0;

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    this.form.controls.role.valueChanges.subscribe((role) => {
      const company = this.form.controls.clientId;
      company.setValidators(role === 'BUSINESS_CLIENT' ? Validators.required : null);
      if (role !== 'BUSINESS_CLIENT') {
        company.setValue('');
      }
      company.updateValueAndValidity();
    });
    this.accounts.companies().subscribe({
      next: (companies) => {
        this.companies = companies;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.companiesError = true;
        this.changeDetector.markForCheck();
      },
    });
    this.accounts.get(this.id).subscribe({
      next: (account) => this.show(account),
      error: (error: HttpErrorResponse) => {
        this.loading = false;
        this.serverError = error.status === 404 ? 'notFound' : 'loadFailed';
        this.changeDetector.markForCheck();
      },
    });
  }

  /** The Administrator's own account: the backend refuses to deactivate it or change its role. */
  protected get isOwnAccount(): boolean {
    const me = this.signedIn.account();
    return !!me && !!this.account && me.email.toLowerCase() === this.account.email.toLowerCase();
  }

  protected get isBusinessClient(): boolean {
    return this.form.controls.role.value === 'BUSINESS_CLIENT';
  }

  protected invalid(field: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted);
  }

  protected save(): void {
    this.submitted = true;
    this.notice = null;
    this.serverError = null;
    if (this.form.invalid || this.saving || !this.account) {
      this.form.markAllAsTouched();
      return;
    }
    const values = this.form.getRawValue();
    this.saving = true;
    this.accounts
      .update(this.id, {
        name: values.name.trim(),
        role: values.role as Role,
        clientId: this.isBusinessClient ? Number(values.clientId) : null,
      })
      .subscribe({
        next: (account) => {
          this.saving = false;
          this.notice = 'saved';
          this.show(account);
        },
        error: (error: HttpErrorResponse) => this.failed(error),
      });
  }

  protected setActive(active: boolean): void {
    if (this.saving) {
      return;
    }
    this.notice = null;
    this.serverError = null;
    this.saving = true;
    this.accounts.setActive(this.id, active).subscribe({
      next: (account) => {
        this.saving = false;
        this.confirmingDeactivation = false;
        this.notice = active ? 'reactivated' : 'deactivated';
        this.show(account);
      },
      error: (error: HttpErrorResponse) => this.failed(error),
    });
  }

  protected when(line: HistoryLine): string {
    return this.dateFormat.format(new Date(line.occurredAt));
  }

  protected actionLabel(action: string): string {
    switch (action) {
      case 'ACCOUNT_CREATED':
        return $localize`:@@accounts.historyCreated:Account created`;
      case 'ACCOUNT_UPDATED':
        return $localize`:@@accounts.historyUpdated:Account updated`;
      case 'ACCOUNT_DEACTIVATED':
        return $localize`:@@accounts.historyDeactivated:Account deactivated`;
      case 'ACCOUNT_REACTIVATED':
        return $localize`:@@accounts.historyReactivated:Account reactivated`;
      default:
        return action;
    }
  }

  /** The changed field, in the reader's language (ROL-49). */
  protected fieldLabel(field: string): string {
    switch (field) {
      case 'name':
        return $localize`:@@accounts.historyName:Name:`;
      case 'role':
        return $localize`:@@accounts.historyRole:Role:`;
      case 'company':
        return $localize`:@@accounts.historyCompany:Company:`;
      default:
        return `${field}:`;
    }
  }

  /** "Old → New", or only the new value for a new account. Roles get their names in the reader's language. */
  protected changeText(line: HistoryLine, change: HistoryChange): string {
    const to = this.valueLabel(change, change.to);
    return line.action === 'ACCOUNT_CREATED' ? to : `${this.valueLabel(change, change.from)} → ${to}`;
  }

  private valueLabel(change: HistoryChange, value: string | null): string {
    if (value === null) {
      return $localize`:@@accounts.historyNone:none`;
    }
    return change.field === 'role' && ALL_ROLES.includes(value as Role) ? roleLabel(value as Role) : value;
  }

  private show(account: AccountDetails): void {
    this.account = account;
    this.loading = false;
    this.submitted = false;
    this.form.reset({ name: account.name, role: account.role, clientId: account.clientId?.toString() ?? '' });
    if (this.isOwnAccount) {
      this.form.controls.role.disable();
    } else {
      this.form.controls.role.enable();
    }
    this.changeDetector.markForCheck();
  }

  private failed(error: HttpErrorResponse): void {
    this.saving = false;
    if (error.status === 409 && error.error?.code === 'own_account') {
      this.serverError = 'ownAccount';
    } else if (error.status === 400 && error.error?.fieldErrors?.clientId) {
      // The company was removed since the list was loaded.
      this.form.controls.clientId.setErrors({ required: true });
    } else if (error.status === 404) {
      this.serverError = 'notFound';
    } else {
      this.serverError = 'saveFailed';
    }
    this.changeDetector.markForCheck();
  }
}
