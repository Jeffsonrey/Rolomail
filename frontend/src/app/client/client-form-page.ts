import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ClientApiError, ClientOrderSummary, ClientRequest, CompanyPerson, PriceLevel } from './client.model';
import { ClientService } from './client.service';
import { LanguageService } from '../i18n/language.service';
import { NegotiatedPriceEditor } from './negotiated-price-editor';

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
  imports: [ReactiveFormsModule, RouterLink, NegotiatedPriceEditor],
  templateUrl: './client-form-page.html',
  styleUrls: ['./client-page.css', './client-form-page.css'],
})
export class ClientFormPage implements OnInit {
  private readonly clientService = inject(ClientService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly people = signal<CompanyPerson[] | 'loading' | 'error'>('loading');
  protected readonly orders = signal<ClientOrderSummary[]>([]);
  // Use the franchise's calendar, matching OrderNumbers.FRANCHISE_ZONE.
  private readonly orderDateFormat = new Intl.DateTimeFormat(inject(LanguageService).current === 'fr' ? 'fr-CA' : 'en-CA', {
    dateStyle: 'medium', timeZone: 'America/Toronto',
  });
  protected readonly addTitle = $localize`:@@clients.addTitle:Add client`;
  protected readonly editTitle = $localize`:@@clients.editTitle:Edit client`;
  protected readonly provinceCodes = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
  protected form = new FormGroup<ClientForm>({
    companyName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    contactName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    phoneNumber: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(20)] }),
    street: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    city: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    province: new FormControl('QC', { nonNullable: true, validators: [Validators.required] }),
    postalCode: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2000)] }),
    approvedCredit: new FormControl('', { nonNullable: true, validators: [Validators.min(0), Validators.pattern(/^\d+([.,]\d{1,2})?$/)] }),
  });
  protected isNew = true;
  protected loading = false;
  protected loadError = '';
  protected saving = false;
  protected saved = false;
  protected geocodingWarning = false;
  protected formError = '';
  protected priceLevel: PriceLevel = 'STANDARD';
  protected readonly draftPriceLevel = new FormControl<PriceLevel>('STANDARD', { nonNullable: true });
  protected pricingError = false;
  protected savingPriceLevel = false;
  protected savedCompanyName = '';
  protected clientId: number | null = null;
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
    this.clientService.get(this.clientId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (client) => {
        this.orders.set(client.orders ?? []);
        this.savedCompanyName = client.companyName;
        this.priceLevel = client.priceLevel;
        const province = client.province.toUpperCase();
        this.form.patchValue({
          companyName: client.companyName,
          contactName: client.contactName,
          email: client.email,
          phoneNumber: client.phoneNumber,
          street: client.street,
          city: client.city,
          province: this.provinceCodes.includes(province) ? province : '',
          postalCode: client.postalCode,
          description: client.description ?? '',
          approvedCredit: client.approvedCredit === null ? '' : String(client.approvedCredit),
        });
        this.geocodingWarning = client.geocodingWarning;
        this.loading = false;
        this.changeDetector.markForCheck();
        this.loadCompanyPeople(client.id);
      },
      error: (error: HttpErrorResponse) => {
        this.loadError = error.status === 404
          ? $localize`:@@clients.notFound:This client could not be found.`
          : $localize`:@@clients.clientLoadError:Client details could not be loaded. Please try again.`;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  protected orderDate(value: string): string {
    return this.orderDateFormat.format(new Date(value));
  }

  private loadCompanyPeople(id: number): void {
    this.clientService.listCompanyPeople(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (people) => this.people.set(people),
      error: () => this.people.set('error'),
    });
  }

  protected get pricingTitle(): string {
    return $localize`:@@clients.pricingTitle:Price level for ${this.savedCompanyName}:companyName:`;
  }

  protected openPriceLevel(dialog: HTMLDialogElement): void {
    this.draftPriceLevel.setValue(this.priceLevel);
    this.pricingError = false;
    dialog.showModal();
  }

  protected cancelPriceLevel(event: Event): void {
    if (this.savingPriceLevel) event.preventDefault();
  }

  protected savePriceLevel(dialog: HTMLDialogElement): void {
    if (this.clientId === null || this.savingPriceLevel) return;
    this.savingPriceLevel = true;
    this.pricingError = false;
    this.saved = false;
    this.clientService.updatePriceLevel(this.clientId, this.draftPriceLevel.value)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (client) => {
          this.priceLevel = client.priceLevel;
          if (!this.form.controls.approvedCredit.dirty) {
            this.form.controls.approvedCredit.setValue(client.approvedCredit?.toFixed(2) ?? '');
          }
          this.savingPriceLevel = false;
          this.saved = true;
          dialog.close();
          this.changeDetector.markForCheck();
        },
        error: () => {
          this.savingPriceLevel = false;
          this.pricingError = true;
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
      ...(this.isNew ? { priceLevel: this.draftPriceLevel.value } : {}),
    };
    const operation = this.clientId === null
      ? this.clientService.create(request)
      : this.clientService.update(this.clientId, request);
    operation.subscribe({
      next: (client) => {
        this.clientId = client.id;
        this.savedCompanyName = client.companyName;
        this.priceLevel = client.priceLevel;
        this.form.controls.approvedCredit.setValue(client.approvedCredit?.toFixed(2) ?? '');
        this.form.controls.approvedCredit.markAsPristine();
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
        if (error.status === 400 && this.showFieldErrors(apiError?.fieldErrors)) {
          this.changeDetector.markForCheck();
          return;
        }
        this.formError = $localize`:@@clients.saveError:Client could not be saved. Please try again.`;
        this.changeDetector.markForCheck();
      },
    });
  }

  private showFieldErrors(errors: Record<string, string> | undefined): boolean {
    let shown = false;
    for (const [field, code] of Object.entries(errors ?? {})) {
      if (Object.hasOwn(this.form.controls, field)) {
        this.serverErrors[field as keyof ClientForm] = code;
        this.form.controls[field as keyof ClientForm].markAsTouched();
        shown = true;
      }
    }
    return shown;
  }

  private messageFor(field: keyof ClientForm, code: string): string {
    if (code === 'required' && field === 'companyName') return $localize`:@@clients.companyNameRequired:Company name is required.`;
    if (code === 'duplicateEmail') return $localize`:@@clients.duplicateEmail:This email is already used by another client.`;
    if (code === 'required') return $localize`:@@clients.required:This field is required.`;
    if (code === 'invalidEmail') return $localize`:@@clients.invalidEmail:Enter a valid email address.`;
    if (code === 'invalidProvince') return $localize`:@@clients.invalidProvince:Select a valid Canadian province or territory.`;
    if (code === 'invalidPostalCode') return $localize`:@@clients.invalidPostalCode:Enter a valid Canadian postal code.`;
    if (code === 'creditNonNegative') return $localize`:@@clients.creditNonNegative:Enter an amount of 0 or more.`;
    if (code === 'invalidCredit') return $localize`:@@clients.invalidCredit:Enter an amount with up to two decimal places.`;
    return $localize`:@@clients.tooLong:This value is too long.`;
  }
}
