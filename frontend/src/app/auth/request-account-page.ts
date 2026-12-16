import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthHero } from './auth-hero';

const messages = {
  companyName: $localize`:@@requestAccount.companyName:Company name`,
  contactName: $localize`:@@requestAccount.contactName:Contact name`,
  email: $localize`:@@requestAccount.email:Email`,
  phone: $localize`:@@requestAccount.phone:Phone`,
  address: $localize`:@@requestAccount.address:Address`,
  companyNameRequired: $localize`:@@requestAccount.companyNameRequired:Company name is required.`,
  contactNameRequired: $localize`:@@requestAccount.contactNameRequired:Contact name is required.`,
  emailRequired: $localize`:@@requestAccount.emailRequired:Email is required.`,
  phoneRequired: $localize`:@@requestAccount.phoneRequired:Phone is required.`,
  addressRequired: $localize`:@@requestAccount.addressRequired:Address is required.`,
  invalidEmail: $localize`:@@requestAccount.invalidEmail:Enter a valid email.`,
  invalidPhone: $localize`:@@requestAccount.invalidPhone:Enter 10 digits.`,
  invalidText: $localize`:@@requestAccount.invalidText:Remove angle brackets and control characters.`,
  used: $localize`:@@requestAccount.used:This email is already used.`,
  emailHint: $localize`:@@requestAccount.emailHint:name@company.ca`,
  addressHint: $localize`:@@requestAccount.addressHint:Street, city, postal code`,
  intro: $localize`:@@requestAccount.intro:For business clients of L’Équipeur. An administrator reviews every request and emails you the answer.`,
  check: $localize`:@@requestAccount.check:Check the highlighted fields`,
  fix: $localize`:@@requestAccount.fix:Fix the fields below, then send the request again.`,
  failed: $localize`:@@requestAccount.failed:Request not sent`,
  duplicate: $localize`:@@requestAccount.duplicate:This email already has an account or a pending request.`,
  retry: $localize`:@@requestAccount.retry:Please try again later.`,
  send: $localize`:@@requestAccount.send:Send request`,
  sent: $localize`:@@requestAccount.sent:Request sent`,
  thanks: $localize`:@@requestAccount.thanks:Thank you. An administrator reviews your request and emails you the answer.`,
  received: $localize`:@@requestAccount.received:We received your request`,
  decision: $localize`:@@requestAccount.decision:You will get an email when your account is approved or declined.`,
};

const fields = [
  { key: 'companyName', type: 'text', hint: 'ABC Construction', autocomplete: 'organization', max: 150 },
  { key: 'contactName', type: 'text', hint: 'Julie Tremblay', autocomplete: 'name', max: 100 },
  { key: 'email', type: 'email', hint: messages.emailHint, autocomplete: 'email', max: 254 },
  { key: 'phone', type: 'tel', hint: '450 555 0123', autocomplete: 'tel-national', max: 30 },
  { key: 'address', type: 'text', hint: messages.addressHint, autocomplete: 'street-address', max: 500 },
] as const;

type Field = typeof fields[number]['key'];
type FieldErrors = Partial<Record<Field, string>>;

const validationMessages: Record<Field, string> = {
  companyName: messages.invalidText,
  contactName: messages.invalidText,
  address: messages.invalidText,
  email: messages.invalidEmail,
  phone: messages.invalidPhone,
};

@Component({
  selector: 'app-request-account-page',
  imports: [RouterLink, AuthHero],
  templateUrl: './request-account-page.html',
  styleUrls: ['./login-page.css', './request-account-page.css'],
})
export class RequestAccountPage {
  private readonly http = inject(HttpClient);
  protected readonly fields = fields;
  protected readonly text = messages;
  protected readonly state = signal<'editing' | 'sending' | 'sent' | 'duplicate' | 'failed'>('editing');
  protected readonly errors = signal<FieldErrors>({});
  protected readonly geocodingWarning = signal(false);

  protected edit(key: Field) {
    this.errors.update(errors => ({ ...errors, [key]: undefined }));
    if (this.state() === 'failed' || (key === 'email' && this.state() === 'duplicate')) {
      this.state.set('editing');
    }
  }

  protected hasErrors() {
    return Object.values(this.errors()).some(Boolean);
  }

  private showErrors(form: HTMLFormElement, errors: FieldErrors) {
    this.errors.set(errors);
    const first = fields.find(({ key }) => errors[key]);
    if (!first) return false;
    this.state.set('editing');
    form.querySelector<HTMLInputElement>(`[name="${first.key}"]`)?.focus();
    return true;
  }

  protected submit(event: Event) {
    event.preventDefault();
    if (this.state() === 'sending') return;

    const form = event.target as HTMLFormElement;
    const data = new FormData(form);
    const body = {} as Record<Field, string>;
    const errors: FieldErrors = {};
    for (const { key } of fields) {
      const raw = String(data.get(key) ?? '');
      const value = raw.trim();
      body[key] = key === 'address' ? raw : value;
      if (!value) errors[key] = messages[`${key}Required`];
      else if (key === 'email' && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value)) {
        errors.email = messages.invalidEmail;
      } else if (key === 'phone' && !/^\d{10}$/.test(value.replace(/[ ().-]/g, ''))) {
        errors.phone = messages.invalidPhone;
      }
    }
    if (this.showErrors(form, errors)) return;

    this.state.set('sending');
    this.http.post<{ geocodingWarning: boolean }>('/api/account-requests', body).subscribe({
      next: receipt => {
        this.geocodingWarning.set(receipt?.geocodingWarning ?? false);
        this.state.set('sent');
      },
      error: error => {
        if (error.status === 400 && error.error?.code === 'invalid_request') {
          const serverErrors: FieldErrors = {};
          for (const { key } of fields) {
            if (error.error.fieldErrors?.[key]) serverErrors[key] = validationMessages[key];
          }
          if (this.showErrors(form, serverErrors)) return;
        }
        if (error.status === 409) {
          this.errors.set({ email: messages.used });
          this.state.set('duplicate');
        } else {
          this.state.set('failed');
        }
      },
    });
  }
}
