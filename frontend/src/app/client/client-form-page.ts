import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ClientApiError, ClientRequest } from './client.model';
import { ClientService } from './client.service';

type ClientForm = {
  companyName: FormControl<string>;
  contactName: FormControl<string>;
  email: FormControl<string>;
  phoneNumber: FormControl<string>;
  street: FormControl<string>;
  city: FormControl<string>;
  province: FormControl<string>;
  postalCode: FormControl<string>;
  description: FormControl<string>;
  approvedCredit: FormControl<string>;
};

@Component({
  selector: 'app-client-form-page',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <a class="back-link" routerLink="/clients" i18n="@@clients.backToList">← Back to clients</a>
    <section class="page-heading">
      <div>
        <p class="eyebrow" i18n="@@clients.eyebrow">Client management</p>
        <h1>{{ isNew ? addTitle : editTitle }}</h1>
      </div>
    </section>

    @if (loading) {
      <p role="status" i18n="@@clients.loading">Loading clients…</p>
    } @else {
      @if (saved) {
        <p class="notice success" role="status" i18n="@@clients.saved">Client saved successfully.</p>
      }
      @if (geocodingWarning) {
        <p class="notice warning" role="status" i18n="@@clients.geocodingWarning">The client was saved, but we could not find coordinates for this address.</p>
      }
      @if (formError) {
        <p class="notice error" role="alert">{{ formError }}</p>
      }
      <form class="panel client-form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <div class="form-grid">
          <div class="field">
            <label for="companyName" i18n="@@clients.companyName">Company name</label>
            <input id="companyName" formControlName="companyName" autocomplete="organization" required />
            @if (fieldMessage('companyName'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
          <div class="field">
            <label for="contactName" i18n="@@clients.contactName">Contact name</label>
            <input id="contactName" formControlName="contactName" autocomplete="name" required />
            @if (fieldMessage('contactName'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
          <div class="field">
            <label for="email" i18n="@@clients.email">Email</label>
            <input id="email" type="email" formControlName="email" autocomplete="email" required />
            @if (fieldMessage('email'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
          <div class="field">
            <label for="phoneNumber" i18n="@@clients.phone">Phone</label>
            <input id="phoneNumber" type="tel" formControlName="phoneNumber" autocomplete="tel" required />
            @if (fieldMessage('phoneNumber'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
          <div class="field field-wide">
            <label for="street" i18n="@@clients.street">Street</label>
            <input id="street" formControlName="street" autocomplete="street-address" required />
            @if (fieldMessage('street'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
          <div class="field">
            <label for="city" i18n="@@clients.city">City</label>
            <input id="city" formControlName="city" autocomplete="address-level2" required />
            @if (fieldMessage('city'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
          <div class="field">
            <label for="province" i18n="@@clients.province">Province code</label>
            <input id="province" formControlName="province" maxlength="2" placeholder="QC" autocomplete="address-level1" required />
            @if (fieldMessage('province'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
          <div class="field">
            <label for="postalCode" i18n="@@clients.postalCode">Postal code</label>
            <input id="postalCode" formControlName="postalCode" autocomplete="postal-code" required />
            @if (fieldMessage('postalCode'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
          <div class="field">
            <label for="approvedCredit" i18n="@@clients.approvedCredit">Approved credit (CAD, optional)</label>
            <input id="approvedCredit" type="text" inputmode="decimal" formControlName="approvedCredit" />
            <small i18n="@@clients.creditHelp">Display only; this amount is not used elsewhere in the system.</small>
            @if (fieldMessage('approvedCredit'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
          <div class="field field-wide">
            <label for="description" i18n="@@clients.description">Description (optional)</label>
            <textarea id="description" rows="3" formControlName="description"></textarea>
            @if (fieldMessage('description'); as message) { <small class="field-error">{{ message }}</small> }
          </div>
        </div>

        <div class="form-actions">
          <a class="button secondary" routerLink="/clients" i18n="@@clients.cancel">Cancel</a>
          <button class="button primary" type="submit" [disabled]="saving">
            @if (saving) { <span i18n="@@clients.saving">Saving…</span> }
            @else { <span i18n="@@clients.save">Save client</span> }
          </button>
        </div>
      </form>
    }
    <p class="attribution" i18n="@@clients.geocodingAttribution">Location data © OpenStreetMap contributors.</p>
  `,
})
export class ClientFormPage implements OnInit {
  private readonly clientService = inject(ClientService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly addTitle = $localize`:@@clients.addTitle:Add client`;
  protected readonly editTitle = $localize`:@@clients.editTitle:Edit client`;
  protected form = new FormGroup<ClientForm>({
    companyName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    contactName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    phoneNumber: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(20)] }),
    street: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    city: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    province: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)] }),
    postalCode: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2000)] }),
    approvedCredit: new FormControl('', { nonNullable: true, validators: [Validators.min(0), Validators.pattern(/^\d+([.,]\d{1,2})?$/)] }),
  });
  protected isNew = true;
  protected loading = false;
  protected saving = false;
  protected saved = false;
  protected geocodingWarning = false;
  protected formError = '';
  private clientId: number | null = null;
  private serverErrors: Partial<Record<keyof ClientForm, string>> = {};

  constructor() {
    this.form.valueChanges.subscribe(() => {
      this.serverErrors = {};
    });
  }

  ngOnInit(): void {
    this.saved = this.route.snapshot.queryParamMap.has('saved');
    const id = this.route.snapshot.paramMap.get('id');
    if (id === null) return;
    this.clientId = Number(id);
    this.isNew = false;
    this.loading = true;
    this.clientService.get(this.clientId).subscribe({
      next: (client) => {
        this.form.patchValue({
          companyName: client.companyName,
          contactName: client.contactName,
          email: client.email,
          phoneNumber: client.phoneNumber,
          street: client.street,
          city: client.city,
          province: client.province,
          postalCode: client.postalCode,
          description: client.description ?? '',
          approvedCredit: client.approvedCredit === null ? '' : String(client.approvedCredit),
        });
        this.geocodingWarning = client.geocodingWarning;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.formError = $localize`:@@clients.notFound:This client could not be found.`;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  protected fieldMessage(field: keyof ClientForm): string {
    const control = this.form.controls[field];
    const serverCode = this.serverErrors[field];
    if (!control.touched && !serverCode) return '';
    if (serverCode) return this.messageFor(field, serverCode);
    if (control.hasError('required')) return this.messageFor(field, 'required');
    if (field === 'email' && control.hasError('email')) return $localize`:@@clients.invalidEmail:Enter a valid email address.`;
    if (field === 'province' && control.hasError('pattern')) return $localize`:@@clients.invalidProvince:Enter a two-letter province code, such as QC.`;
    if (field === 'postalCode' && control.hasError('pattern')) return $localize`:@@clients.invalidPostalCode:Enter a valid Canadian postal code.`;
    if (field === 'approvedCredit' && control.hasError('min')) return $localize`:@@clients.creditNonNegative:Enter an amount of 0 or more.`;
    if (field === 'approvedCredit' && control.hasError('pattern')) return $localize`:@@clients.invalidCredit:Enter an amount with up to two decimal places.`;
    if (control.hasError('maxlength')) return $localize`:@@clients.tooLong:This value is too long.`;
    return '';
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving) return;
    this.formError = '';
    this.saved = false;
    this.saving = true;
    const values = this.form.getRawValue();
    const credit = values.approvedCredit.trim();
    const request: ClientRequest = {
      ...values,
      email: values.email.trim(),
      province: values.province.trim().toUpperCase(),
      postalCode: values.postalCode.trim().toUpperCase(),
      description: values.description.trim() || null,
      approvedCredit: credit === '' ? null : Number(credit.replace(',', '.')),
    };
    const operation = this.clientId === null
      ? this.clientService.create(request)
      : this.clientService.update(this.clientId, request);
    operation.subscribe({
      next: (client) => {
        this.clientId = client.id;
        this.isNew = false;
        this.saved = true;
        this.geocodingWarning = client.geocodingWarning;
        this.saving = false;
        this.changeDetector.markForCheck();
        void this.router.navigate(['/clients', client.id], { queryParams: { saved: 1 } });
      },
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        if (error.status === 409 && (error.error as ClientApiError)?.code === 'duplicateEmail') {
          this.serverErrors['email'] = 'duplicateEmail';
          this.form.controls.email.markAsTouched();
          this.changeDetector.markForCheck();
          return;
        }
        const apiError = error.error as ClientApiError | undefined;
        if (error.status === 400 && apiError?.fieldErrors) {
          for (const [field, code] of Object.entries(apiError.fieldErrors)) {
            if (field in this.form.controls) {
              this.serverErrors[field as keyof ClientForm] = code;
              this.form.controls[field as keyof ClientForm].markAsTouched();
            }
          }
          this.changeDetector.markForCheck();
          return;
        }
        this.formError = $localize`:@@clients.saveError:Client could not be saved. Please try again.`;
        this.changeDetector.markForCheck();
      },
    });
  }

  private messageFor(field: keyof ClientForm, code: string): string {
    if (code === 'required' && field === 'companyName') return $localize`:@@clients.companyNameRequired:Company name is required.`;
    if (code === 'duplicateEmail') return $localize`:@@clients.duplicateEmail:This email is already used by another client.`;
    if (code === 'required') return $localize`:@@clients.required:This field is required.`;
    if (code === 'invalidEmail') return $localize`:@@clients.invalidEmail:Enter a valid email address.`;
    if (code === 'invalidProvince') return $localize`:@@clients.invalidProvince:Enter a two-letter province code, such as QC.`;
    if (code === 'invalidPostalCode') return $localize`:@@clients.invalidPostalCode:Enter a valid Canadian postal code.`;
    if (code === 'creditNonNegative') return $localize`:@@clients.creditNonNegative:Enter an amount of 0 or more.`;
    if (code === 'invalidCredit') return $localize`:@@clients.invalidCredit:Enter an amount with up to two decimal places.`;
    return $localize`:@@clients.tooLong:This value is too long.`;
  }
}
