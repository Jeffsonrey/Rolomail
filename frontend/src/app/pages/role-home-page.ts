import { Component, inject } from '@angular/core';
import { Role } from '../auth/account';
import { AccountService } from '../auth/account.service';

/**
 * Minimal home of each role (Figma 380:465, 380:401, 706:1353, 380:523).
 * The dashboards themselves come with the tickets of each role.
 */
@Component({
  selector: 'app-role-home-page',
  template: `
    @if (account(); as account) {
      <section class="home" data-testid="role-home">
        <h1 i18n="@@home.greeting">Welcome, {{ firstName(account.name) }}</h1>
        <p>{{ workspace(account.role) }}</p>
      </section>
    }
  `,
  styles: `
    .home { padding: var(--space-sm) var(--space-sm) 0; }
    h1 { font-size: 32px; font-weight: 700; letter-spacing: -0.03em; margin: 0 0 var(--space-sm); }
    p { color: var(--text-secondary); font-size: 15px; margin: 0; }
  `,
})
export class RoleHomePage {
  protected readonly account = inject(AccountService).account;

  protected firstName(name: string): string {
    return name.split(' ')[0];
  }

  protected workspace(role: Role): string {
    switch (role) {
      case 'BUSINESS_CLIENT':
        return $localize`:@@home.businessClient:Your orders, estimates and store pickups.`;
      case 'SALES_REPRESENTATIVE':
        return $localize`:@@home.salesRepresentative:Clients, orders, estimates and billing.`;
      case 'EMBROIDERY_EMPLOYEE':
        return $localize`:@@home.embroideryEmployee:Your embroidery jobs.`;
      case 'ADMINISTRATOR':
        return $localize`:@@home.administrator:Users, stores and settings.`;
    }
  }
}
