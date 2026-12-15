import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ClientApiError, CompanyContact, CompanyContactRequest } from './client.model';
import { ClientService } from './client.service';

type ContactField = Exclude<keyof CompanyContactRequest, 'expectedCompanyId' | 'expectedVersion'>;
const textControl = (max: number) => new FormControl('', {
  nonNullable: true, validators: [Validators.required, Validators.maxLength(max), Validators.pattern(/\S/)],
});

@Component({
  selector: 'app-company-information-page',
  imports: [ReactiveFormsModule],
  templateUrl: './company-information-page.html',
  styleUrls: ['./client-page.css', './client-form-page.css', './company-information-page.css'],
})
export class CompanyInformationPage implements OnInit {
  private readonly clients = inject(ClientService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly warning = signal(false);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');
  protected readonly conflict = signal(false);
  private loadedCompany: { id: number; version: string } | null = null;
  protected readonly companyName = signal('');
  protected readonly serverErrors = signal<Record<string, string>>({});
  protected readonly provinces = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
  protected readonly fields: { key: Exclude<ContactField, 'province'>; label: string; autocomplete: string; type: string; max: number }[] = [
    { key: 'contactName', label: $localize`:@@clients.contactName:Contact name`, autocomplete: 'name', type: 'text', max: 150 },
    { key: 'email', label: $localize`:@@clients.email:Email`, autocomplete: 'email', type: 'email', max: 254 },
    { key: 'phoneNumber', label: $localize`:@@clients.phone:Phone`, autocomplete: 'tel', type: 'tel', max: 20 },
    { key: 'street', label: $localize`:@@clients.street:Street`, autocomplete: 'street-address', type: 'text', max: 150 },
    { key: 'city', label: $localize`:@@clients.city:City`, autocomplete: 'address-level2', type: 'text', max: 100 },
    { key: 'postalCode', label: $localize`:@@clients.postalCode:Postal code`, autocomplete: 'postal-code', type: 'text', max: 7 },
  ];
  protected readonly form = new FormGroup({
    contactName: textControl(150), email: new FormControl('', { nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    phoneNumber: textControl(20), street: textControl(150), city: textControl(100),
    province: new FormControl('', { nonNullable: true, validators: [Validators.required,
      Validators.pattern(/^(AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)$/)] }),
    postalCode: new FormControl('', { nonNullable: true, validators: [Validators.required,
      Validators.pattern(/^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/)] }),
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.saved.set(false);
      this.serverErrors.set({});
      this.saveError.set('');
    });
  }

  ngOnInit(): void { this.load(); }

  protected load(): void {
    this.loading.set(true);
    this.conflict.set(false);
    this.saved.set(false);
    this.saveError.set('');
    this.loadError.set('');
    this.clients.getOwnContact().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (client) => { this.show(client); this.loading.set(false); },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.loadError.set(this.companyError(error) || $localize`:@@company.loadError:Company information could not be loaded. Please try again.`);
      },
    });
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving() || this.conflict() || !this.loadedCompany) return;
    this.saving.set(true);
    this.saved.set(false);
    this.saveError.set('');
    this.serverErrors.set({});
    const values = this.form.getRawValue();
    const request: CompanyContactRequest = {
      expectedCompanyId: this.loadedCompany.id, expectedVersion: this.loadedCompany.version,
      contactName: values.contactName.trim(), email: values.email.trim(), phoneNumber: values.phoneNumber.trim(),
      street: values.street.trim(), city: values.city.trim(), province: values.province,
      postalCode: values.postalCode.trim().toUpperCase(),
    };
    this.clients.updateOwnContact(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (client) => {
        this.show(client);
        this.saving.set(false);
        this.saved.set(true);
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        const api = error.error as ClientApiError | undefined;
        if (error.status === 409 && api?.code === 'companyContactChanged') {
          this.conflict.set(true);
        } else if ((error.status === 400 || error.status === 409) && api?.fieldErrors && Object.keys(api.fieldErrors).length) {
          this.serverErrors.set(api.fieldErrors);
        } else {
          this.saveError.set(this.companyError(error) || $localize`:@@company.saveError:Company information could not be saved. Please try again.`);
        }
      },
    });
  }

  protected fieldMessage(field: ContactField): string {
    const control = this.form.controls[field];
    const code = this.serverErrors()[field];
    if (!control.touched && !code) return '';
    if (code === 'duplicateEmail') return $localize`:@@clients.duplicateEmail:This email is already used by another client.`;
    if (code === 'required' || control.hasError('required') || (control.hasError('pattern') && ['contactName', 'phoneNumber', 'street', 'city'].includes(field))) return $localize`:@@clients.required:This field is required.`;
    if (code === 'invalidEmail' || control.hasError('email')) return $localize`:@@clients.invalidEmail:Enter a valid email address.`;
    if (code === 'invalidPostalCode' || (field === 'postalCode' && control.hasError('pattern'))) return $localize`:@@clients.invalidPostalCode:Enter a valid Canadian postal code.`;
    if (code === 'invalidProvince' || (field === 'province' && control.hasError('pattern'))) return $localize`:@@clients.invalidProvince:Select a valid Canadian province or territory.`;
    if (code || control.hasError('maxlength')) return $localize`:@@clients.tooLong:This value is too long.`;
    return '';
  }

  private show(client: CompanyContact): void {
    this.loadedCompany = { id: client.id, version: client.version };
    this.companyName.set(client.companyName);
    const { contactName, email, phoneNumber, street, city, province, postalCode } = client;
    this.form.reset({ contactName, email, phoneNumber, street, city, province, postalCode });
    this.warning.set(client.geocodingWarning);
  }

  private companyError(error: HttpErrorResponse): string {
    return error.error?.code === 'company_required'
      ? $localize`:@@company.noCompany:Contact an administrator to link your account to a company before updating its information.` : '';
  }
}
