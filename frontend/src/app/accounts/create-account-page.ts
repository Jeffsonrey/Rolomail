import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Role } from '../auth/account';
import { AccountManagementService, CompanyOption } from './account-management.service';

type ServerError = 'auth0' | 'other' | null;

/** Create an account and assign its role (ROL-15, Administrator only). */
@Component({
  selector: 'app-create-account-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './create-account-page.html',
  styleUrl: './create-account-page.css',
})
export class CreateAccountPage implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly accounts = inject(AccountManagementService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  protected readonly form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    role: ['' as Role | '', Validators.required],
    clientId: [''],
  });
  protected companies: CompanyOption[] = [];
  protected companiesError = false;
  protected submitted = false;
  protected saving = false;
  protected duplicateEmail = false;
  protected serverError: ServerError = null;
  protected createdEmail: string | null = null;

  ngOnInit(): void {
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
    // The company is only asked, and required, for a Business Client.
    this.form.controls.role.valueChanges.subscribe((role) => {
      const company = this.form.controls.clientId;
      company.setValidators(role === 'BUSINESS_CLIENT' ? Validators.required : null);
      if (role !== 'BUSINESS_CLIENT') {
        company.setValue('');
      }
      company.updateValueAndValidity();
    });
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
    this.duplicateEmail = false;
    this.serverError = null;
    this.createdEmail = null;
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }

    const values = this.form.getRawValue();
    this.saving = true;
    this.accounts
      .create({
        name: values.name.trim(),
        email: values.email.trim(),
        role: values.role as Role,
        clientId: this.isBusinessClient ? Number(values.clientId) : null,
      })
      .subscribe({
        next: (account) => {
          this.saving = false;
          this.submitted = false;
          this.createdEmail = account.email;
          this.form.reset();
          this.changeDetector.markForCheck();
        },
        error: (error: HttpErrorResponse) => {
          this.saving = false;
          if (error.status === 409 && error.error?.code === 'duplicate_email') {
            this.duplicateEmail = true;
          } else if (error.status === 400 && error.error?.fieldErrors?.clientId) {
            // The company was removed since the list was loaded.
            this.form.controls.clientId.setErrors({ required: true });
          } else {
            this.serverError = error.status === 502 ? 'auth0' : 'other';
          }
          this.changeDetector.markForCheck();
        },
      });
  }
}
