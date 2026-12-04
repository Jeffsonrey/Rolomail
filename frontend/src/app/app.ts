import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Account, HOME_BY_ROLE, roleLabel } from './auth/account';
import { AccountService } from './auth/account.service';
import { LanguageSwitch } from './i18n/language-switch';

/** Shared shell: the top bar of every page (brand, language switch, and the signed-in person). */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LanguageSwitch],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly account = inject(AccountService).account;
  protected readonly roleLabel = roleLabel;

  protected home(account: Account): string {
    return HOME_BY_ROLE[account.role];
  }

  protected seesCatalog(account: Account): boolean {
    return account.role === 'BUSINESS_CLIENT' || account.role === 'SALES_REPRESENTATIVE';
  }

  protected initials(name: string): string {
    return name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }
}
