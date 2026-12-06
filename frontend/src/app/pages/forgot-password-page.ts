import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PasswordResetService } from './password-reset.service';

@Component({
  selector: 'app-forgot-password-page',
  imports: [RouterLink],
  styleUrl: './forgot-password-page.css',
  template: `
    <section class="password-reset" aria-labelledby="reset-title">
      <h1 id="reset-title" i18n="@@auth.reset.title">Forgot your password?</h1>
      @if (!submitted()) {
        <p i18n="@@auth.reset.instructions">Enter the email address associated with your account. If an account exists, Auth0 will email you a reset link.</p>
        <form novalidate (submit)="submit($event)">
          <label for="reset-email" i18n="@@auth.reset.emailLabel">Email address</label>
          <input
            id="reset-email"
            name="email"
            type="email"
            autocomplete="email"
            required
            email
            [value]="email"
            (input)="updateEmail($event)"
            (blur)="emailTouched.set(true)"
            [attr.aria-invalid]="emailTouched() && !validEmail() ? 'true' : null"
            [attr.aria-describedby]="emailTouched() && !validEmail() ? 'reset-email-error' : null"
          />
          @if (emailTouched() && !validEmail()) {
            <p id="reset-email-error" class="field-error" role="alert" i18n="@@auth.reset.emailError">Enter a valid email address.</p>
          }
          @if (error()) {
            <p class="form-error" role="alert" i18n="@@auth.reset.requestError">We could not process your request right now. Please try again later.</p>
          }
          <button type="submit" [disabled]="!email.trim() || submitting()" i18n="@@auth.reset.submit">Send reset link</button>
        </form>
      } @else {
        <p role="status" data-testid="reset-confirmation" i18n="@@auth.reset.confirmation">If an account exists for that email, a password reset link has been sent.</p>
      }
      <a routerLink="/" i18n="@@auth.reset.backToLogin">Back to sign in</a>
    </section>
  `,
})
export class ForgotPasswordPage {
  private readonly passwordReset = inject(PasswordResetService);
  protected email = '';
  protected readonly emailTouched = signal(false);
  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly error = signal(false);

  protected updateEmail(event: Event): void {
    this.email = (event.target as HTMLInputElement).value;
    this.error.set(false);
  }

  protected validEmail(): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim());
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const email = this.email.trim();
    if (!this.validEmail() || this.submitting()) {
      this.emailTouched.set(true);
      return;
    }

    this.submitting.set(true);
    this.error.set(false);
    this.passwordReset.requestReset(email).subscribe({
      next: () => {
        this.submitted.set(true);
        this.submitting.set(false);
      },
      error: () => {
        this.error.set(true);
        this.submitting.set(false);
      },
    });
  }
}
